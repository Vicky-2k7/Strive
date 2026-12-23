import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Exercise } from '../types';
import { REFERENCE_ANATOMY_ASSETS, REFERENCE_ANATOMY_ATTRIBUTION } from '../data/visualAssets';
import { motionFor, sampleMotion, type CameraHint } from '../data/exerciseMotions';
import { ExerciseRig, RIG_COLORS } from '../lib/exerciseRig';
import { createProps, type ExerciseProps } from '../lib/exerciseProps';
import { expandMuscle } from '../data/metadata';

interface Props {
  exercise: Exercise;
  gender: 'male' | 'female';
  autoPlay?: boolean;
  showControls?: boolean;
  className?: string;
  heightClass?: string;
}

interface CameraView {
  azimuth: number;
  elevation: number;
  targetY: number;
  distance: number;
}

interface Runtime {
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  rig: ExerciseRig;
  props: ExerciseProps;
  view: CameraView;
  time: number;
  playing: boolean;
  speed: number;
  loop: boolean;
  disposed: boolean;
}

const CAMERA_VIEWS: Record<CameraHint, CameraView> = {
  front: { azimuth: 0, elevation: 0.12, targetY: 0.98, distance: 4.9 },
  quarter: { azimuth: 0.5, elevation: 0.22, targetY: 0.98, distance: 4.9 },
  side: { azimuth: 1.32, elevation: 0.14, targetY: 0.98, distance: 4.9 },
  back: { azimuth: Math.PI, elevation: 0.16, targetY: 0.98, distance: 4.9 },
  floor: { azimuth: 0.55, elevation: 0.66, targetY: 0.52, distance: 4.3 },
};

function viewForHint(hint: CameraHint, surface: 'floor' | 'bench' | null | undefined): CameraView {
  if (surface) {
    const base = CAMERA_VIEWS.floor;
    if (hint === 'side') return { ...base, azimuth: 1.05, elevation: 0.5 };
    if (hint === 'front') return { ...base, azimuth: 0.15, elevation: 0.55 };
    return base;
  }
  return CAMERA_VIEWS[hint] ?? CAMERA_VIEWS.quarter;
}

function placeCamera(camera: THREE.PerspectiveCamera, controls: OrbitControls, view: CameraView, azimuth = view.azimuth, elevation = view.elevation): void {
  const target = new THREE.Vector3(0, view.targetY, 0);
  const horizontal = Math.cos(elevation) * view.distance;
  camera.position.set(
    target.x + Math.sin(azimuth) * horizontal,
    target.y + Math.sin(elevation) * view.distance,
    target.z + Math.cos(azimuth) * horizontal,
  );
  controls.target.copy(target);
  controls.update();
}

function disposeScene(root: THREE.Object3D): void {
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) material?.dispose();
  });
}

export default function ExerciseViewer({ exercise, gender, autoPlay = true, showControls = true, className = '', heightClass = 'h-[52vh] min-h-[320px] max-h-[480px]' }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const runtimeRef = useRef<Runtime | null>(null);
  const [playing, setPlaying] = useState(autoPlay);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(true);
  // Combined view (muscles + bones) is the default.
  const [viewMode, setViewMode] = useState<'muscle' | 'both' | 'bone'>('both');
  const [boneOpacity, setBoneOpacity] = useState(0.55);
  const [isolate, setIsolate] = useState(false);
  const [equipmentOn, setEquipmentOn] = useState(true);
  const [softOn, setSoftOn] = useState(true);
  const [support, setSupport] = useState(true);
  const [hasSoft, setHasSoft] = useState(false);
  const [phaseIndex, setPhaseIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const apiRef = useRef<{ preset: (azimuth: number, elevation?: number) => void; reset: () => void; zoomBy: (delta: number) => void; closeUp: () => void; fullscreen: () => void } | null>(null);
  const phases = useMemo(() => exercise.phases, [exercise.phases]);
  const motion = useMemo(() => motionFor(exercise.pattern, exercise.id), [exercise.pattern, exercise.id]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let cancelled = false;
    let active: Runtime | null = null;
    setReady(false);
    setFailed(null);
    setProgress(0);
    setPhaseIndex(0);
    setPlaying(autoPlay);

    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const reference = REFERENCE_ANATOMY_ASSETS[gender].mobile;

    (async () => {
      let musclesGltf: Awaited<ReturnType<typeof loader.loadAsync>> | null = null;
      let skeletonGltf: Awaited<ReturnType<typeof loader.loadAsync>> | null = null;
      let softGltf: Awaited<ReturnType<typeof loader.loadAsync>> | null = null;
      try {
        [musclesGltf, skeletonGltf] = await Promise.all([
          loader.loadAsync(reference.muscles),
          loader.loadAsync(reference.skeleton),
        ]);
      } catch {
        if (musclesGltf) disposeScene(musclesGltf.scene);
        if (skeletonGltf) disposeScene(skeletonGltf.scene);
        if (!cancelled) setFailed(`The ${gender} anatomy study models could not be loaded, so the 3D demonstration is unavailable. The written steps remain available.`);
        return;
      }
      if (reference.soft) {
        try { softGltf = await loader.loadAsync(reference.soft); } catch { softGltf = null; }
      }
      if (cancelled) {
        disposeScene(musclesGltf.scene);
        disposeScene(skeletonGltf.scene);
        if (softGltf) disposeScene(softGltf.scene);
        return;
      }
      let rig: ExerciseRig | null = null;
      let renderer: THREE.WebGLRenderer | null = null;
      try {
        rig = new ExerciseRig(gender, musclesGltf.scene, skeletonGltf.scene, softGltf?.scene ?? null);
        setHasSoft(rig.hasSoftTissue);
        if (softGltf) disposeScene(softGltf.scene);
        rig.setHighlight(exercise.primary.flatMap(expandMuscle), exercise.secondary.flatMap(expandMuscle), (exercise.stabilizers ?? []).flatMap(expandMuscle));
        rig.setSkeletonVisible(false);

        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
        renderer.setSize(mount.clientWidth || 320, mount.clientHeight || 240);
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.08;
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.touchAction = 'none';
        renderer.domElement.setAttribute('aria-label', `${exercise.name} 3D exercise demonstration on the ${gender} muscle model. Drag to rotate, pinch or scroll to zoom.`);
        mount.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(34, (mount.clientWidth || 320) / (mount.clientHeight || 240), 0.02, 100);
        scene.add(new THREE.HemisphereLight(0xc9d1d8, 0x15181b, 0.72));
        const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2.4, 3.4, 3.2); scene.add(key);
        const fill = new THREE.DirectionalLight(0x9db2c4, 0.8); fill.position.set(-3, 1.2, 2.4); scene.add(fill);
        const rim = new THREE.DirectionalLight(0xe0e8ef, 1.5); rim.position.set(0, 2.8, -3.6); scene.add(rim);
        const floor = new THREE.Mesh(
          new THREE.CircleGeometry(2.4, 48),
          new THREE.MeshStandardMaterial({ color: '#14171a', roughness: 0.95, metalness: 0 }),
        );
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = -0.004;
        scene.add(floor);

        const props = createProps(exercise.equipment, exercise.pattern, motion, exercise.id);
        scene.add(props.group);
        scene.add(rig.group);

        const view = viewForHint(motion.camera, motion.surface);
        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.rotateSpeed = 0.85;
        controls.zoomSpeed = 0.9;
        controls.minDistance = 1.5;
        controls.maxDistance = 10;
        placeCamera(camera, controls, view);

        const runtime: Runtime = { renderer, camera, controls, rig, props, view, time: 0, playing: autoPlay, speed: 1, loop: true, disposed: false };
        active = runtime;
        runtimeRef.current = runtime;

        // Draw the starting pose before the first animation frame.
        const first = sampleMotion(motion, 0);
        rig.setPose(first.pose);
        rig.setContraction(first.effort, performance.now());
        rig.setEffortGlow(first.effort);
        props.update(rig);

        const ro = new ResizeObserver(() => {
          const width = mount.clientWidth || 1;
          const height = mount.clientHeight || 1;
          renderer!.setSize(width, height);
          camera.aspect = width / height;
          camera.updateProjectionMatrix();
        });
        ro.observe(mount);

        const clock = new THREE.Clock();
        let lastPublish = 0;
        renderer.setAnimationLoop(() => {
          const delta = Math.min(0.05, clock.getDelta());
          if (runtime.playing) {
            runtime.time += (delta * runtime.speed) / motion.duration;
            if (runtime.time >= 1) {
              if (runtime.loop) runtime.time %= 1;
              else { runtime.time = 1; runtime.playing = false; setPlaying(false); }
            }
          }
          const sample = sampleMotion(motion, runtime.time);
          rig!.setPose(sample.pose);
          rig!.setContraction(sample.effort, performance.now());
          rig!.setEffortGlow(sample.effort);
          rig!.updateSoftTissue(delta);
          props.update(rig!);
          controls.update();
          renderer!.render(scene, camera);

          const now = performance.now();
          if (now - lastPublish >= 100) {
            const t = ((runtime.time % 1) + 1) % 1;
            setProgress(runtime.time >= 1 ? 1 : t);
            const stage = Math.max(0, motion.phaseProgress.findIndex((marker, i) => i < motion.phaseProgress.length - 1 && t >= marker && t < motion.phaseProgress[i + 1]));
            setPhaseIndex(Math.min(phases.length - 1, stage));
            lastPublish = now;
          }
        });

        apiRef.current = {
          preset: (azimuth, elevation) => placeCamera(camera, controls, view, azimuth, elevation ?? view.elevation),
          reset: () => placeCamera(camera, controls, view),
          zoomBy: (delta) => {
            const radial = camera.position.clone().sub(controls.target);
            const next = THREE.MathUtils.clamp(radial.length() + delta, controls.minDistance, controls.maxDistance);
            camera.position.copy(controls.target).addScaledVector(radial.normalize(), next);
            controls.update();
          },
          closeUp: () => {
            const radial = camera.position.clone().sub(controls.target);
            const next = THREE.MathUtils.clamp(radial.length() * 0.58, controls.minDistance, controls.maxDistance);
            camera.position.copy(controls.target).addScaledVector(radial.normalize(), next);
            controls.update();
          },
          fullscreen: () => {
            const host = mount.parentElement;
            if (!document.fullscreenElement) host?.requestFullscreen?.().catch(() => undefined);
            else document.exitFullscreen?.().catch(() => undefined);
          },
        };

        runtime.disposed = false;
        (runtime as Runtime & { dispose?: () => void }).dispose = () => {
          runtime.disposed = true;
          renderer!.setAnimationLoop(null);
          ro.disconnect();
          controls.dispose();
          props.dispose();
          rig!.dispose();
          disposeScene(scene);
          renderer!.dispose();
          if (renderer!.domElement.parentElement === mount) mount.removeChild(renderer!.domElement);
        };
        setReady(true);
      } catch (error) {
        rig?.dispose();
        propsCleanup(renderer);
        disposeScene(musclesGltf.scene);
        disposeScene(skeletonGltf.scene);
        if (!cancelled) setFailed(error instanceof Error ? error.message : 'The 3D demonstration could not be prepared.');
      }
    })();

    return () => {
      cancelled = true;
      (active as (Runtime & { dispose?: () => void }) | null)?.dispose?.();
      runtimeRef.current = null;
      apiRef.current = null;
    };
  }, [exercise.id, exercise.name, exercise.pattern, exercise.primary, exercise.secondary, exercise.stabilizers, exercise.equipment, gender, autoPlay, retryTick, motion, phases.length]);

  useEffect(() => {
    const runtime = runtimeRef.current;
    if (!runtime) return;
    runtime.playing = playing;
    runtime.speed = speed;
    runtime.loop = loop;
  }, [playing, speed, loop, ready]);

  // View-mode changes update the existing rig in place, so the animation time and pose are not changed.
  useEffect(() => {
    const rig = runtimeRef.current?.rig;
    if (!rig) return;
    rig.setMusclesVisible(viewMode !== 'bone');
    rig.setSkeletonVisible(viewMode !== 'muscle');
    rig.setSoftTissueVisible(viewMode !== 'bone' && softOn);
    rig.setBoneOpacity(boneOpacity);
    rig.setIsolation(isolate);
  }, [viewMode, boneOpacity, isolate, softOn, ready, gender]);

  useEffect(() => {
    const runtime = runtimeRef.current;
    if (runtime) runtime.props.group.visible = equipmentOn;
  }, [equipmentOn, ready, gender]);

  useEffect(() => {
    runtimeRef.current?.rig.setSoftTissueSupport(support);
  }, [support, ready, gender]);

  const seek = (time: number, pause = false) => {
    const runtime = runtimeRef.current;
    if (!runtime) return;
    runtime.time = THREE.MathUtils.clamp(time, 0, 1);
    if (pause) { runtime.playing = false; setPlaying(false); }
    setProgress(runtime.time);
  };
  const step = (direction: -1 | 1) => {
    const runtime = runtimeRef.current;
    if (!runtime) return;
    const next = Math.max(0, Math.min(phases.length - 1, phaseIndex + direction));
    setPhaseIndex(next);
    seek(motion.phaseProgress[next], true);
  };
  const frameStep = (direction: -1 | 1) => {
    const runtime = runtimeRef.current;
    if (!runtime) return;
    const next = THREE.MathUtils.clamp(runtime.time + (direction / 30) / motion.duration, 0, 1);
    seek(next, true);
  };
  const scrub = (value: number) => {
    const normalized = value / 1000;
    seek(normalized);
    const index = motion.phaseProgress.findIndex((marker, i) => i < motion.phaseProgress.length - 1 && normalized >= marker && normalized < motion.phaseProgress[i + 1]);
    setPhaseIndex(Math.max(0, Math.min(phases.length - 1, index < 0 ? phases.length - 1 : index)));
  };
  const btn = 'rounded-md border border-line bg-graphite px-2.5 py-1.5 text-[11px] font-semibold text-silver active:bg-charcoal';

  return (
    <div className={className}>
      <div className={`relative w-full overflow-hidden rounded-xl bg-[#0b0c0e] ${heightClass}`} style={{ background: 'radial-gradient(circle at 50% 40%, #171a1d 0%, #0b0c0e 72%)' }}>
        <div ref={mountRef} className="absolute inset-0" />
        {!ready && !failed && <div className="absolute inset-0 flex items-center justify-center"><div className="skeleton h-36 w-24" aria-label="Loading exercise demonstration" /></div>}
        {failed && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center">
            <p className="text-sm font-semibold text-bone">3D demonstration unavailable</p>
            <p className="max-w-md text-[11px] leading-relaxed text-silver">{failed}</p>
            <button className="rounded-md bg-lime px-3 py-1.5 text-[11px] font-bold text-ink" onClick={() => setRetryTick((tick) => tick + 1)}>Retry 3D demonstration</button>
          </div>
        )}
        {ready && (
          <>
            <div className="absolute left-2 top-2 rounded-md border border-[#c56a2b]/50 bg-ink/90 px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-[#f0a36c]">3D exercise demonstration</div>
            <div className="absolute right-2 top-2 flex flex-col gap-1.5">
              <button className={btn} aria-label="Zoom in" onClick={() => apiRef.current?.zoomBy(-0.3)}>+</button>
              <button className={btn} aria-label="Zoom out" onClick={() => apiRef.current?.zoomBy(0.3)}>−</button>
              <button className={btn} onClick={() => apiRef.current?.fullscreen()} aria-label="Toggle fullscreen">⛶</button>
            </div>
            <div className="pointer-events-none absolute left-2 top-10 flex flex-col gap-0.5 rounded-md bg-ink/80 px-2 py-1.5 text-[9px] font-medium leading-tight text-silver">
              <span className="flex items-center gap-1.5"><i className="inline-block h-2 w-2 rounded-full" style={{ background: RIG_COLORS.primary }} />Main target</span>
              <span className="flex items-center gap-1.5"><i className="inline-block h-2 w-2 rounded-full" style={{ background: RIG_COLORS.secondary }} />Secondary</span>
              <span className="flex items-center gap-1.5"><i className="inline-block h-2 w-2 rounded-full" style={{ background: RIG_COLORS.stabilizer }} />Stabilisers</span>
            </div>
            <div className="pointer-events-none absolute bottom-2 left-2 right-2 rounded-md bg-ink/85 px-2.5 py-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-lime">Phase {phaseIndex + 1} of {phases.length}</p>
              <p className="text-xs leading-snug text-bone">{phases[phaseIndex] ?? exercise.execution}</p>
            </div>
            <details className="absolute right-2 bottom-16 z-10 max-w-[min(80%,330px)] rounded-md border border-line bg-ink/90 px-2 py-1 text-[9px] text-silver">
              <summary className="cursor-pointer text-bone">Model credits · CC BY-SA 4.0</summary>
              <p className="mt-1 leading-relaxed">{REFERENCE_ANATOMY_ATTRIBUTION}</p>
            </details>
          </>
        )}
      </div>
      {ready && (
        <div className="mt-1.5 space-y-1.5">
          <div className="flex flex-wrap gap-1.5">
            <button className={btn} onClick={() => apiRef.current?.reset()}>Reset view</button>
            <button className={btn} onClick={() => apiRef.current?.preset(0)}>Front</button>
            <button className={btn} onClick={() => apiRef.current?.preset(Math.PI)}>Rear</button>
            <button className={btn} onClick={() => apiRef.current?.preset(Math.PI / 2, 0.12)}>Right</button>
            <button className={btn} onClick={() => apiRef.current?.preset(-Math.PI / 2, 0.12)}>Left</button>
            <button className={btn} onClick={() => apiRef.current?.preset(0.0001, 1.32)}>Top</button>
            <button className={btn} onClick={() => apiRef.current?.closeUp()}>Close-up</button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['muscle', 'both', 'bone'] as const).map((mode) => (
              <button key={mode} className={`${btn} ${viewMode === mode ? 'border-lime text-lime' : ''}`} onClick={() => setViewMode(mode)}>
                {mode === 'muscle' ? 'Muscles' : mode === 'both' ? 'Muscles + bones' : 'Bones'}
              </button>
            ))}
            <button className={`${btn} ${isolate ? 'border-lime text-lime' : ''}`} onClick={() => setIsolate((v) => !v)}>Isolate targets {isolate ? 'on' : 'off'}</button>
            <button className={`${btn} ${equipmentOn ? 'border-lime text-lime' : ''}`} onClick={() => setEquipmentOn((v) => !v)}>Equipment {equipmentOn ? 'on' : 'off'}</button>
            {hasSoft && viewMode !== 'bone' && (
              <>
                <button className={`${btn} ${softOn ? 'border-lime text-lime' : ''}`} onClick={() => setSoftOn((v) => !v)}>Soft tissue {softOn ? 'on' : 'off'}</button>
                <button className={`${btn} ${support ? 'border-lime text-lime' : ''}`} onClick={() => setSupport((v) => !v)}>Sports bra {support ? 'on' : 'off'}</button>
              </>
            )}
          </div>
          {viewMode !== 'muscle' && (
            <label className="flex items-center gap-2 text-[10px] text-steel">
              <span>Bone opacity</span>
              <input aria-label="Bone opacity" type="range" min={15} max={95} value={Math.round(boneOpacity * 100)} onChange={(event) => setBoneOpacity(Number(event.target.value) / 100)} className="flex-1 accent-[#C8F04B]" />
            </label>
          )}
        </div>
      )}
      {showControls && ready && (
        <div className="mt-2 space-y-2">
          <input aria-label="Animation timeline" type="range" min={0} max={1000} value={Math.round(progress * 1000)} onChange={(event) => scrub(Number(event.target.value))} className="w-full accent-[#C8F04B]" />
          <div className="flex flex-wrap items-center gap-1.5">
            <button className="rounded-md bg-lime px-3 py-1.5 text-[11px] font-bold text-ink" onClick={() => { setPlaying((value) => !value); }}>{playing ? 'Pause' : 'Play'}</button>
            <button className={btn} onClick={() => { seek(0); setPhaseIndex(0); setPlaying(true); }}>Restart</button>
            <button className={btn} disabled={phaseIndex === 0} onClick={() => step(-1)}>Prev step</button>
            <button className={btn} disabled={phaseIndex === phases.length - 1} onClick={() => step(1)}>Next step</button>
            <button className={btn} onClick={() => frameStep(-1)} aria-label="Previous frame">◀ frame</button>
            <button className={btn} onClick={() => frameStep(1)} aria-label="Next frame">frame ▶</button>
            <button className={btn} onClick={() => setSpeed((value) => value === 0.5 ? 1 : value === 1 ? 2 : 0.5)}>{speed}× speed</button>
            <button className={`${btn} ${loop ? 'border-lime text-lime' : ''}`} onClick={() => setLoop((value) => !value)}>Loop {loop ? 'on' : 'off'}</button>
          </div>
          <p className="text-[10px] text-steel">Illustrative movement built on STRIVE's anatomy study models. Joint angles are authored estimates for learning. It is not an expert-reviewed exercise clip, and muscle colouring is not measured muscle activity (EMG).{hasSoft ? ' The female breast layer is a simple spring-based soft-tissue approximation, not a validated tissue simulation.' : ''}</p>
        </div>
      )}
    </div>
  );
}

function propsCleanup(renderer: THREE.WebGLRenderer | null): void {
  if (renderer) {
    renderer.setAnimationLoop(null);
    renderer.dispose();
    renderer.domElement.remove();
  }
}
