// Packages a release into web-ext-artifacts: the Firefox and Chrome
// extensions to upload, and the source zip Firefox Add-ons asks for because
// the scripts are bundled. The source is the last commit, so this refuses to
// run with uncommitted changes, which would be in the build but not the source.
//
// With --tag vX.Y.Z, as the release workflow passes, it first checks that the
// tag names the manifest's version.

import { execFileSync } from "node:child_process";
import fs from "node:fs";

const run = (command, ...args) => execFileSync(command, args, { stdio: "inherit" });
const OUT = "web-ext-artifacts";

if (execFileSync("git", ["status", "--porcelain"], { encoding: "utf8" }).trim()) {
  console.error("Commit your changes first: the source zip holds the last commit.");
  process.exit(1);
}

const { version } = JSON.parse(fs.readFileSync("src/manifest.json", "utf8"));
const tag = process.argv[process.argv.indexOf("--tag") + 1];
if (process.argv.includes("--tag") && tag !== `v${version}`) {
  console.error(`The tag ${tag} does not match the manifest's version ${version}; tag v${version} instead.`);
  process.exit(1);
}
run("npm", "run", "lint");
run("npx", "web-ext", "build", "--overwrite-dest", "--filename", `deckfall-firefox-${version}.zip`);
run(
  "npx",
  "web-ext",
  "build",
  "--overwrite-dest",
  "--source-dir",
  "dist/chrome",
  "--filename",
  `deckfall-chrome-${version}.zip`,
);
run("git", "archive", "--format=zip", `--output=${OUT}/deckfall-source-${version}.zip`, "HEAD");
console.log(`Packaged Deckfall ${version} in ${OUT}.`);
