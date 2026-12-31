// Renders icon/icon.svg into the PNG sizes the manifest names, next to it as
// icon/icon-<size>.png. Chrome takes no SVG icons, so both builds use these.
//
// With --check, writes nothing and fails when a PNG is missing or does not
// match a fresh render, which means icon.svg changed without `npm run icons`.
// It compares pixels, allowing each channel to differ by TOLERANCE, since
// resvg may smooth edges a little differently on another CPU, such as CI's.

import { Resvg } from "@resvg/resvg-js";
import fs from "node:fs";
import zlib from "node:zlib";

const SIZES = [16, 32, 48, 96, 128];
const TOLERANCE = 4; // of 255
const SVG = "icon/icon.svg";
const png = (size) => `icon/icon-${size}.png`;

// The RGBA pixels of a PNG as resvg writes them: 8-bit RGBA, not interlaced.
// Null for any other PNG, which a fresh render would replace anyway. (resvg's
// own pixels are premultiplied by alpha, so both sides are read from PNGs.)
function pixels(data) {
  const chunks = [];
  let header;
  for (let at = 8; at < data.length;) {
    const length = data.readUInt32BE(at);
    const type = data.toString("latin1", at + 4, at + 8);
    const body = data.subarray(at + 8, at + 8 + length);
    if (type === "IHDR") header = body;
    if (type === "IDAT") chunks.push(body);
    at += 12 + length;
  }
  if (!header || header[8] !== 8 || header[9] !== 6 || header[12] !== 0) return null;
  const width = header.readUInt32BE(0);
  const height = header.readUInt32BE(4);
  const raw = zlib.inflateSync(Buffer.concat(chunks));
  const stride = width * 4;
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const value = raw[y * (stride + 1) + 1 + x];
      const a = x >= 4 ? out[y * stride + x - 4] : 0;
      const b = y > 0 ? out[(y - 1) * stride + x] : 0;
      const c = x >= 4 && y > 0 ? out[(y - 1) * stride + x - 4] : 0;
      const paeth = () => {
        const p = a + b - c;
        const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
        return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      };
      const predicted = [0, a, b, (a + b) >> 1, paeth()][filter];
      out[y * stride + x] = (value + predicted) & 0xff;
    }
  }
  return { width, height, data: out };
}

function matches(file, rendered) {
  if (!fs.existsSync(file)) return false;
  const saved = pixels(fs.readFileSync(file));
  const fresh = pixels(rendered);
  if (!saved || saved.width !== fresh.width || saved.height !== fresh.height) return false;
  return fresh.data.every((value, i) => Math.abs(value - saved.data[i]) <= TOLERANCE);
}

const check = process.argv.includes("--check");
const svg = fs.readFileSync(SVG);
const outdated = [];
for (const size of SIZES) {
  const rendered = new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng();
  if (!check) fs.writeFileSync(png(size), rendered);
  else if (!matches(png(size), rendered)) outdated.push(png(size));
}

if (outdated.length) {
  console.error(`${outdated.join(", ")} do not match ${SVG}. Run \`npm run icons\` and commit the result.`);
  process.exit(1);
}
console.log(check ? `Icons match ${SVG}.` : `Wrote ${SIZES.map(png).join(", ")}.`);
