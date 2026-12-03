import { copyFile, mkdir } from "node:fs/promises";
import sharp from "sharp";

await mkdir("public/pwa", {recursive: true});
for (const file of ["latihan.html","latihan.js","beranda.js","bersama.js","ruang.css"]) {
  await copyFile(file, "public/" + file);
}
await copyFile("index.html","public/ruang.html");
// A local, scalable wordmark also supplies the installable app icons.
const icon = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128" rx="24" fill="#155541"/><g fill="none" stroke="#fffaf0" stroke-width="9" stroke-linecap="round"><path d="M32 32v54m0-18c0-22 34-22 34 0S32 91 32 68Z"/><path d="M96 55c-15-10-26 6-14 12l8 4c12 7 0 20-15 12"/></g></svg>');
for (const [name,size] of Object.entries({"pwa/icon-32":32,"pwa/apple-touch-icon":180,"pwa/icon-192":192,"pwa/icon-512":512,"pwa/maskable-512":512,"brand/logo":192})) {
  await sharp(icon).resize(size,size).png().toFile("public/" + name + ".png");
}
