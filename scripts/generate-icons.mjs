// Gera os PNGs de ícone a partir da marca em SVG. Rode com: node scripts/generate-icons.mjs
import sharp from "sharp";
import { writeFile } from "node:fs/promises";

const GRADIENT = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8B7CFF"/><stop offset="1" stop-color="#45D6B5"/></linearGradient></defs>`;
const MARK = `<g fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 44c5 0 7-6 11-11s8-9 14-12"/><path d="M36.5 19.5H46v9.5"/></g><circle cx="19" cy="44" r="4.5" fill="#fff"/>`;

// Cantos arredondados: favicon e ícone "any" do manifest.
const rounded = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${GRADIENT}<rect width="64" height="64" rx="16" fill="url(#g)"/>${MARK}</svg>`;
// Quadrado cheio: o iOS e o Android aplicam a própria máscara.
const fullBleed = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${GRADIENT}<rect width="64" height="64" fill="url(#g)"/>${MARK}</svg>`;
// Maskable: a marca precisa caber na zona segura (círculo de 80%).
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${GRADIENT}<rect width="64" height="64" fill="url(#g)"/><g transform="translate(32 32) scale(0.78) translate(-32 -32)">${MARK}</g></svg>`;

const png = (svg, size) => sharp(Buffer.from(svg), { density: 1200 }).resize(size, size).png().toBuffer();

await writeFile("src/app/apple-icon.png", await png(fullBleed, 180));
await writeFile("public/icons/icon-192.png", await png(rounded, 192));
await writeFile("public/icons/icon-512.png", await png(rounded, 512));
await writeFile("public/icons/maskable-512.png", await png(maskable, 512));
console.log("Ícones gerados.");
