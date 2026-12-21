# LLAME development

Use the pnpm version pinned in `package.json`.

## Install

```bash
git clone https://github.com/tsilva/llame.git
cd llame
pnpm install --frozen-lockfile
pnpm dev --port auto
```

Open the URL printed by the server.

## Commands

```bash
pnpm dev --port auto  # start local dev server
pnpm build    # build static export
pnpm lint     # run ESLint
pnpm test     # run unit tests
pnpm run check:verified-model-sitemap
```

## Browser behavior and build requirements

The sitemap lists the homepage and model chat pages. Preset and verified model pages use the same route list for the static build and the sitemap.

- Local builds skip Sentry source-map uploads. GitHub Actions seals the browser, inference worker and server maps for the isolated Sentry uploader.
- This repo enforces pnpm for installs.
- The browser-only inference dependency graph excludes `onnxruntime-node`. Next lint keeps its rules and uses a compatible `tinyglobby` registry alias for project-directory discovery; `pnpm test:dependency-security` verifies both boundaries.
- `pnpm install` configures the repo-managed pre-commit hook in `githooks/`.
- Models are downloaded from Hugging Face into the browser.
- Browser-tested model status lives in `src/config/verifiedModels.ts`; models that load and answer plausibly are marked verified, while known failing presets are marked broken with a reason.
- WebGPU is the supported inference device.
- Tokenization view can colorize the prompt input and visible chat messages after the selected model is loaded, using that model's tokenizer in the inference worker.
- Conversations, including uploaded images, are stored in IndexedDB, with `llame-` localStorage keys for settings and migration state.
- Vercel serves the static export with COOP/COEP and CSP headers for browser inference. GitHub Actions publishes versioned public assets to R2. See the [release checklist](../RELEASE_CHECKLIST.md) for verification and rollback.

## First use and storage

Choose **SmolLM2 135M** for lightweight text chat, or keep **Qwen3.5 0.8B** for images. **More models** opens a local list. Select a row to switch models, or use its info button to see the source, verification status and estimated device fit. Searching or choosing **Browse Hugging Face** requests catalog metadata from Hugging Face. The filter button limits results to likely fits and offers sorting for Hub results.

The lightweight list prioritizes small text downloads. SmolLM2 135M has previously been tested in LLAME. LFM2.5 350M and Gemma 3 270M use experimental four-bit exports. A small download does not guarantee a model will fit in memory. Sizes include the selected ONNX files and tokenizer at each preset revision. Search results outside the presets use rough estimates when available.

Type a prompt, pick a starter or attach an image with a compatible chat model. **Try a sample book page** uses the bundled image. Cancelling the confirmation or the transfer keeps the draft in the current chat. Completed files can be reused by the browser. Downloading a model does not guarantee offline access to the site or model metadata.

Open **Settings** to review chat usage, remove one model revision or clean up incomplete files. Removing a model leaves conversations and their images intact. Individual chat deletion offers **Undo** for ten seconds in the same tab. Clearing all history requires confirmation.

On small screens, **More options** contains tokenization, raw conversation view and runtime information. Expand **Generation details** under a response to see performance and the stop reason.

## Architecture

![llame architecture diagram](../architecture.png)

## Delivery and dependencies

Production delivery runs on pushes to `main` through the pinned shared GitHub Actions workflow. See [production delivery](production-delivery.md) for manual secret rotation, Vercel isolation, public configuration, failure handling and recovery.

Dependency security checks pin the fixed matcher and traversal packages. The 24-hour package hold applies to every package, with no exceptions. The patches in [`patches/`](../patches/) preserve legacy ESLint imports and migrate its internal-module rule to the safe matcher API. The existing test command includes compatibility, adversarial-pattern, cancellation, and Next/Sentry file-selection regressions; these run locally without service credentials or source-map uploads.
