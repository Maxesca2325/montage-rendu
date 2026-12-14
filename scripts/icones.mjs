// Dessine les icônes de l'éditeur (PNG) sans dépendance : fond bleu, triangle de lecture, pistes.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const bloc = (type, data) => {
  const t = Buffer.from(type, "ascii");
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  t.copy(out, 4);
  data.copy(out, 8);
  out.writeUInt32BE(crc(Buffer.concat([t, data])), 8 + data.length);
  return out;
};

const dessiner = (n) => {
  const px = Buffer.alloc(n * (n * 3 + 1));
  const s = n / 512;
  for (let y = 0; y < n; y++) {
    px[y * (n * 3 + 1)] = 0;
    for (let x = 0; x < n; x++) {
      const X = x / s, Y = y / s;
      let c = [0x4f, 0x6b, 0xff];
      // Triangle de lecture.
      if (X >= 190 && X <= 350 && Math.abs(Y - 210) <= ((X - 190) * -0.55 + 88) && Y >= 122 && Y <= 298) c = [255, 255, 255];
      // Trois pistes de timeline.
      const pistes = [[110, 330, 200], [110, 370, 310], [110, 410, 260]];
      for (const [x0, y0, l] of pistes) if (X >= x0 && X <= x0 + l && Y >= y0 && Y <= y0 + 22) c = [255, 255, 255];
      if (X >= 330 && X <= 402 && Y >= 370 && Y <= 392) c = [0xff, 0xd2, 0x3f];
      const i = y * (n * 3 + 1) + 1 + x * 3;
      px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(n, 0);
  ihdr.writeUInt32BE(n, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloc("IHDR", ihdr),
    bloc("IDAT", deflateSync(px)),
    bloc("IEND", Buffer.alloc(0)),
  ]);
};

mkdirSync("editeur/public", { recursive: true });
writeFileSync("editeur/public/icon-192.png", dessiner(192));
writeFileSync("editeur/public/icon-512.png", dessiner(512));
writeFileSync("editeur/public/apple-touch-icon.png", dessiner(180));
