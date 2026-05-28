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

await Promise.all(
  outputs.map(({ file, size }) =>
    sharp(src).resize(size, size).png().toFile(file).then(() =>
      console.log(`Generated ${file}`)
    )
  )
);

console.log("Done.");
