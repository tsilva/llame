import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";

const maps = process.env.SENTRY_MAP_HANDOFF === "true";

function inject(directory) {
  const cli = process.env.SENTRY_HANDOFF_CLI;
  if (!cli || !isAbsolute(cli) || !process.env.RUNNER_TEMP) throw Error("Missing verified Sentry tools");
  execFileSync(cli, ["sourcemaps", "inject", "."], {
    cwd: directory, env: { HOME: process.env.RUNNER_TEMP }, stdio: "inherit",
  });
}

// The shared handoff injects Debug IDs into .mjs files too. Hash the bytes
// that will be served, leaving the tracked vendor runtime untouched. The
// shared packager checks this prediction against the actual post-injection URL.
async function moduleBytes(name) {
  if (!maps) return readFile("public/" + name);
  const temp = await mkdtemp(resolve(process.env.RUNNER_TEMP, "ort-module-"));
  try {
    await mkdir(resolve(temp, "onnxruntime"));
    await copyFile("public/" + name, resolve(temp, name));
    inject(temp);
    return await readFile(resolve(temp, name));
  } finally {
    await rm(temp, { recursive: true });
  }
}

async function runtimeUrl(ext) {
  const name = "onnxruntime/ort-wasm-simd-threaded.asyncify." + ext;
  const bytes = ext === "mjs" ? await moduleBytes(name) : await readFile("public/" + name);
  const digest = createHash("sha256").update(bytes).digest("hex");
  return `https://assets-llame.tsilva.eu/site-assets/${digest}/${name}?v=${digest}`;
}

// These generated files must never leak into a later same-origin build.
const dir = resolve("public/llame-inference");
for (const name of ["worker.js", "worker.js.map"]) await rm(resolve(dir, name), { force: true });

if (process.env.NEXT_R2 === "true") {
  const { build } = await import("vite");
  const result = await build({
    configFile: false,
    publicDir: false,
    resolve: { alias: {
      "@": resolve("src"),
      sharp: resolve("src/lib/empty-browser-module.ts"),
      "onnxruntime-node": resolve("src/lib/empty-browser-module.ts"),
    } },
    define: {
      "process.env.NEXT_PUBLIC_ORT_MODULE": JSON.stringify(await runtimeUrl("mjs")),
      "process.env.NEXT_PUBLIC_ORT_WASM": JSON.stringify(await runtimeUrl("wasm")),
    },
    build: {
      target: "es2022",
      write: false,
      sourcemap: maps ? "hidden" : false,
      rolldownOptions: {
        input: "src/workers/inference.worker.ts",
        output: { entryFileNames: "worker.js", codeSplitting: false, format: "es" },
      },
    },
  });
  await mkdir(dir, { recursive: true });
  const emitted = new Set();
  for (const file of result.output) {
    // ONNX includes an unused WASM fallback. The explicit wasmPaths pair
    // above points to the same runtime files as the local application.
    if (file.type === "asset" && /^assets\/ort-wasm-simd-threaded\.asyncify-[\w-]+\.wasm$/.test(file.fileName)) continue;
    assert.ok(file.fileName === "worker.js" || (maps && file.fileName === "worker.js.map"),
      "Unexpected inference output: " + file.fileName);
    if (file.type === "chunk") {
      assert.equal(file.imports.length + file.dynamicImports.length, 0, "Worker must be self-contained");
    }
    await writeFile(resolve(dir, file.fileName), file.code ?? file.source, { flag: "wx" });
    emitted.add(file.fileName);
  }
  assert.ok(emitted.has("worker.js"), "Missing inference module");
  if (maps) {
    assert.ok(emitted.has("worker.js.map"), "Missing private worker source map");
    inject(dir);
  }
}
