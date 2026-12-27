import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { ANATOMY_STRUCTURES, ATTRIBUTION, jointAnchor, type AnatomyStructure } from 'open-anatomy-3d';
import { BODY_JOURNEY_ATTRIBUTION, detailedPartInfoByName } from '../lib/detailedAnatomy';
import { REFERENCE_ANATOMY_ATTRIBUTION } from '../data/visualAssets';
import {
  ANATOMY_MODEL_ASSETS,
  ANATOMY_STRUCTURE_BY_KEY,
  REFERENCE_ANATOMY_ASSETS,
} from '../data/visualAssets';
import muscleLayers from '../data/referenceMuscleLayers.json';

export type AnatomyMode = 'muscles' | 'skeleton' | 'combined' | 'xray' | 'isolation' | 'joints';
export type ViewPreset = 'front' | 'rear' | 'left' | 'right';

export interface ActivationInfo {
  primary: string[];
  secondary: string[];
  stabilizers: string[];
  label?: string;
}

interface Props {
  gender: 'male' | 'female';
  selected: string | null;
  selectedGroups?: string[];
  onSelect: (id: string | null, groupKey: string | null, partKey?: string | null) => void;
  selectedPartKey?: string | null;
  mode: AnatomyMode;
  showSkeleton?: boolean;
  showSoftTissue?: boolean;
  showDeep?: boolean;
  naturalColors?: boolean;
  demo?: boolean;
  opacity?: number;
  activation?: ActivationInfo | null;
  discomfortIds?: string[];
  heightClass?: string;
  /** Optional heatmap colours by muscle id (hex). Null hides the heatmap. */
  heatColors?: Record<string, string> | null;
}

type StructureType = 'muscle' | 'bone' | 'soft-tissue' | 'surface' | 'joint-bone';
type StructureMetadata = {
  structureKey: string;
  type: StructureType;
  mappedMuscleIds: string[];
  detailed?: boolean;
  partKey?: string;
  partLabel?: string;
  layer?: 'superficial' | 'deep';
};

interface Runtime {
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  meshes: THREE.Mesh[];
  jointMarkers: THREE.Mesh[];
  demo: boolean;
  center: THREE.Vector3;
  distance: number;
  dispose?: () => void;
}

const DEEP_MUSCLES = new Set<string>(muscleLayers.deep as string[]);
const SKIN_COLOR = '#b6a396';
const SOFT_TISSUE_COLOR = '#c6a36b';
const BONE_COLOR = '#d9d3c1';
const BASE_BONE_COLOR = '#cfd3d6';
const NATURAL_MUSCLE_COLOR = '#a55c52';
const BODY_HEIGHT = 1.8;

function metadata(mesh: THREE.Mesh): StructureMetadata {
  return mesh.userData.strive as StructureMetadata;
}

function structureForMesh(mesh: THREE.Mesh, root: THREE.Object3D): AnatomyStructure | undefined {
  let node: THREE.Object3D | null = mesh;
  while (node && node !== root) {
    const structure = ANATOMY_STRUCTURE_BY_KEY.get(node.name);
    if (structure && structure.system !== 'joints') return structure;
    node = node.parent;
  }
  return undefined;
}

function eachMaterial(material: THREE.Material | THREE.Material[], visit: (value: THREE.Material) => void) {
  (Array.isArray(material) ? material : [material]).forEach(visit);
}

function disposeObject(root: THREE.Object3D) {
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    if (mesh.material) eachMaterial(mesh.material, (material) => {
      const textured = material as THREE.MeshStandardMaterial;
      for (const value of Object.values(textured)) {
        if (value instanceof THREE.Texture) value.dispose();
      }
      material.dispose();
    });
  });
}

function unionBounds(meshes: THREE.Mesh[]) {
  const box = new THREE.Box3();
  for (const mesh of meshes) {
    mesh.updateWorldMatrix(true, false);
    mesh.geometry.computeBoundingBox();
    if (!mesh.geometry.boundingBox) continue;
    box.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld));
  }
  return box;
}

function normalizeGroup(group: THREE.Group, box: THREE.Box3) {
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const height = Math.max(size.y, 0.0001);
  const scale = BODY_HEIGHT / height;
  group.scale.setScalar(scale);
  group.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
}

function prepareMesh(mesh: THREE.Mesh, meta: StructureMetadata, baseColor: THREE.Color, roughness: number) {
  const source = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  mesh.userData.strive = meta;
  mesh.userData.striveBasePosition = mesh.position.clone();
  const material = new THREE.MeshStandardMaterial({
    color: baseColor.clone(),
    roughness,
    metalness: 0,
    transparent: false,
    opacity: 1,
  });
  material.userData.striveBaseColor = baseColor.clone();
  material.userData.striveOriginalOpacity = 1;
  mesh.material = material;
  mesh.visible = false;
  source?.dispose();
}

function originalColor(mesh: THREE.Mesh, fallback: string): THREE.Color {
  const source = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  const standard = source as THREE.MeshStandardMaterial | undefined;
  return standard?.color ? standard.color.clone() : new THREE.Color(fallback);
}

export default function AnatomyViewer({
  gender, selected, selectedGroups = [], onSelect, selectedPartKey = null, mode, showSkeleton = false,
  showSoftTissue = false, showDeep = true, naturalColors = false, demo = false, opacity = 1, activation = null, discomfortIds = [],
  heightClass = 'h-[55vh] min-h-[320px]', heatColors = null,
}: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const runtimeRef = useRef<Runtime | null>(null);
  const onSelectRef = useRef(onSelect);
  const selectionRef = useRef({ selected, selectedGroups, selectedPartKey });
  const focusCameraRef = useRef<{ position: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const apiRef = useRef<{
    setPreset: (view: ViewPreset) => void;
    reset: () => void;
    zoomBy: (delta: number) => void;
    toggleFullscreen: () => void;
  } | null>(null);

  useEffect(() => { onSelectRef.current = onSelect; }, [onSelect]);
  useEffect(() => { selectionRef.current = { selected, selectedGroups, selectedPartKey }; }, [selected, selectedGroups, selectedPartKey]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const asset = ANATOMY_MODEL_ASSETS[gender];
    const deviceMemory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
    const useMobileAssets = !(window.matchMedia('(min-width: 900px)').matches && deviceMemory >= 4);
    const mobileReference = REFERENCE_ANATOMY_ASSETS[gender].mobile;
    const reference = useMobileAssets ? mobileReference : REFERENCE_ANATOMY_ASSETS[gender].desktop;
    let cancelled = false;
    let active: Runtime | null = null;
    setReady(false);
    setFailed(null);

    if (asset.assetStatus === 'missing') {
      setFailed(`The ${gender} anatomical model asset is not installed. Add a licensed GLB at public${asset.path}. Muscle education and exercise links remain available.`);
      return;
    }

    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);

    (async () => {
      let baseGltf: Awaited<ReturnType<typeof loader.loadAsync>> | null = null;
      let musclesGltf: Awaited<ReturnType<typeof loader.loadAsync>> | null = null;
      let skeletonGltf: Awaited<ReturnType<typeof loader.loadAsync>> | null = null;
      let softGltf: Awaited<ReturnType<typeof loader.loadAsync>> | null = null;
      try {
        // If the wide-screen full-resolution muscle file is unavailable (for example on a host with a file-size limit),
        // fall back to the mobile-resolution muscle file instead of failing the whole anatomy view.
        const loadMuscles = () => loader.loadAsync(reference.muscles).catch(() => loader.loadAsync(mobileReference.muscles));
        [baseGltf, musclesGltf, skeletonGltf] = await Promise.all([
          loader.loadAsync(asset.path),
          loadMuscles(),
          loader.loadAsync(reference.skeleton),
        ]);
      } catch {
        if (baseGltf) disposeObject(baseGltf.scene);
        if (musclesGltf) disposeObject(musclesGltf.scene);
        if (skeletonGltf) disposeObject(skeletonGltf.scene);
        if (!cancelled) setFailed(`The ${gender} anatomy assets could not be loaded. Check the asset paths and retry. Searchable anatomy and exercise information remain available.`);
        return;
      }
      // Optional female soft-tissue layer (study breast contour meshes). It is not muscle.
      if (reference.soft) {
        try { softGltf = await loader.loadAsync(reference.soft); } catch { softGltf = null; }
      }
      if (cancelled) {
        disposeObject(baseGltf.scene);
        disposeObject(musclesGltf.scene);
        disposeObject(skeletonGltf.scene);
        if (softGltf) disposeObject(softGltf.scene);
        return;
      }
      try {
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
        renderer.setSize(mount.clientWidth || 320, mount.clientHeight || 420);
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.1;
        renderer.domElement.style.touchAction = 'none';
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.setAttribute('aria-label', `Interactive ${gender} anatomy model. Drag to rotate, pinch or scroll to zoom.`);
        mount.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(34, (mount.clientWidth || 320) / (mount.clientHeight || 420), 0.02, 100);
        scene.add(new THREE.HemisphereLight(0xc4ccd4, 0x121417, 0.82));
        const key = new THREE.DirectionalLight(0xffffff, 2.35); key.position.set(2.4, 3.2, 3.2); scene.add(key);
        const fill = new THREE.DirectionalLight(0xb8c4ce, 1.05); fill.position.set(-3, 1.4, 2.4); scene.add(fill);
        const rim = new THREE.DirectionalLight(0xe7edf2, 1.55); rim.position.set(0.5, 2.6, -3.6); scene.add(rim);

        const baseRoot = new THREE.Group();
        baseRoot.add(baseGltf.scene);
        scene.add(baseRoot);
        const anatomyRoot = new THREE.Group();
        anatomyRoot.add(musclesGltf.scene);
        anatomyRoot.add(skeletonGltf.scene);
        scene.add(anatomyRoot);
        baseRoot.updateMatrixWorld(true);
        anatomyRoot.updateMatrixWorld(true);

        const meshes: THREE.Mesh[] = [];
        const skinMeshes: THREE.Mesh[] = [];
        const baseKeyMeshes: THREE.Mesh[] = [];

        baseGltf.scene.traverse((node) => {
          const mesh = node as THREE.Mesh;
          if (!mesh.isMesh) return;
          const structure = structureForMesh(mesh, baseGltf!.scene);
          if (!structure) { mesh.visible = false; return; }
          if (structure.key === 'skin') {
            prepareMesh(mesh, { structureKey: structure.key, type: 'surface', mappedMuscleIds: [] }, new THREE.Color(SKIN_COLOR), 0.92);
            skinMeshes.push(mesh);
            meshes.push(mesh);
          } else if ((structure.key === 'breast_l' || structure.key === 'breast_r') && !softGltf) {
            // Fallback only: the round base-model breast meshes are hidden when the study contour layer is present.
            prepareMesh(mesh, { structureKey: structure.key, type: 'soft-tissue', mappedMuscleIds: [] }, new THREE.Color(SOFT_TISSUE_COLOR), 0.8);
            meshes.push(mesh);
          } else if (structure.system === 'skeleton') {
            prepareMesh(mesh, { structureKey: structure.key, type: 'joint-bone', mappedMuscleIds: [] }, new THREE.Color(BASE_BONE_COLOR), 0.78);
            baseKeyMeshes.push(mesh);
            meshes.push(mesh);
          } else {
            mesh.visible = false;
          }
        });

        const muscleMeshes: THREE.Mesh[] = [];
        musclesGltf.scene.traverse((node) => {
          const mesh = node as THREE.Mesh;
          if (!mesh.isMesh) return;
          const info = detailedPartInfoByName(mesh.name);
          const baseColor = originalColor(mesh, '#87939a');
          prepareMesh(mesh, {
            structureKey: info?.groupKey ?? '',
            type: 'muscle',
            mappedMuscleIds: info?.muscleIds ?? [],
            detailed: true,
            partKey: info?.part.key,
            partLabel: info?.part.name,
            layer: DEEP_MUSCLES.has(mesh.name) ? 'deep' : 'superficial',
          }, baseColor, 0.86);
          muscleMeshes.push(mesh);
          meshes.push(mesh);
        });

        const boneMeshes: THREE.Mesh[] = [];
        skeletonGltf.scene.traverse((node) => {
          const mesh = node as THREE.Mesh;
          if (!mesh.isMesh) return;
          prepareMesh(mesh, { structureKey: mesh.name, type: 'bone', mappedMuscleIds: [] }, new THREE.Color(BONE_COLOR), 0.74);
          boneMeshes.push(mesh);
          meshes.push(mesh);
        });

        // Female breast tissue (Breast_Tissue_Left / Breast_Tissue_Right): a separate soft-tissue
        // layer exported in the same model space as the reference muscles. Never highlighted as muscle.
        if (softGltf) {
          anatomyRoot.add(softGltf.scene);
          softGltf.scene.traverse((node) => {
            const mesh = node as THREE.Mesh;
            if (!mesh.isMesh) return;
            prepareMesh(mesh, { structureKey: 'breast_soft_tissue', type: 'soft-tissue', mappedMuscleIds: [], partLabel: mesh.name || 'Breast soft tissue' }, new THREE.Color(SOFT_TISSUE_COLOR), 0.8);
            meshes.push(mesh);
          });
        }

        const surfaceBounds = unionBounds(skinMeshes);
        if (surfaceBounds.isEmpty()) throw new Error('The body surface mesh is missing from the base model.');
        normalizeGroup(baseRoot, surfaceBounds);
        const anatomyBounds = unionBounds([...muscleMeshes, ...boneMeshes]);
        if (anatomyBounds.isEmpty()) throw new Error('The reference anatomy meshes are empty.');
        normalizeGroup(anatomyRoot, anatomyBounds);
        scene.updateMatrixWorld(true);

        const jointMarkers: THREE.Mesh[] = [];
        for (const structure of ANATOMY_STRUCTURES.filter((item) => item.system === 'joints')) {
          const anchor = jointAnchor(structure, gender);
          if (!anchor) continue;
          const marker = new THREE.Mesh(
            new THREE.SphereGeometry(0.012, 12, 8),
            new THREE.MeshBasicMaterial({ color: '#659477', transparent: true, opacity: 0.9 }),
          );
          marker.name = `joint-marker-${structure.key}`;
          marker.position.fromArray(anchor);
          marker.visible = false;
          baseRoot.add(marker);
          jointMarkers.push(marker);
        }

        const distance = Math.max(2.6, (BODY_HEIGHT * 0.62) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.rotateSpeed = 0.85;
        controls.zoomSpeed = 0.9;
        controls.panSpeed = 0.7;
        controls.minDistance = distance * 0.3;
        controls.maxDistance = distance * 2.6;
        controls.target.set(0, BODY_HEIGHT * 0.52, 0);
        camera.position.set(0, BODY_HEIGHT * 0.52, distance);
        controls.update();

        const runtime: Runtime = { renderer, camera, controls, meshes, jointMarkers, demo, center: controls.target.clone(), distance };
        active = runtime;
        runtimeRef.current = runtime;

        let pointerStart: { x: number; y: number } | null = null;
        const onDown = (event: PointerEvent) => { pointerStart = { x: event.clientX, y: event.clientY }; };
        const onUp = (event: PointerEvent) => {
          if (!pointerStart || Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 5) { pointerStart = null; return; }
          pointerStart = null;
          const rect = renderer.domElement.getBoundingClientRect();
          const point = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
          const ray = new THREE.Raycaster();
          ray.setFromCamera(point, camera);
          const hits = ray.intersectObjects(meshes.filter((mesh) => mesh.visible && metadata(mesh).type === 'muscle'), false);
          const hit = hits[0] ? metadata(hits[0].object as THREE.Mesh) : null;
          if (hit) {
            const id = hit.mappedMuscleIds[0] ?? null;
            const group = hit.structureKey || null;
            const part = hit.partKey ?? null;
            const cur = selectionRef.current;
            const samePart = !!cur.selectedPartKey && part === cur.selectedPartKey;
            const sameMuscle = !!cur.selected && !!id && hit.mappedMuscleIds.includes(cur.selected);
            const sameGroup = !cur.selectedPartKey && !cur.selected && !!group && cur.selectedGroups.includes(group);
            if (samePart || sameMuscle || sameGroup) onSelectRef.current(null, null, null);
            else onSelectRef.current(id, group, part);
          }
        };
        renderer.domElement.addEventListener('pointerdown', onDown);
        renderer.domElement.addEventListener('pointerup', onUp);

        const ro = new ResizeObserver(() => {
          const width = mount.clientWidth || 1;
          const h = mount.clientHeight || 1;
          renderer.setSize(width, h);
          camera.aspect = width / h;
          camera.updateProjectionMatrix();
        });
        ro.observe(mount);
        const up = new THREE.Vector3(0, 1, 0);
        let lastFrame = performance.now();
        renderer.setAnimationLoop(() => {
          const now = performance.now();
          const delta = Math.min(0.05, (now - lastFrame) / 1000);
          lastFrame = now;
          if (runtime.demo) {
            // Slow turntable around the current target so the selected muscle can be seen from all sides.
            const offset = camera.position.clone().sub(controls.target);
            offset.applyAxisAngle(up, delta * 0.9);
            camera.position.copy(controls.target).add(offset);
          }
          controls.update();
          renderer.render(scene, camera);
        });

        apiRef.current = {
          setPreset: (preset) => {
            const target = controls.target.clone();
            const radius = camera.position.distanceTo(target);
            const directions: Record<ViewPreset, THREE.Vector3> = {
              // The exported GLBs face +Z, so positive Z is the anterior view.
              front: new THREE.Vector3(0, 0, 1),
              rear: new THREE.Vector3(0, 0, -1),
              left: new THREE.Vector3(-1, 0, 0),
              right: new THREE.Vector3(1, 0, 0),
            };
            camera.position.copy(target).addScaledVector(directions[preset], radius);
            camera.lookAt(target);
            controls.update();
          },
          reset: () => { controls.target.copy(runtime.center); camera.position.set(runtime.center.x, runtime.center.y, runtime.center.z + distance); controls.update(); },
          zoomBy: (amount) => {
            const radial = camera.position.clone().sub(controls.target);
            const nextDistance = THREE.MathUtils.clamp(radial.length() + amount, controls.minDistance, controls.maxDistance);
            camera.position.copy(controls.target).addScaledVector(radial.normalize(), nextDistance);
            controls.update();
          },
          toggleFullscreen: () => {
            const host = mount.parentElement;
            if (!document.fullscreenElement) host?.requestFullscreen?.().catch(() => undefined);
            else document.exitFullscreen?.().catch(() => undefined);
          },
        };
        runtime.dispose = () => {
          renderer.setAnimationLoop(null);
          ro.disconnect();
          renderer.domElement.removeEventListener('pointerdown', onDown);
          renderer.domElement.removeEventListener('pointerup', onUp);
          controls.dispose();
          disposeObject(scene);
          renderer.dispose();
          if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
        };
        setReady(true);
      } catch (error) {
        disposeObject(baseGltf.scene);
        disposeObject(musclesGltf.scene);
        disposeObject(skeletonGltf.scene);
        if (softGltf) disposeObject(softGltf.scene);
        if (!cancelled) setFailed(error instanceof Error ? error.message : 'The anatomical GLB could not be prepared.');
      }
    })();

    return () => {
      cancelled = true;
      focusCameraRef.current = null;
      active?.dispose?.();
      runtimeRef.current = null;
      apiRef.current = null;
    };
  }, [gender, retryTick]);

  useEffect(() => {
    const runtime = runtimeRef.current;
    if (!runtime) return;
    const primary = new Set(activation?.primary ?? []);
    const secondary = new Set(activation?.secondary ?? []);
    const stabilizers = new Set(activation?.stabilizers ?? []);
    const discomfort = new Set(discomfortIds);
    const selectedSet = new Set(selectedGroups);
    const muscleAllowed = (info: StructureMetadata) => info.layer !== 'deep' || showDeep;

    for (const mesh of runtime.meshes) {
      const info = metadata(mesh);
      const selectedMesh = selectedPartKey
        ? info.partKey === selectedPartKey
        : selectedSet.has(info.structureKey) || (!!selected && info.mappedMuscleIds.includes(selected));
      let visible = false;
      switch (mode) {
        case 'muscles': visible = (info.type === 'muscle' && muscleAllowed(info)) || (showSkeleton && info.type === 'bone') || (showSoftTissue && info.type === 'soft-tissue'); break;
        case 'skeleton': visible = info.type === 'bone'; break;
        case 'combined': visible = (info.type === 'muscle' && muscleAllowed(info)) || info.type === 'bone' || (showSoftTissue && info.type === 'soft-tissue'); break;
        case 'xray': visible = (info.type === 'muscle' && muscleAllowed(info)) || info.type === 'bone' || (showSoftTissue && info.type === 'soft-tissue'); break;
        case 'isolation': visible = selectedMesh && info.type === 'muscle' && muscleAllowed(info); break;
        case 'joints': visible = info.type === 'joint-bone'; break;
      }
      mesh.visible = visible;

      const activeColor = info.mappedMuscleIds.some((id) => primary.has(id)) ? '#4F9568'
        : info.mappedMuscleIds.some((id) => secondary.has(id)) ? '#6687A3'
          : info.mappedMuscleIds.some((id) => stabilizers.has(id)) ? '#B39A62' : null;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) {
        const value = material as THREE.MeshStandardMaterial;
        const baseColor = value.userData.striveBaseColor as THREE.Color | undefined;
        value.color?.copy(baseColor ?? new THREE.Color('#6d7379'));
        if (info.type === 'muscle' && naturalColors) value.color?.set(NATURAL_MUSCLE_COLOR);
        value.emissive?.set('#000000');
        value.emissiveIntensity = 0;
        const isMuscle = info.type === 'muscle';
        value.opacity = isMuscle ? Number(value.userData.striveOriginalOpacity ?? 1) * opacity : 1;
        if (mode === 'xray' && isMuscle) value.opacity = Math.min(value.opacity, 0.23);
        if ((selected || selectedPartKey) && isMuscle && !selectedMesh) value.opacity = Math.min(value.opacity, 0.28);
        if (mode === 'isolation' && !selectedMesh) value.opacity = 0;
        const heatColor = heatColors && isMuscle && mode !== 'skeleton' && mode !== 'joints' ? info.mappedMuscleIds.map((id) => heatColors[id]).find(Boolean) ?? null : null;
        if (heatColor) { value.color?.set(heatColor); value.emissive?.set(heatColor); value.emissiveIntensity = 0.08; }
        if (selectedMesh && isMuscle) { value.color?.set('#659477'); value.emissive?.set('#397052'); value.emissiveIntensity = 0.24; }
        else if (activeColor && isMuscle) { value.color?.set(activeColor); value.emissive?.set(activeColor); value.emissiveIntensity = 0.1; }
        else if (info.mappedMuscleIds.some((id) => discomfort.has(id)) && !activation && isMuscle) { value.color?.set('#B96363'); value.emissive?.set('#5a2424'); value.emissiveIntensity = 0.12; }
        value.transparent = value.opacity < 0.995;
        value.depthWrite = value.opacity > 0.5;
        value.needsUpdate = true;
      }
    }
    for (const marker of runtime.jointMarkers) marker.visible = mode === 'joints';
  }, [selected, selectedGroups, selectedPartKey, mode, showSkeleton, showSoftTissue, showDeep, naturalColors, opacity, activation, discomfortIds, heatColors, ready]);

  useEffect(() => {
    if (runtimeRef.current) runtimeRef.current.demo = demo;
  }, [demo, ready]);

  useEffect(() => {
    const runtime = runtimeRef.current;
    if (!runtime) return;
    const hasSelection = !!(selected || selectedGroups.length > 0 || selectedPartKey);
    if (!hasSelection) {
      const saved = focusCameraRef.current;
      if (saved) {
        runtime.controls.target.copy(saved.target);
        runtime.camera.position.copy(saved.position);
        runtime.controls.update();
        focusCameraRef.current = null;
      }
      return;
    }
    const selectedSet = new Set(selectedGroups);
    const focused = runtime.meshes.filter((mesh) => {
      const info = metadata(mesh);
      return info.type === 'muscle' && (selectedPartKey ? info.partKey === selectedPartKey : selectedSet.has(info.structureKey) || (!!selected && info.mappedMuscleIds.includes(selected)));
    });
    if (focused.length > 0) {
      const bounds = new THREE.Box3();
      focused.forEach((mesh) => bounds.expandByObject(mesh));
      if (bounds.isEmpty()) return;
      if (!focusCameraRef.current) {
        focusCameraRef.current = { position: runtime.camera.position.clone(), target: runtime.controls.target.clone() };
      }
      const center = bounds.getCenter(new THREE.Vector3());
      const currentDirection = runtime.camera.position.clone().sub(runtime.controls.target).normalize();
      const distance = Math.max(1.1, runtime.camera.position.distanceTo(runtime.controls.target) * 0.78);
      runtime.controls.target.lerp(center, 0.58);
      runtime.camera.position.copy(runtime.controls.target).addScaledVector(currentDirection, distance);
      runtime.controls.update();
    }
  }, [selected, selectedGroups, selectedPartKey, ready]);

  const btn = 'rounded-md border border-line bg-graphite/95 px-2.5 py-1.5 text-[11px] font-semibold text-silver active:bg-charcoal';
  return (
    <div className={`relative w-full ${heightClass} select-none overflow-hidden rounded-xl bg-[#0b0c0e]`} style={{ background: 'radial-gradient(circle at 50% 42%, #171a1d 0%, #0b0c0e 70%)' }}>
      <div ref={mountRef} className="absolute inset-0" />
      {!ready && !failed && <div className="absolute inset-0 flex items-center justify-center"><div className="skeleton h-40 w-24" aria-label="Loading licensed anatomy asset" /></div>}
      {failed && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
          <p className="text-sm font-semibold text-bone">Anatomy model unavailable</p>
          <p className="max-w-md text-xs leading-relaxed text-silver">{failed}</p>
          {ANATOMY_MODEL_ASSETS[gender].assetStatus !== 'missing' && <button className="rounded-md bg-lime px-4 py-2 text-xs font-bold text-ink" onClick={() => setRetryTick((tick) => tick + 1)}>Retry model loading</button>}
        </div>
      )}
      {ready && (
        <>
          <div className="absolute left-2 top-2 flex flex-wrap gap-1.5">
            <button className={btn} onClick={() => apiRef.current?.setPreset('front')}>Front</button>
            <button className={btn} onClick={() => apiRef.current?.setPreset('rear')}>Rear</button>
            <button className={btn} onClick={() => apiRef.current?.setPreset('left')}>Left</button>
            <button className={btn} onClick={() => apiRef.current?.setPreset('right')}>Right</button>
          </div>
          <div className="absolute right-2 top-2 flex flex-col gap-1.5">
            <button className={btn} aria-label="Zoom in" onClick={() => apiRef.current?.zoomBy(-0.3)}>+</button>
            <button className={btn} aria-label="Zoom out" onClick={() => apiRef.current?.zoomBy(0.3)}>−</button>
            <button className={btn} onClick={() => apiRef.current?.reset()}>Reset</button>
            <button className={btn} onClick={() => apiRef.current?.toggleFullscreen()} aria-label="Toggle fullscreen">⛶</button>
          </div>
          <details className="absolute bottom-6 left-2 z-10 max-w-[min(90%,360px)] rounded-md border border-line bg-ink/90 px-2 py-1 text-[9px] text-silver">
            <summary className="cursor-pointer text-bone">Model credits · CC BY 4.0 + CC BY-SA 4.0</summary>
            <p className="mt-1 leading-relaxed">{REFERENCE_ANATOMY_ATTRIBUTION}</p>
            <p className="mt-2 leading-relaxed">{ATTRIBUTION}</p>
            <a className="mt-1 inline-block text-lime underline" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">Creative Commons Attribution 4.0</a>
            <p className="mt-2 leading-relaxed">{BODY_JOURNEY_ATTRIBUTION}</p>
            <a className="mt-1 inline-block text-lime underline" href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">Creative Commons Attribution-ShareAlike 4.0</a>
          </details>
          <p className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 text-[10px] text-steel">Drag to rotate · Pinch or scroll to zoom</p>
        </>
      )}
    </div>
  );
}
