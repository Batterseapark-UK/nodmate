import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const mark = (maskable) => `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${maskable ? 0 : 96}" fill="#0b1f3a"/>
  <rect x="${maskable ? 136 : 112}" y="${maskable ? 220 : 206}" width="${maskable ? 240 : 288}" height="28" rx="14" fill="#ffffff"/>
  <rect x="${maskable ? 136 : 112}" y="${maskable ? 276 : 270}" width="${maskable ? 150 : 180}" height="28" rx="14" fill="#9ec0e6"/>
</svg>`;

await mkdir("public/icons", { recursive: true });
await sharp(Buffer.from(mark(false))).resize(512, 512).png().toFile("public/icons/icon-512.png");
await sharp(Buffer.from(mark(false))).resize(192, 192).png().toFile("public/icons/icon-192.png");
await sharp(Buffer.from(mark(true))).resize(512, 512).png().toFile("public/icons/icon-maskable-512.png");
await sharp(Buffer.from(mark(true))).resize(180, 180).png().toFile("public/apple-touch-icon.png");
