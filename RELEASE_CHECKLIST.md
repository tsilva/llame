# Release Checklist

## Automated gates

- `npm run lint`
- `npm test`
- `npm run test:e2e`
- `npm run build`
- `npm run smoke`

## Manual browser/device matrix

- Chrome latest on desktop: WebGPU path, model load, send, stop, image attach, reload persistence.
- Edge latest on desktop: WebGPU path, model switch, fallback banner handling.
- Safari latest on macOS: WASM fallback, basic chat, settings, persistence, layout.
- Mobile Safari: layout, sidebar, settings, persistence, non-WebGPU messaging.
- Mobile Chrome: layout, sidebar, settings, persistence, non-WebGPU messaging.

## Deployment checks

- `NEXT_PUBLIC_SENTRY_DSN` is set for production if error reporting is desired.
- `NEXT_PUBLIC_SENTRY_ENABLED=true` is set only when you intentionally want Sentry enabled outside production.
- `NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE` is set only if you need to override the default production tracing sample rate.
- The pinned GitHub Actions jobs synchronize allowlisted Production settings from Infisical and upload encrypted source maps through the isolated Sentry job. Keep the upload token out of the application build.
- `NEXT_PUBLIC_GA_MEASUREMENT_ID` is set only if analytics should be enabled.
- `vercel.json` contains COOP/COEP, CSP, referrer, content-type, and permissions headers.
- The live deployment serves the static export and preserves `SharedArrayBuffer` support.

## Release and rollback

Production delivery follows successful CI on the exact main commit. A manual
`stage_prebuilt` run stages without promoting. Local builds use the original
same-origin worker. With `NEXT_R2=true`, the build compiles a standalone
inference module and loads it through a local module worker. The client and
the worker pin their dependencies by SHA-256. Never put prompts, models,
private configuration or source maps in the public bucket.

- Verify all public assets before promotion, including the ONNX module and
  binary. If Cloudflare challenges a read, require the same checks from
  the independent hosted verifier. A challenge alone never passes.
- Verify a ready worker in a fresh chat, isolation, equation fonts and the
  correct release on direct model URLs. The chat rewrite stays uncached.
- Only the anonymous query-free homepage is eligible for a 24-hour edge
  lifetime. Browsers revalidate. Confirm the targeted purge and replacement
  HIT in the release log. Use the read-only `cache_audit` dispatch to repeat
  the daily check. Lighthouse runs separately.
- Retain the previous manifest and its assets. After rolling back to a
  verified deployment, repeat the exact homepage purge and verify the
  restored release, asset versions and chat startup before resuming releases.

## Production support rules

- Curated presets are the only supported production models.
- Community search results remain experimental and should not be treated as support commitments.
- Prompt text, raw model output, and image payloads must not be sent to telemetry providers.
