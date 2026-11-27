import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { mkdtemp, readFile, writeFile, rm, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { localServer } from "./local.mjs";

const execute = promisify(execFile);
const require = createRequire(import.meta.url);
const manifest = require("../package.json");

test(
  "the installed tarball loads both ways, makes local calls and types every example",
  { timeout: 120_000 },
  async (context) => {
    const directory = await mkdtemp(join(tmpdir(), "ecourier-consumer-"));
    context.after(() => rm(directory, { recursive: true, force: true }));
    const cwd = directory;
    // npm supplies its JS entry point. Using Node avoids platform-specific shell wrappers.
    const npm = (args, workingDirectory) =>
      execute(process.execPath, [process.env.npm_execpath, ...args], { cwd: workingDirectory });
    await npm(["pack", "--pack-destination", directory], process.cwd());
    const [archive] = await readdir(directory);
    const consumerPackage = { name: "sdk-consumer", private: true, type: "module" };
    await writeFile(join(directory, "package.json"), JSON.stringify(consumerPackage));
    const nodeTypes = "@types/node@" + require("@types/node/package.json").version;
    await npm(
      ["install", "--prefer-offline", "--no-audit", "--no-fund", "./" + archive, nodeTypes],
      cwd,
    );
    const installed = join(directory, "node_modules", "@ecourier", "sdk");
    assert.deepEqual((await readdir(installed)).sort(), [
      "LICENSE",
      "README.md",
      "dist",
      "package.json",
    ]);
    const agents = [];
    const baseUrl = await localServer(context, (request, response) => {
      agents.push(request.headers["user-agent"]);
      response.end("installed");
    });
    const call = [
      "const client = new EcourierClient('local-key', {baseUrl: process.argv[2]});",
      "try {",
      "  const response = await client.request('GET', '/ping');",
      "  if (!(response instanceof Response)) throw Error('Expected global Response');",
      "  if (await response.text() !== 'installed') throw Error('Missing loopback reply');",
      "} finally { await client.close(); }",
    ].join("\n");
    for (const [name, source] of [
      ["import.mjs", 'import {EcourierClient} from "@ecourier/sdk";\n' + call],
      [
        "require.cjs",
        'const {EcourierClient} = require("@ecourier/sdk");\n(async () => {' + call + "})();",
      ],
    ]) {
      await writeFile(join(directory, name), source);
      await execute(process.execPath, [name, baseUrl], { cwd });
    }
    assert.equal(agents.length, 2);
    for (const agent of agents)
      assert.ok(agent.startsWith("ecourier-nodejs-sdk/" + manifest.version + " "));

    const readme = await readFile(join(installed, "README.md"), "utf8");
    const examples = [...readme.matchAll(/^```ts\n([\s\S]*?)^```$/gmu)].map((match) => match[1]);
    const source = examples.join("\n");
    assert.equal(source.trim(), (await readFile("test/caller.mts", "utf8")).trim());
    await writeFile(join(directory, "examples.mts"), source);
    const { compilerOptions } = require("../tsconfig.json");
    await writeFile(
      join(directory, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: { ...compilerOptions, rootDir: ".", noEmit: true },
        include: ["examples.mts"],
      }),
    );
    await execute(process.execPath, [resolve("node_modules/typescript/bin/tsc"), "-p", "."], {
      cwd,
    });
  },
);
