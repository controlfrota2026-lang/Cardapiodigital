const VERSION = 6;
const SIZE = 17 + VERSION * 4;
const DATA_CODEWORDS = 136;
const ECC_CODEWORDS = 36;
const PAD_BYTES = [0xec, 0x11];
const MASK_PATTERNS = [
  (r, c) => ((r + c) % 2) === 0,
  (r) => (r % 2) === 0,
  (_, c) => (c % 3) === 0,
  (r, c) => ((r + c) % 3) === 0,
  (r, c) => (((Math.floor(r / 2) + Math.floor(c / 3)) % 2) === 0),
  (r, c) => (((r * c) % 2) + ((r * c) % 3) === 0),
  (r, c) => ((((r * c) % 2) + ((r * c) % 3)) % 2) === 0,
  (r, c) => ((((r + c) % 2) + ((r * c) % 3)) % 2) === 0,
];

const FORMAT_INFO_L = 0b01;

const GF_EXP = new Array(512);
const GF_LOG = new Array(256);
for (let i = 0; i < 256; i += 1) {
  GF_EXP[i] = i < 8 ? 1 << i : 0;
}
let x = 1;
for (let i = 0; i < 255; i += 1) {
  GF_EXP[i] = x;
  GF_LOG[x] = i;
  x <<= 1;
  if (x & 0x100) x ^= 0x11d;
}
for (let i = 255; i < 512; i += 1) {
  GF_EXP[i] = GF_EXP[i - 255];
}

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function gfPow(a, n) {
  return GF_EXP[(GF_LOG[a] * n) % 255];
}

function polyMul(a, b) {
  const res = new Array(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i += 1) {
    for (let j = 0; j < b.length; j += 1) {
      res[i + j] ^= gfMul(a[i], b[j]);
    }
  }
  return res;
}

function polyDiv(data, generator) {
  const result = data.slice();
  for (let i = 0; i < data.length - generator.length + 1; i += 1) {
    const coef = result[i];
    if (coef === 0) continue;
    for (let j = 1; j < generator.length; j += 1) {
      result[i + j] ^= gfMul(generator[j], coef);
    }
  }
  return result.slice(result.length - (generator.length - 1));
}

function makeGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    poly = polyMul(poly, [1, gfPow(2, i)]);
  }
  return poly;
}

function bytesFromText(text) {
  return Array.from(new TextEncoder().encode(text));
}

function pushBits(bits, value, length) {
  for (let i = length - 1; i >= 0; i -= 1) {
    bits.push((value >>> i) & 1);
  }
}

function buildDataBytes(text) {
  const bytes = bytesFromText(text);
  if (bytes.length > DATA_CODEWORDS - 2) {
    throw new Error('O link ficou longo demais para este gerador QR local.');
  }

  const bits = [];
  pushBits(bits, 0b0100, 4);
  pushBits(bits, bytes.length, 8);
  bytes.forEach((byte) => pushBits(bits, byte, 8));

  const remaining = DATA_CODEWORDS * 8 - bits.length;
  const terminator = Math.min(4, remaining);
  for (let i = 0; i < terminator; i += 1) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j += 1) {
      byte = (byte << 1) | bits[i + j];
    }
    dataBytes.push(byte);
  }

  let padIndex = 0;
  while (dataBytes.length < DATA_CODEWORDS) {
    dataBytes.push(PAD_BYTES[padIndex % 2]);
    padIndex += 1;
  }

  return dataBytes;
}

function encode(text) {
  const dataBytes = buildDataBytes(text);
  const generator = makeGeneratorPoly(ECC_CODEWORDS);
  const ecc = polyDiv(dataBytes.concat(new Array(ECC_CODEWORDS).fill(0)), generator);
  return dataBytes.concat(ecc);
}

function createMatrix() {
  return Array.from({ length: SIZE }, () => Array.from({ length: SIZE }, () => null));
}

function setModule(matrix, reserved, row, col, value, isReserved = true) {
  if (row < 0 || col < 0 || row >= SIZE || col >= SIZE) return;
  matrix[row][col] = value;
  if (isReserved) reserved[row][col] = true;
}

function drawFinder(matrix, reserved, row, col) {
  for (let r = -1; r <= 7; r += 1) {
    for (let c = -1; c <= 7; c += 1) {
      const rr = row + r;
      const cc = col + c;
      if (rr < 0 || cc < 0 || rr >= SIZE || cc >= SIZE) continue;
      const inFinder = r >= 0 && r <= 6 && c >= 0 && c <= 6;
      const ring = r === 0 || r === 6 || c === 0 || c === 6;
      const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
      setModule(matrix, reserved, rr, cc, inFinder && (ring || inner), true);
    }
  }
}

function drawTiming(matrix, reserved) {
  for (let i = 8; i < SIZE - 8; i += 1) {
    const val = i % 2 === 0;
    setModule(matrix, reserved, 6, i, val, true);
    setModule(matrix, reserved, i, 6, val, true);
  }
}

function drawAlignment(matrix, reserved, centerRow, centerCol) {
  for (let r = -2; r <= 2; r += 1) {
    for (let c = -2; c <= 2; c += 1) {
      const rr = centerRow + r;
      const cc = centerCol + c;
      const dist = Math.max(Math.abs(r), Math.abs(c));
      setModule(matrix, reserved, rr, cc, dist === 2 || dist === 0, true);
    }
  }
}

function reserveFormatInfo(reserved) {
  const coords = [];
  for (let i = 0; i <= 8; i += 1) {
    if (i !== 6) {
      coords.push([8, i]);
      coords.push([i, 8]);
    }
  }
  for (let i = 0; i < 7; i += 1) {
    coords.push([SIZE - 1 - i, 8]);
    coords.push([8, SIZE - 1 - i]);
  }
  coords.push([8, SIZE - 8]);
  coords.push([SIZE - 8, 8]);
  coords.push([8, SIZE - 7]);
  coords.push([SIZE - 7, 8]);
  coords.forEach(([r, c]) => { reserved[r][c] = true; });
}

function drawPatterns(matrix, reserved) {
  drawFinder(matrix, reserved, 0, 0);
  drawFinder(matrix, reserved, 0, SIZE - 7);
  drawFinder(matrix, reserved, SIZE - 7, 0);
  drawTiming(matrix, reserved);
  drawAlignment(matrix, reserved, 34, 34);
  setModule(matrix, reserved, 4 * VERSION + 9, 8, true, true);
  reserveFormatInfo(reserved);
}

function formatBits(mask) {
  const data = (FORMAT_INFO_L << 3) | mask;
  let bits = data << 10;
  const generator = 0b10100110111;
  for (let i = 14; i >= 10; i -= 1) {
    if ((bits >>> i) & 1) bits ^= generator << (i - 10);
  }
  return ((data << 10) | bits) ^ 0x5412;
}

function drawFormatInfo(matrix, reserved, mask) {
  const bits = formatBits(mask);
  const coordsA = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const coordsB = [
    [SIZE - 1, 8], [SIZE - 2, 8], [SIZE - 3, 8], [SIZE - 4, 8], [SIZE - 5, 8], [SIZE - 6, 8], [SIZE - 7, 8],
    [8, SIZE - 8], [8, SIZE - 7], [8, SIZE - 6], [8, SIZE - 5], [8, SIZE - 4], [8, SIZE - 3], [8, SIZE - 2], [8, SIZE - 1],
  ];
  coordsA.forEach(([r, c], idx) => setModule(matrix, reserved, r, c, ((bits >>> (14 - idx)) & 1) === 1, true));
  coordsB.forEach(([r, c], idx) => setModule(matrix, reserved, r, c, ((bits >>> (14 - idx)) & 1) === 1, true));
}

function placeData(matrix, reserved, codewords, mask) {
  let bitIndex = 0;
  let col = SIZE - 1;
  let upward = true;

  while (col > 0) {
    if (col === 6) col -= 1;
    for (let i = 0; i < SIZE; i += 1) {
      const row = upward ? SIZE - 1 - i : i;
      for (let c = 0; c < 2; c += 1) {
        const currentCol = col - c;
        if (reserved[row][currentCol]) continue;
        const byteIndex = Math.floor(bitIndex / 8);
        const bitPos = 7 - (bitIndex % 8);
        const bit = byteIndex < codewords.length ? ((codewords[byteIndex] >>> bitPos) & 1) : 0;
        const shouldFlip = MASK_PATTERNS[mask](row, currentCol);
        matrix[row][currentCol] = shouldFlip ? !bit : !!bit;
        bitIndex += 1;
      }
    }
    col -= 2;
    upward = !upward;
  }
}

function penaltyRule1(matrix) {
  let penalty = 0;
  for (let r = 0; r < SIZE; r += 1) {
    let runColor = matrix[r][0];
    let runLength = 1;
    for (let c = 1; c < SIZE; c += 1) {
      if (matrix[r][c] === runColor) {
        runLength += 1;
      } else {
        if (runLength >= 5) penalty += 3 + (runLength - 5);
        runColor = matrix[r][c];
        runLength = 1;
      }
    }
    if (runLength >= 5) penalty += 3 + (runLength - 5);
  }
  for (let c = 0; c < SIZE; c += 1) {
    let runColor = matrix[0][c];
    let runLength = 1;
    for (let r = 1; r < SIZE; r += 1) {
      if (matrix[r][c] === runColor) {
        runLength += 1;
      } else {
        if (runLength >= 5) penalty += 3 + (runLength - 5);
        runColor = matrix[r][c];
        runLength = 1;
      }
    }
    if (runLength >= 5) penalty += 3 + (runLength - 5);
  }
  return penalty;
}

function penaltyRule2(matrix) {
  let penalty = 0;
  for (let r = 0; r < SIZE - 1; r += 1) {
    for (let c = 0; c < SIZE - 1; c += 1) {
      const val = matrix[r][c];
      if (val === matrix[r][c + 1] && val === matrix[r + 1][c] && val === matrix[r + 1][c + 1]) {
        penalty += 3;
      }
    }
  }
  return penalty;
}

function penaltyRule3(matrix) {
  const patternA = [true, false, true, true, true, false, true, false, false, false, false];
  const patternB = [false, false, false, false, true, false, true, true, true, false, true];
  let penalty = 0;

  const check = (line) => {
    for (let i = 0; i <= line.length - 11; i += 1) {
      let matchA = true;
      let matchB = true;
      for (let j = 0; j < 11; j += 1) {
        if (line[i + j] !== patternA[j]) matchA = false;
        if (line[i + j] !== patternB[j]) matchB = false;
      }
      if (matchA || matchB) penalty += 40;
    }
  };

  for (let r = 0; r < SIZE; r += 1) check(matrix[r]);
  for (let c = 0; c < SIZE; c += 1) check(matrix.map((row) => row[c]));
  return penalty;
}

function penaltyRule4(matrix) {
  let dark = 0;
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      if (matrix[r][c]) dark += 1;
    }
  }
  const total = SIZE * SIZE;
  const percent = (dark * 100) / total;
  return Math.floor(Math.abs(percent - 50) / 5) * 10;
}

function cloneMatrix(matrix) {
  return matrix.map((row) => row.slice());
}

function buildMatrix(text, mask) {
  const matrix = createMatrix();
  const reserved = Array.from({ length: SIZE }, () => Array.from({ length: SIZE }, () => false));
  drawPatterns(matrix, reserved);
  const codewords = encode(text);
  placeData(matrix, reserved, codewords, mask);
  drawFormatInfo(matrix, reserved, mask);
  return matrix;
}

function chooseMask(text) {
  let bestMask = 0;
  let bestPenalty = Infinity;
  let bestMatrix = null;

  for (let mask = 0; mask < 8; mask += 1) {
    const matrix = buildMatrix(text, mask);
    const penalty = penaltyRule1(matrix) + penaltyRule2(matrix) + penaltyRule3(matrix) + penaltyRule4(matrix);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMask = mask;
      bestMatrix = matrix;
    }
  }

  return { mask: bestMask, matrix: bestMatrix };
}

function matrixToSvg(matrix, options = {}) {
  const scale = options.scale || 6;
  const quiet = options.quiet || 4;
  const size = (SIZE + quiet * 2) * scale;
  const bg = options.bg || '#ffffff';
  const fg = options.fg || '#111111';

  let rects = '';
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      if (matrix[r][c]) {
        rects += `<rect x="${(c + quiet) * scale}" y="${(r + quiet) * scale}" width="${scale}" height="${scale}" fill="${fg}"/>`;
      }
    }
  }

  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" shape-rendering="crispEdges" aria-label="QR Code">
      <rect width="100%" height="100%" fill="${bg}"/>
      ${rects}
    </svg>
  `.trim();
}

export function generateQrSvg(text, options = {}) {
  const { matrix } = chooseMask(String(text));
  return matrixToSvg(matrix, options);
}

