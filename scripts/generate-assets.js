import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function createCrcTable() {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      if (c & 1) {
        c = 0xedb88320 ^ (c >>> 1);
      } else {
        c = c >>> 1;
      }
    }
    table[n] = c;
  }
  return table;
}

const crcTable = createCrcTable();

function calculateCrc(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);

  const crcTarget = Buffer.concat([typeBuf, data]);
  const crc = calculateCrc(crcTarget);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc, 0);

  return Buffer.concat([lenBuf, crcTarget, crcBuf]);
}

function createPng(width, height, getPixel) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8; // 8 bits
  ihdrData[9] = 6; // RGBA
  ihdrData[10] = 0; // compression
  ihdrData[11] = 0; // filter
  ihdrData[12] = 0; // interlace
  const ihdr = makeChunk('IHDR', ihdrData);

  // Scanlines with filter byte 0
  const rowSize = 1 + width * 4;
  const rawData = Buffer.alloc(height * rowSize);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * rowSize;
    rawData[rowOffset] = 0; // Filter None

    for (let x = 0; x < width; x++) {
      const pixelOffset = rowOffset + 1 + x * 4;
      const [r, g, b, a] = getPixel(x, y, width, height);
      rawData[pixelOffset] = r;
      rawData[pixelOffset + 1] = g;
      rawData[pixelOffset + 2] = b;
      rawData[pixelOffset + 3] = a;
    }
  }

  const compressedData = zlib.deflateSync(rawData);
  const idat = makeChunk('IDAT', compressedData);
  const iend = makeChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdr, idat, iend]);
}

// Logo definitions
const logos = [
  {
    name: 'gotyme.png',
    bg: [0, 208, 156], // GoTyme Emerald
    draw: (x, y, size) => {
      // Rounded square badge with GoTyme cyan/emerald diamond
      const cx = size / 2;
      const cy = size / 2;
      const dist = Math.hypot(x - cx, y - cy);
      if (dist < size * 0.38) {
        return [0, 208, 156, 255];
      }
      return [0, 43, 48, 255];
    },
  },
  {
    name: 'maya.png',
    bg: [0, 255, 119], // Maya Electric Green
    draw: (x, y, size) => {
      const cx = size / 2;
      const cy = size / 2;
      const dist = Math.hypot(x - cx, y - cy);
      if (dist < size * 0.38) {
        return [0, 255, 119, 255];
      }
      return [11, 16, 21, 255];
    },
  },
  {
    name: 'gcash.png',
    bg: [0, 92, 230], // GCash Azure
    draw: (x, y, size) => {
      const cx = size / 2;
      const cy = size / 2;
      const dist = Math.hypot(x - cx, y - cy);
      if (dist < size * 0.38) {
        return [56, 189, 248, 255];
      }
      return [0, 62, 168, 255];
    },
  },
  {
    name: 'seabank.png',
    bg: [255, 91, 0], // SeaBank Vivid Orange
    draw: (x, y, size) => {
      const cx = size / 2;
      const cy = size / 2;
      const dist = Math.hypot(x - cx, y - cy);
      if (dist < size * 0.38) {
        return [255, 91, 0, 255];
      }
      return [61, 20, 0, 255];
    },
  },
  {
    name: 'bpi.png',
    bg: [220, 38, 38], // BPI Crimson
    draw: (x, y, size) => {
      const cx = size / 2;
      const cy = size / 2;
      const dist = Math.hypot(x - cx, y - cy);
      if (dist < size * 0.38) {
        return [239, 68, 68, 255];
      }
      return [42, 8, 8, 255];
    },
  },
  {
    name: 'unionbank.png',
    bg: [249, 115, 22], // UnionBank Amber
    draw: (x, y, size) => {
      const cx = size / 2;
      const cy = size / 2;
      const dist = Math.hypot(x - cx, y - cy);
      if (dist < size * 0.38) {
        return [249, 115, 22, 255];
      }
      return [31, 22, 16, 255];
    },
  },
];

const logosDir = path.resolve('public', 'logos');
fs.mkdirSync(logosDir, { recursive: true });

for (const logo of logos) {
  const buf = createPng(96, 96, (x, y, w, h) => logo.draw(x, y, w));
  fs.writeFileSync(path.join(logosDir, logo.name), buf);
}

// Generate PWA icons (192 and 512)
function drawPwaIcon(x, y, w, h) {
  const cx = w / 2;
  const cy = h / 2;
  const dist = Math.hypot(x - cx, y - cy);
  if (dist < w * 0.42) {
    const ratio = (x + y) / (w + h);
    return [
      Math.floor(99 + ratio * (56 - 99)),
      Math.floor(102 + ratio * (189 - 102)),
      Math.floor(241 + ratio * (248 - 241)),
      255,
    ];
  }
  return [11, 15, 23, 255];
}

fs.writeFileSync('public/pwa-192x192.png', createPng(192, 192, drawPwaIcon));
fs.writeFileSync('public/pwa-512x512.png', createPng(512, 512, drawPwaIcon));

console.log('Successfully generated all brand logos and PWA icons!');
