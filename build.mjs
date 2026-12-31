// Builds Deckfall into dist/firefox and dist/chrome. With --watch, builds
// again whenever a file in src changes.
//
// esbuild compiles the TypeScript, without checking types (`npm run
// typecheck` does that), and bundles each entry script with the modules it
// imports, since content scripts cannot load modules. src/manifest.json is
// Firefox's manifest; Chrome's swaps Firefox's background scripts and sidebar
// for a service worker and Chrome's side panel, as each browser warns about
// the other's keys.

import * as esbuild from "esbuild";
import fs from "node:fs";

const ENTRIES = {
  background: "src/background.ts",
  content: "src/content.ts",
  goldfish: "src/goldfish.ts",
  popup: "src/popup/main.ts",
};
const STATIC = ["src/popup/popup.html", "src/popup/popup.css", "src/content.css"];

const manifests = {
  firefox: (m) => m,
  chrome: ({ sidebar_action, commands, browser_specific_settings, ...m }) => ({
    ...m,
    background: { service_worker: "background.js" },
    permissions: [...m.permissions, "sidePanel"],
    side_panel: { default_path: "popup.html?panel" },
  }),
};

// Copies the files esbuild does not handle, with the icon's PNGs (see
// icons.mjs), and writes the manifest.
function copyStatic(out, browser) {
  for (const file of STATIC) fs.copyFileSync(file, `${out}/${file.split("/").pop()}`);
  fs.mkdirSync(`${out}/icons`, { recursive: true });
  for (const file of fs.readdirSync("icon").filter((f) => f.endsWith(".png"))) {
    fs.copyFileSync(`icon/${file}`, `${out}/icons/${file}`);
  }
  const manifest = manifests[browser](JSON.parse(fs.readFileSync("src/manifest.json", "utf8")));
  fs.writeFileSync(`${out}/manifest.json`, JSON.stringify(manifest, null, 2) + "\n");
}

const watch = process.argv.includes("--watch");
const contexts = [];

for (const browser of Object.keys(manifests)) {
  const out = `dist/${browser}`;
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const context = await esbuild.context({
    entryPoints: ENTRIES,
    outdir: out,
    bundle: true,
    format: "iife",
    logLevel: "info",
    plugins: [{ name: "static", setup: (build) => build.onEnd(() => copyStatic(out, browser)) }],
  });
  contexts.push(context);
  if (watch) await context.watch();
  else await context.rebuild();
}

if (watch) {
  // esbuild only watches the scripts it bundles, so rebuild for the rest.
  fs.watch("src", { recursive: true }, (_, file) => {
    if (file && !file.endsWith(".ts")) for (const context of contexts) context.rebuild();
  });
} else {
  for (const context of contexts) await context.dispose();
}
