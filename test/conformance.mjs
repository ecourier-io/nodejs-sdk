import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { Mismatch } from "./compare.mjs";
import { runFixture } from "./fixture.mjs";

// The fixtures are kept outside this repository. CONFORMANCE_DIR names a checkout of them,
// and CONFORMANCE_LOCK the file that pins its commit. A run without them covers the other
// tests alone, and says so as its last line.
const root = process.env.CONFORMANCE_DIR;
if (!root) {
  console.log(
    "The conformance fixtures were NOT run: CONFORMANCE_DIR is not set. See CONTRIBUTING.md.",
  );
  process.exit(0);
}
if (!existsSync(join(root, "conformance"))) {
  throw new Error("CONFORMANCE_DIR has no conformance fixtures: " + root);
}
const lockPath = process.env.CONFORMANCE_LOCK;
if (!lockPath) throw new Error("CONFORMANCE_LOCK is not set. See CONTRIBUTING.md.");
const lock = JSON.parse(readFileSync(lockPath, "utf8"));
if (lock.commit === null) console.log("SDK is not pinned. Testing the fixtures' working tree.");
else {
  const git = (...args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();
  if (git("rev-parse", "HEAD") !== lock.commit || git("status", "--porcelain")) {
    throw new Error("The fixtures do not match the clean commit in " + lockPath + ".");
  }
}
const read = (path) => parse(readFileSync(path, "utf8"));
const operations = read(join(root, "surface/operations.yaml")).operations;
const base = join(root, "conformance");
const file = (name) => readFileSync(join(base, "files", name));
const manifest = read(join(base, "must-fail.yaml")).cases;
const skips = JSON.parse(readFileSync(new URL("./skips.json", import.meta.url), "utf8"));
let failed = 0;
const counts = { fixtures: 0, "must-fail": 0 };
for (const group of ["fixtures", "must-fail"]) {
  const dir = join(base, group);
  const paths = readdirSync(dir, { recursive: true })
    .filter((path) => path.endsWith(".yaml"))
    .sort();
  if (!paths.length) throw new Error("No " + group + " found.");
  if (group === "must-fail") {
    const names = new Set(paths.map((path) => path.slice(0, -5).split("\\").join("/")));
    for (const name of Object.keys(manifest)) {
      if (!names.has(name)) throw new Error("Missing must-fail fixture: " + name);
    }
  }
  for (const path of paths) {
    const name = path.slice(0, -5).split("\\").join("/");
    const fixture = read(join(dir, path));
    const label = group + "/" + name;
    if (group === "fixtures" && Object.hasOwn(skips, name)) {
      console.log("SKIP", label, skips[name]);
      continue;
    }
    let failure;
    try {
      await runFixture(fixture, operations, file);
    } catch (error) {
      failure = error;
    }
    if (group === "fixtures" && !failure) {
      counts[group]++;
      console.log("PASS", label);
    } else if (
      group === "must-fail" &&
      failure instanceof Mismatch &&
      manifest[name]?.at === failure.path
    ) {
      counts[group]++;
      console.log("EXPECTED", label, failure.path);
    } else {
      failed++;
      console.error("FAIL", label, failure?.stack ?? "unexpected success");
    }
  }
}
console.log(
  `${counts.fixtures} fixtures passed, ${counts["must-fail"]} must-fail fixtures failed ` +
    `where they should, ${failed} failures.`,
);
if (failed) process.exitCode = 1;
