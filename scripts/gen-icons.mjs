import sharp from "sharp";
import { existsSync } from "fs";

const src = "./public/images/logo.png";

if (!existsSync(src)) {
  console.error("Error: public/images/logo.png not found.");
  process.exit(1);
}

const outputs = [
  { file: "./public/icon-512.png",         size: 512 },
  { file: "./public/icon-192.png",         size: 192 },
  { file: "./public/apple-touch-icon.png", size: 180 },
  { file: "./public/favicon-32.png",       size: 32  },
];

// Creates a circular SVG mask at the given size
const circleMask = (size) => Buffer.from(
  `<svg viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
    <circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="white"/>
  </svg>`
);

await Promise.all(
  outputs.map(async ({ file, size }) => {
    await sharp(src)
      .resize(size, size)
      .composite([{ input: circleMask(size), blend: "dest-in" }])
      .png()
      .toFile(file);
    console.log(`Generated ${file}`);
  })
);

console.log("Done.");
