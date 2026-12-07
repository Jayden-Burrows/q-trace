// Copies the ZXing WebAssembly file into public/ so the site serves it itself (see
// lib/client/decode-qr.ts). Runs after `npm install`, so the file always matches the
// installed zxing-wasm version. Plain Node, so it works on Windows too.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";

const source = "node_modules/zxing-wasm/dist/reader/zxing_reader.wasm";

if (existsSync(source)) {
  mkdirSync("public", { recursive: true });
  copyFileSync(source, "public/zxing_reader.wasm");
  console.log("copied zxing_reader.wasm to public/");
} else {
  console.warn("zxing-wasm is not installed: skipping the wasm copy");
}
