# GTK Admin / Sổ thu chi

A separate Cloudflare Worker and D1 database. The root Astro blog and its Obsidian pipeline are not part of this deployment. No transaction data, backups, account values or credentials belong in Git. The dashboard records whole VND amounts monthly AI budgets, and monthly subscriptions. Subscription totals are calculated from each first charge date and counted toward monthly total expenses on the Thu chi tháng view (managed separately on the Sub AI view). It supports up to 5,000 transactions.

## Local verification

From this directory, use Node 22.13+ (Node 24 recommended): `npm ci && npm test && npm run build`. Tests use isolated SQLite and signed fixture tokens. For desktop/mobile browser checks: `npx playwright install chromium --only-shell` then `npm run test:browser`; the test starts an isolated local D1 binding and does not contact Cloudflare Access. Without Access configuration the Worker refuses requests, including assets. Never add a login bypass to publish a demo.

## Owner rollout

1. In the Cloudflare account for `gtk.ai.vn`, enable Zero Trust if needed. Create a **self-hosted Access application** protecting the entire `admin.gtk.ai.vn` hostname. Use one Allow rule listing only the owner's exact emails (not an email domain or workspace). Do not create a Bypass rule. Configure the desired identity provider and session duration. Note the team issuer `https://<team>.cloudflareaccess.com` and the application AUD.
2. Create a dedicated D1 database `gtk-private-ledger`. Make an ignored copy of `wrangler.jsonc` named `wrangler.local.jsonc`; set its database ID. Leave `workers_dev` and `preview_urls` disabled. Never reuse the blog Worker or a database other apps use. Add the custom domain route to this local config only after the Access policy is ready.
3. Apply migrations only to that new database using `npx wrangler d1 migrations apply gtk-private-ledger --remote --config wrangler.local.jsonc`. Configure `ACCESS_ISSUER`, `ACCESS_AUD` and `OWNER_EMAIL` (one email, or several separated by commas) on this Worker (Cloudflare secrets or dashboard settings). Deploy using the local config; if the settings or JWT validation are missing, both pages and API fail closed. Verify that the variables are retained when deploying.
4. Before using real data, verify unauthenticated access to both the UI and API is denied, a different email cannot pass, alternate Worker URLs are disabled, the owner signs in and out, and a synthetic entry is visible on a second browser after owner login. Confirm server backups/retention and keep periodic JSON exports privately. Do not store backup JSON in the blog vault or repository.
5. To move existing browser-local Sổ chi AI entries, first export JSON from that app, then select **Nhập JSON** after signing into GTK Admin. Check counts, totals and AI budgets before retiring the old app. Import is additive and atomic: stable ID/month collisions are skipped, and the original export and app remain untouched. General backups import the same way; they do not erase records, edits or deletions in an existing ledger.

## Updating a live ledger

Export a private JSON backup first. From an up-to-date `main`, run in this order, because new code may need the new tables:

```sh
npm ci
npx wrangler d1 migrations apply gtk-private-ledger --remote --config wrangler.local.jsonc
npx wrangler deploy --config wrangler.local.jsonc --keep-vars
```

`--keep-vars` retains variables set in the Cloudflare dashboard.

The checked-in config is intentionally not bound to a live database or domain. Login, DNS, provider settings and credentials are not provisioned by this repo.
