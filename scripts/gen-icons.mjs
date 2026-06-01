import sharp from "sharp";
import toIco from "to-ico";
import { existsSync, readFileSync, writeFileSync } from "fs";

const src = "./public/images/logo.png";

if (!existsSync(src)) {
  console.error("Error: public/images/logo.png not found.");
  process.exit(1);
}

// Creates a circular SVG mask at the given size
const circleMask = (size) => Buffer.from(
  `<svg viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
    <circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="white"/>
  </svg>`
);

const resizeCircular = (size) =>
  sharp(src)
    .resize(size, size)
    .composite([{ input: circleMask(size), blend: "dest-in" }])
    .png()
    .toBuffer();

// PNG icon sizes
const pngOutputs = [
  { file: "./public/icon-512.png",         size: 512 },
  { file: "./public/icon-192.png",         size: 192 },
  { file: "./public/apple-touch-icon.png", size: 180 },
  { file: "./public/favicon-32.png",       size: 32  },
];

// Generate PNG icons
await Promise.all(
  pngOutputs.map(async ({ file, size }) => {
    const buf = await resizeCircular(size);
    writeFileSync(file, buf);
    console.log(`Generated ${file}`);
  })
);

// Generate favicon.ico (multi-size: 16, 32, 48)
const icoSizes = [16, 32, 48];
const icoBuffers = await Promise.all(icoSizes.map((s) => resizeCircular(s)));
const icoBuffer = await toIco(icoBuffers);
writeFileSync("./public/favicon.ico", icoBuffer);
console.log("Generated ./public/favicon.ico");

// Generate favicon.svg (SVG wrapping the logo as base64 with circular clip)
const logoBase64 = readFileSync(src).toString("base64");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 64 64">
  <defs>
    <clipPath id="c"><circle cx="32" cy="32" r="32"/></clipPath>
  </defs>
  <image href="data:image/png;base64,${logoBase64}" width="64" height="64" clip-path="url(#c)"/>
</svg>`;
writeFileSync("./public/favicon.svg", svg);
console.log("Generated ./public/favicon.svg");

console.log("Done.");
