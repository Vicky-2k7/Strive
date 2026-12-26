// Small offline QR Code encoder (byte mode, error correction level M, versions 1-10).
// It creates a boolean matrix that the Gym Bro screen renders as SVG, so invite QR codes work
// without an external image service or network request.

interface BlockSpec { ec: number; groups: [count: number, dataLen: number][] }

// Error correction level M block structure for versions 1 to 10.
const BLOCKS_M: (BlockSpec | null)[] = [
  null,
  { ec: 10, groups: [[1, 16]] },
  { ec: 16, groups: [[1, 28]] },
  { ec: 26, groups: [[1, 44]] },
  { ec: 18, groups: [[2, 32]] },
  { ec: 24, groups: [[2, 43]] },
  { ec: 16, groups: [[4, 27]] },
  { ec: 18, groups: [[4, 31]] },
  { ec: 22, groups: [[2, 38], [2, 39]] },
  { ec: 22, groups: [[3, 36], [2, 37]] },
  { ec: 26, groups: [[4, 43], [1, 44]] },
];
const ALIGN: number[][] = [
  [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50],
];
const VERSION_INFO: Record<number, number> = { 7: 0x07c94, 8: 0x085bc, 9: 0x09a99, 10: 0x0a4d3 };

// Galois field GF(256) tables for Reed-Solomon with polynomial 0x11D.
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255];
}
function gfMul(a: number, b: number): number {
  return a !== 0 && b !== 0 ? EXP[LOG[a] + LOG[b]] : 0;
}
function rsDivisor(degree: number): number[] {
  const result: number[] = new Array(degree - 1).fill(0);
  result.push(1);
  let root = 1;
  for (let i = 0; i < degree; i += 1) {
    for (let j = 0; j < result.length; j += 1) {
      result[j] = gfMul(result[j], root);
      if (j + 1 < result.length) result[j] ^= result[j + 1];
    }
    root = gfMul(root, 2);
  }
  return result;
}
function rsRemainder(data: number[], divisor: number[]): number[] {
  const result: number[] = divisor.map(() => 0);
  for (const b of data) {
    const factor = b ^ result.shift()!;
    result.push(0);
    divisor.forEach((coef, i) => { result[i] ^= gfMul(coef, factor); });
  }
  return result;
}

class BitBuffer {
  bits: number[] = [];
  append(value: number, length: number) {
    for (let i = length - 1; i >= 0; i -= 1) this.bits.push((value >>> i) & 1);
  }
}

function dataCapacity(version: number): number {
  const spec = BLOCKS_M[version]!;
  return spec.groups.reduce((total, [count, len]) => total + count * len, 0);
}

function encodeCodewords(bytes: Uint8Array, version: number): number[] {
  const spec = BLOCKS_M[version]!;
  const capacity = dataCapacity(version);
  const bb = new BitBuffer();
  bb.append(0b0100, 4);
  bb.append(bytes.length, version <= 9 ? 8 : 16);
  for (const b of bytes) bb.append(b, 8);
  const capacityBits = capacity * 8;
  if (bb.bits.length > capacityBits) throw new Error('Text is too long for this QR version.');
  bb.append(0, Math.min(4, capacityBits - bb.bits.length));
  while (bb.bits.length % 8 !== 0) bb.bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bb.bits.length; i += 8) {
    let value = 0;
    for (let j = 0; j < 8; j += 1) value = (value << 1) | bb.bits[i + j];
    data.push(value);
  }
  let pad = 0xec;
  while (data.length < capacity) {
    data.push(pad);
    pad ^= 0xec ^ 0x11;
  }
  // Split into blocks, compute Reed-Solomon codes, then interleave.
  const dataBlocks: number[][] = [];
  let offset = 0;
  for (const [count, len] of spec.groups) {
    for (let i = 0; i < count; i += 1) {
      dataBlocks.push(data.slice(offset, offset + len));
      offset += len;
    }
  }
  const divisor = rsDivisor(spec.ec);
  const ecBlocks = dataBlocks.map((block) => rsRemainder(block, divisor));
  const out: number[] = [];
  const maxData = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxData; i += 1) {
    for (const block of dataBlocks) if (i < block.length) out.push(block[i]);
  }
  for (let i = 0; i < spec.ec; i += 1) {
    for (const block of ecBlocks) out.push(block[i]);
  }
  return out;
}

function maskBit(mask: number, x: number, y: number): boolean {
  switch (mask) {
    case 0: return (x + y) % 2 === 0;
    case 1: return y % 2 === 0;
    case 2: return x % 3 === 0;
    case 3: return (x + y) % 3 === 0;
    case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
    case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
    case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    case 7: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
    default: return false;
  }
}

/** Return a QR module matrix (true = dark) for the given text, using the selected mask pattern (0-7). */
export function qrMatrix(text: string, mask = 0): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  let version = 0;
  for (let v = 1; v <= 10; v += 1) {
    const countBits = v <= 9 ? 8 : 16;
    if (bytes.length < (1 << countBits) && 4 + countBits + bytes.length * 8 <= dataCapacity(v) * 8) {
      version = v;
      break;
    }
  }
  if (!version) throw new Error('Text is too long for a QR code.');
  const codewords = encodeCodewords(bytes, version);
  const size = version * 4 + 17;
  const modules: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const isFunction: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const setFn = (x: number, y: number, dark: boolean) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    modules[y][x] = dark;
    isFunction[y][x] = true;
  };
  const bitAt = (value: number, i: number) => ((value >>> i) & 1) !== 0;

  // Timing patterns.
  for (let i = 0; i < size; i += 1) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }
  // Finder patterns and separators.
  const drawFinder = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        setFn(cx + dx, cy + dy, dist !== 2 && dist !== 4);
      }
    }
  };
  drawFinder(3, 3);
  drawFinder(size - 4, 3);
  drawFinder(3, size - 4);
  // Alignment patterns.
  const pos = ALIGN[version - 1];
  for (const cx of pos) {
    for (const cy of pos) {
      if ((cx === 6 && cy === 6) || (cx === 6 && cy === size - 7) || (cx === size - 7 && cy === 6)) continue;
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          setFn(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }
  }
  // Version information for version 7 and above.
  if (version >= 7) {
    const info = VERSION_INFO[version];
    for (let i = 0; i < 18; i += 1) {
      const dark = bitAt(info, i);
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFn(a, b, dark);
      setFn(b, a, dark);
    }
  }
  // Format information. Level M has format bits 00, followed by the 3-bit mask pattern.
  const formatData = mask & 7;
  let rem = formatData;
  for (let i = 0; i < 10; i += 1) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const formatBits = ((formatData << 10) | rem) ^ 0x5412;
  for (let i = 0; i <= 5; i += 1) setFn(8, i, bitAt(formatBits, i));
  setFn(8, 7, bitAt(formatBits, 6));
  setFn(8, 8, bitAt(formatBits, 7));
  setFn(7, 8, bitAt(formatBits, 8));
  for (let i = 9; i < 15; i += 1) setFn(14 - i, 8, bitAt(formatBits, i));
  for (let i = 0; i < 8; i += 1) setFn(size - 1 - i, 8, bitAt(formatBits, i));
  for (let i = 8; i < 15; i += 1) setFn(8, size - 15 + i, bitAt(formatBits, i));
  setFn(8, size - 8, true); // fixed dark module

  // Place data bits in the zigzag pattern, applying mask pattern 0: (x + y) % 3 === 0.
  let bitIndex = 0;
  const totalBits = codewords.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert += 1) {
      for (let j = 0; j < 2; j += 1) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (isFunction[y][x]) continue;
        let dark = false;
        if (bitIndex < totalBits) {
          dark = ((codewords[bitIndex >>> 3] >>> (7 - (bitIndex & 7))) & 1) !== 0;
          bitIndex += 1;
        }
        if (maskBit(mask & 7, x, y)) dark = !dark;
        modules[y][x] = dark;
      }
    }
  }
  return modules;
}
