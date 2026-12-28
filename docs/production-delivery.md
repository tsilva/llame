# Production delivery

A successful `CI` completion for a push to `main` triggers `.github/workflows/production-delivery.yml` through `workflow_run`. The pinned `release-eligibility.yml` workflow checks the exact commit, scan evidence and changed files. For releases, `vercel-fleet.yml` synchronizes allowlisted Production settings. The privileged job checks out only the shared implementation. The separate `broker-next.yml` workflow prepares staging in parallel and waits for successful synchronization before reading Production build settings. GitHub Actions builds the static export and stages a prebuilt deployment. Vercel's automatic Git deployments remain disabled so they cannot race synchronization.

Automatic delivery accepts only successful main-push CI from this repository,
for the same SHA as the delivery run and the current head of `main`. The CI
workflow path, immutable repository IDs, run ID and rerun attempt are checked
again against GitHub before secret access. Failed, cancelled, forked, stale or
superseded runs cannot deploy. Manual and secret-change relay dispatches remain
available, but fail immediately if the latest exact-commit CI is not already
successful. CI artifacts and caches are not imported into the trusted sync job.

Infisical remains the source of application secrets. The shared GitHub reader has Viewer access to the assigned production vaults, and the completed rollout requires its server-side OIDC policy to match the exact approved reusable workflow revision, caller repository IDs, owner ID, main branch and Production context. The trusted `apps.json` selects the source vault and destination from the immutable caller repository ID; app files and inputs cannot change that mapping. The reader itself can access all assigned vaults inside the trusted job. The Infisical reader token stays in the trusted job, which sends the allowlisted values only to their configured Production destination. The pinned deployment broker reads `VERCEL_TOKEN` through GitHub OIDC from the isolated `llame-vercel-broker` Infisical project (`prod`, root). Only trusted Vercel operations receive the credential. The build and Cloudflare asset publisher never receive it.

The pinned shared source and [trust contract](https://github.com/tsilva/.github/blob/9062b057ac84c558c5dbfeaa3ff1a469bd7967ee/.github/actions/production-delivery/README.md) are authoritative. LLAME keeps the caller and an owner-only public asset receipt workflow. Source/destination mappings, credential handling and boundary tests are maintained centrally; no app code executes in the privileged job.

The workflow does not run on pull requests or forks, export `.env` files, upload secret artifacts, delete secret variables, or change preview/development variables. All required source keys and destination targets are checked before writes. Failed CI or sync prevents deployment. A failed check after promotion can leave the new release live. Check the alias and purge status before retrying.

Automatic secret-change delivery uses a standalone Cloudflare Worker with a private GitHub App, independent of application deployments. Each vault's signed General webhook is restricted to `prod`, `/`, and `secrets.modified`. The relay receives event metadata and never fetches application secrets. It verifies raw-body HMACs and timestamps, stores pending routing metadata durably, coalesces bursts and retries dispatches during GitHub outages. A per-repository installation token starts only the fixed entry workflow on `main`. The relay endpoint is `https://production-deployment-relay.tsilva-production-delivery.workers.dev/infisical`. Webhook activation and per-app live verification are required before calling the automatic path operational.

Use **Actions → Production delivery → Run workflow → main** to recover after fixing a failed workflow. A relay acknowledgement confirms durable acceptance, and a GitHub dispatch acknowledgement confirms only that the run was accepted. Neither confirms deployment success. There is no polling schedule. Deployment credentials expire after one year and need rotation before expiry.

Native Infisical syncs are disabled after this workflow has successfully replaced them. Rotate the deployment credential in its dedicated Infisical project independently of application keys.

Production delivery classifies public settings through the pinned `configNames` list; all other allowlisted values remain write-only Secrets. Vercel’s Require Separate Values policy stays enabled: real Production secrets must differ from non-production values. Existing variables are updated by their exact Production IDs. A legacy Secret explicitly listed as public configuration is replaced only in Production because Vercel cannot convert it to Config in place; Preview and Development rows are preserved. Provider responses and credential values are never logged. A failed sync holds deployment; rerun delivery after fixing the named key at its source.

## Release verification

When updating the shared pin, inspect reusable workflows and nested actions. GitHub requires separate allowlist entries for `actions/cache`, `actions/cache/restore` and `actions/cache/save`. Match their exact reviewed revisions. A missing combined action can prevent the final browser check from starting even when staging passed.

The build hands off a complete public asset manifest. A routine build can omit unchanged files from the transfer after a verified promotion. The publisher checks omitted objects in storage. Both paths require public verification before promotion. For a challenged CDN request, follow the [hosted verification and rollback checklist](../RELEASE_CHECKLIST.md#release-and-rollback).

The cache check warms the previous homepage before promotion. Cloudflare caches the public HTML shell at `/`, `/chat` and model chat paths for 24 hours. Browsers revalidate. Chats and browser-local data stay private. The publisher refreshes the homepage, then the pinned `invalidate` job purges the entire `llame.tsilva.eu` hostname. Purge that hostname on rollback too. Keep the asset host separate. Prefer a cache hit for the promoted release at the original Cloudflare location before expiry. If routing changes completely, require two consecutive rounds of browser hits for that release before expiry. Stale responses block this fallback. Bypass and browser asset checks remain mandatory. If only browser verification failed after a successful purge, retry that job against the original promotion. The scheduled check and manual `cache_audit` input inspect production without publishing or purging.

## Staging a prebuilt deployment

Use **Actions → Production delivery → Run workflow → main** with **stage_prebuilt** selected to build and verify a Vercel deployment while production domains keep serving the live release. Leave the option clear for a production delivery.

GitHub Actions seals the source maps from the exact Production build and removes them from the prebuilt deployment. The trusted shared upload job reads the central Sentry upload token from Infisical and confirms that Sentry processed the bundle before Production promotion. The build receives only public Sentry configuration.

## Documentation-only changes

CI still runs on `main`. Before automatic delivery, GitHub compares the candidate
with the most recent confirmed promotion. Read-only audits do not count as releases. Changes confined to Markdown under
`docs/` and the root documentation files listed in the workflow skip deployment.
The check considers both names of a renamed file. Mixed changes, missing history,
divergent commits and comparisons of 300 or more files follow normal delivery.
Manual and secret-change dispatches still require successful CI and bypass this filter.

## Early Hints

Keep the public asset origin in the HTML response’s preconnect `Link` header.
Cloudflare can send it in an HTTP 103 response while the page loads. A cached
response may arrive first.

## Brand artwork

Keep the original brand PNGs in `image-assets/sources/` and their SHA-256 hashes in
`image-assets/provenance.json`. Verify those hashes before regenerating exports.
Keep only the browser exports and supporting metadata in `public/brand/`.
After deployment, check that Vercel Resources lists the generated icons and
social image and contains no PNGs under `/brand/sources/`.
