# Silent Bot Ecosystem Control Center

Repository package snapshot: 1.0.0 • Planning baseline: 1.3.0 • Dark professional interface

[Live Ecosystem Control Center](https://ecosystem.silentbot.online/) · [GitHub validation](https://github.com/Silentbot-online/SilentBot-Ecosystem/actions)

The published private workspace and this GitHub source mirror are independently versioned.
The live interface identifies itself as v1.0.4; neither that label nor this package version
proves that the GitHub commit is the source currently deployed. GitHub validation does
not publish to the live site or establish production sign-in or database readiness.

A private, database-backed operations workspace for the **Silent Bot ecosystem**.
The corporate site **Silent Bot** and the **SilentBot AI** product remain separate records.
**Silent Workspace** uses the confirmed two-word name. The registry includes 18 projects.

## Scope of this release

- Responsive control-center interface with real routes and reusable form/dialog components.
- Independent project records and development, staging and production configurations.
- Durable D1 storage, identity-scoped API access, optimistic revision checks and audit records.
- Connection Hub for provider metadata, environment bindings and secret references.
- Deployment planning with immutable configuration snapshots, readiness blockers, review and cancellation.
- On-demand HTTPS availability checks for the supplied ecosystem domains.
- Application Management Manifest editor, roadmap tasks, settings and JSON exports.
- ChatGPT sign-in and owner-private hosting.

Provider authentication and deployment execution are not enabled in this release.
A saved connection profile is configuration, not proof of provider access. Saving a plan
does not run a build, back up a database, publish an existing application or create a release.
No existing product files or databases are modified by this control center.

## Development

Use Node.js 24 for development and tests, and the committed package lockfile.

```sh
npm ci
npm run typecheck
npm test
npm run build
```

The project uses the supplied Vinext runtime, React, TypeScript, Cloudflare Workers and D1.
The tracked `.openai/hosting.json` declares the Site identity and DB binding. Its D1 schema
and generated migrations are tracked under `db/` and `drizzle/`.

In the ChatGPT managed environment, use the Sites lifecycle helpers and `sites-preview`
for publishing and browser QA. Outside that environment, use the starter execution profile
instructions in `docs/DEPLOYMENT.md`. Do not upload a Worker build to a PHP document root.

## Using this repository as a template

A generated repository is an independent checkout, not an independent deployment. Do not
reuse the original managed Site identity, D1 bindings or production environment. Provision
new hosting and storage for your own instance, keep it private, and configure verified
server-side identity before enabling access. See [deployment and recovery](docs/DEPLOYMENT.md).

## Where to start

1. Open **Projects** and verify each name, URL and description.
2. Save the source, build and target settings for one project's staging environment.
3. Create a connection profile in **Connection Hub**, using credential references only.
4. Create a deployment plan pinned to an exact commit, with a rollback reference.
5. Resolve the displayed blockers before integrating a real deployment runner.

The detailed route map, operating workflow, security boundaries, release procedure and
next implementation milestones are in the `docs/` directory.

## Verification

See [the release report](docs/RELEASE-REPORT.md) for historical verification of the original
release and [GitHub Actions](https://github.com/Silentbot-online/SilentBot-Ecosystem/actions)
for validation of individual repository commits. Neither establishes the deployed source identity.
Future checks must be recorded as passed, failed, blocked or not run. Do not infer
production integration success from a local test or a successful frontend build.

## Important deployment boundary

This source is designed for Sites/Cloudflare Workers hosting. The existing ecosystem may
include Hostinger PHP websites, desktop software, Android apps or container deployments;
they remain independently deployed. A worker cannot install a Windows service or execute
a remote server shell command simply because a button exists in the interface.

## Ownership

Created for the Silent Bot ecosystem. Provider names identify possible integrations and
do not imply that their APIs or accounts have been connected.
