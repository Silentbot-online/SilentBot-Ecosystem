# Deployment and recovery

## Delivered target

This release targets an owner-private ChatGPT Site backed by a Cloudflare Worker and D1.
The source repository and hosting manifest belong to this Control Center only. They are
not a deployment mechanism for the 18 underlying applications.

The canonical workspace URL is https://ecosystem.silentbot.online/. The historical release
report and the GitHub validation history refer to their respective source snapshots.
Record the exact deployed source SHA, hosting version, and authenticated verification
before treating a repository commit as production. Do not assume the GitHub mirror matches
the published Site.

## Rebuild

### Hosted publication and parity

Run the [cloud publication skill](../.agents/skills/cloud-site-publish/SKILL.md)
in a managed Codex Cloud environment with the Sites and GitHub connections.
The cloud publisher records each native deployment ID on the
`site-publish-receipts` branch immediately after submission. Once Sites confirms
success for that ID, the receipt workflow dispatches its individual parity run.
Two publishes of the same saved version produce separate receipt files and
reports. The cloud task can start the next publish while GitHub tests the first.
The receipt branch contains the forwarding workflow and should be retained.

After an out-of-band publish or an interrupted runner, retrieve the native
saved-version and deployment records. Pipe their JSON as `{version,deployment}`
to `node scripts/report-site-deployment.mjs <hosted-checkout>`. The reporter
looks up the build marker in the exact saved source commit and reuses a run
with the same deployment ID. Sync the hosted checkout first if the commit is
missing. A new deployment of an existing version has a new deployment ID.

GitHub records the result in **Hosted deployment parity**. The check compares
the build ID on Chrome's document and every public MCP response to the expected
build. A superseding release or an unstamped legacy build cannot receive a
verified pass for the requested version. The daily production parity workflow
continues independently.

Use the committed lockfile. Dependencies, source and migration inputs must remain unchanged
between the verified build, source commit and published archive.
Use Node.js 24 for the included contract tests (which use its SQLite and module-hook APIs).

```sh
npm ci
npm run typecheck
npm test
npm run db:generate
npm run build
```

Run migration generation only when schema changes. Review generated SQL before release.
Do not edit migrations already applied to production. The initial schema contains record and
audit tables; the initial project dataset is application seed data, not schema migration SQL.

The supported Sites workflow synchronizes the exact source commit, packages the build,
saves a version, applies hosted migrations and publishes the Worker. A successful deployment
response confirms publication; API/browser checks separately establish application behavior.

`.github/workflows/control-center-ci.yml` runs validation on the GitHub mirror, with pinned
actions and read-only permissions. Inspect the [Actions history](https://github.com/Silentbot-online/SilentBot-Ecosystem/actions)
for the exact commit. Publication is deliberately separate from CI; a green run is not
proof of a hosted identity, database recovery or live workflow.

## Local database

After a build creates `dist/server/wrangler.json`, apply each not-yet-applied migration:

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_<generated-name>.sql
```

Use the actual generated migration filename. The local database is separate from production.
In managed ChatGPT, use the provided preview daemon. In a standalone portable checkout,
configure the portable profile before starting `npm run dev`.

## Access and secrets

Keep the Site private for administrative use. Do not switch it public to bypass authentication.
The request identity headers are trusted only behind the Sites authentication boundary.
For an independently hosted port, implement verified server-side sessions or JWT verification
and strip untrusted inbound identity headers. Do not expose this API directly on a public
Hostinger server and trust arbitrary `oai-authenticated-user-*` request headers.
Runtime secrets belong in supported server-side environment variables, not source, browser
storage, the hosting manifest or a downloadable archive. This release accepts secret
references in provider profiles and does not store provider secret values.

No Hostinger FTP credential, account password, SSH key, existing website database credential,
or API token is required to deploy this control-center release.

## Domain and template reuse

The canonical workspace domain is `ecosystem.silentbot.online`. Do not change its DNS or
redirect it merely to match a repository template. Before attaching a different subdomain,
inspect its existing records and hosting. Preserve unrelated websites, MX/SPF/DKIM/DMARC
records and verification records. Attach the chosen domain through the hosting provider,
apply only its returned DNS records and verify TLS and routing.

When generating a new repository from this template, use a newly provisioned Site and D1
database; the tracked hosting manifest identifies the original workspace. Do not publish
a copied template against that identity or database, and do not copy production secrets.
For non-managed hosting, implement and verify the independent authentication boundary
described above before exposing any private workspace API.

## Source rollback

Retain the last verified Site version and its full source SHA. Redeploy that known version
through the hosting provider. Check the authenticated homepage and API after rollback.
Version rollback does not undo database writes or reverse schema migrations.

## Database recovery

Before a schema change, take a provider-supported D1 backup/export and record its identifier,
time and restore procedure. Verify a restore in a separate environment. Do not substitute a
UI configuration export for a complete database backup: the export may omit historical rows.

Apply additive migrations by default. If a deployment fails after a schema change, determine
which migrations actually applied before publishing another build. Never recreate or delete
the production database as a routine repair.

## Existing project deployments

Use an external runner with access scoped to a selected project/environment. A full pipeline
must: pin source, install locked dependencies, build, test, scan, checksum/sign artifacts,
verify backup, deploy staging, check functionality, approve the exact artifact, deploy the
production target, verify health and preserve a rollback anchor.

Hostinger shared hosting, a VPS/container service and Windows application packaging have
different execution requirements. Discover the actual platform before choosing a deployment
adapter. Never run `--force` as a default repair or mark an unexecuted stage successful.

## Sources for the deployment design

- GitHub environment controls: https://docs.github.com/en/actions/concepts/workflows-and-actions/deployment-environments
- GitHub deployment reviews: https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/review-deployments
- D1 storage: https://developers.cloudflare.com/workers/platform/storage-options/
- D1 prepared statements: https://developers.cloudflare.com/d1/worker-api/prepared-statements/
