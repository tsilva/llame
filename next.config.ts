import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import type { NextConfig } from "next";
import { execSync } from "child_process";
import path from "path";
import { withSentryConfig } from "@sentry/nextjs";

const DEFAULT_SENTRY_ORG = "tsilva";
const DEFAULT_SENTRY_PROJECT = path.basename(process.cwd());

const getGitHash = () => {
  const hostedCommitHash =
    process.env.VERCEL_GIT_COMMIT_SHA?.trim() ??
    process.env.GITHUB_SHA?.trim();

  if (hostedCommitHash) {
    return hostedCommitHash.slice(0, 7);
  }

  try {
    return execSync("git rev-parse --short HEAD").toString().trim();
  } catch {
    return "unknown";
  }
};

const handoffSourceMaps = process.env.SENTRY_MAP_HANDOFF === "true";

async function injectServerDebugIds({ distDir }: { distDir: string }) {
  const cli = process.env.SENTRY_HANDOFF_CLI;
  if (!cli || !path.isAbsolute(cli)) {
    throw new Error("Missing the verified Sentry CLI for the source-map handoff.");
  }
  execFileSync(cli, ["sourcemaps", "inject", "."], {
    cwd: path.resolve(distDir, "server"),
    env: { HOME: process.env.RUNNER_TEMP, NODE_ENV: "production" },
    stdio: "inherit",
  });
}

const cdn = "https://assets-llame.tsilva.eu/site-assets";
const useCdn = process.env.NEXT_R2 === "true";

function workerUrl() {
  const name = "llame-inference/worker.js";
  const hash = createHash("sha256").update(readFileSync(path.resolve("public", name))).digest("hex");
  return `${cdn}/${hash}/${name}?v=${hash}`;
}

const nextConfig: NextConfig = {
  ...(useCdn ? { assetPrefix: `${cdn}/next`, crossOrigin: "anonymous" } : {}),
  productionBrowserSourceMaps: handoffSourceMaps,
  ...(handoffSourceMaps ? { compiler: { runAfterProductionCompile: injectServerDebugIds } } : {}),
  output: "export",
  turbopack: {
    ...(handoffSourceMaps ? { debugIds: true } : {}),
    resolveAlias: {
      ...(useCdn ? { "@/lib/createInferenceWorker": "./src/lib/createCdnWorker.ts" } : {}),
      sharp: {
        browser: "./src/lib/empty-browser-module.ts",
      },
      "onnxruntime-node": {
        browser: "./src/lib/empty-browser-module.ts",
      },
    },
  },
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  env: {
    NEXT_PUBLIC_INFERENCE_URL: useCdn ? workerUrl() : "",
    GIT_COMMIT_HASH: getGitHash(),
  },
};

const isHostedBuild = process.env.VERCEL === "1" && Boolean(process.env.VERCEL_DEPLOYMENT_ID);

export default withSentryConfig(nextConfig, {
  sourcemaps: { disable: handoffSourceMaps || !isHostedBuild },
  webpack: { disableSentryConfig: !isHostedBuild },
  useRunAfterProductionCompileHook: isHostedBuild && !handoffSourceMaps ? undefined : false,
  authToken: isHostedBuild && !handoffSourceMaps ? process.env.SENTRY_AUTH_TOKEN : undefined,
  org: process.env.SENTRY_ORG ?? DEFAULT_SENTRY_ORG,
  project: process.env.SENTRY_PROJECT ?? DEFAULT_SENTRY_PROJECT,
  silent: !process.env.CI,
  widenClientFileUpload: true,
});
