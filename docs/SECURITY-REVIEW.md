# Silent Bot Ecosystem Control Center — security and workflow review

Review date: 8 December 2026, Asia/Dhaka. Application release: 1.0.0.

## Release boundary

This release implements the Control Center's own persistent project registry, environment configuration, connection profiles, deployment planning and review, application manifests, roadmap, audit history and on-demand HTTPS availability checks.

It does not authenticate to third-party providers, execute deployment commands, perform backups or restores, run application security scans, or issue releases for the registered products. Connection metadata stays unverified. Deployment plans retain explicit blockers and the execution API returns `409 runner_unavailable`. Reviewing a plan records a planning decision; it is not a successful build, an executable production approval or a deployment.

## Authentication and ownership

The intended deployment is a private Sites application. Sites supplies the trusted signed-in visitor identity; API handlers reject a missing identity. All persisted records, lookups, mutations, idempotency keys and activity queries are scoped to that identity's stable user ID. The browser cannot choose the database owner. Project/environment connection bindings are also checked server-side.

**Self-hosting requires a different, verified authentication boundary.** Do not put this server directly on a public Hostinger/VPS endpoint and trust incoming `oai-authenticated-user-*` headers. Outside Sites, the application must verify its own sessions or tokens, strip spoofable external identity headers and establish explicit account authorization. A public reverse proxy that forwards user-supplied identity headers is not sufficient.

Per-owner data isolation is implemented. Shared workspaces, project-level team roles and delegated operator permissions are not implemented in this release. Keep the private audience until those controls are designed and verified.

## Mutation integrity

Mutations require an exact same-origin `Origin` header. Contradictory cross-site fetch metadata is rejected. JSON requests are limited to 64 KiB of actual received bytes, including streamed requests without Content-Length. Strict validation rejects unexpected fields, invalid environments, malformed identifiers, unsupported actions and excessive nesting.

Edits use an expected revision. The record mutation and its audit event run in a D1 batch, with an additional SQL revision predicate and a conditional audit insert. A stale edit produces a conflict rather than overwriting another session. The server verifies both affected-row counts.

Authenticated request IDs are bound to a canonical digest of action and data. Identical retries return the stored outcome. Reusing a request ID with a different payload produces a conflict. A failed or uncertain remote operation is not automatically replayed as a new write.

## Deployment planning

Plan snapshots include the selected project, environment, project revision, environment configuration, pinned commit, artifact digest, rollback reference and bound connection metadata. The manifest digest changes when operational inputs or the connection profile change. Stale plans cannot receive a new review; the user must create a fresh plan.

Archived plans cannot be reviewed or archived again. Completing configuration fields never generates build/test/backup evidence. A reviewed plan retains its blockers. All execution attempts are rejected while no authenticated runner is available.

Before adding a runner, implement authenticated provider access, capability checks, immutable artifact verification, expiring approvals bound to the exact manifest digest, execution idempotency, signed callbacks, explicit failure states, post-deployment checks and a separately authorized rollback workflow. Do not repurpose the current `reviewed` label as an unconditional deploy permission.

## Credentials and metadata

Connection forms accept structured secret references rather than raw credential fields. Common token patterns, private keys, credential-bearing URLs, suspicious assignment strings and prohibited object keys are rejected. API error responses avoid SQL, stack traces and submitted values.

The stored configuration and audit results contain metadata; they are **not** an encrypted credential vault. Secret-pattern detection is a preventive check, not a universal data-loss-prevention guarantee: an unfamiliar secret pasted into free text may be indistinguishable from ordinary text. Operators must keep credentials out of names, notes, manifests, commands and URLs. A future credential adapter needs server-side secret storage, scoped access and rotation procedures.

Application management manifests are stored declarations. They do not execute arbitrary SQL, scripts or remote operations.

## Availability checks

The server accepts HTTPS checks only for the registered `silentbot.online`, `silentbotai.com` and `bangalienterprise.com` domain roots and their subdomains, without credential-bearing URLs, query strings, fragments, alternate ports or cross-origin health paths. Redirects are not followed. Requests have an eight-second timeout, response bodies are discarded and successive checks for a saved project are throttled.

A 2xx response means the selected endpoint was reachable at that moment. It does not establish application correctness, certificate lifetime, database health, malware protection, historical uptime or release readiness. A redirect or authorization response is recorded as observed rather than treated as a successful deployment.

The URL allowlist assumes these registered domains remain under the owner's control. The release does not implement a general DNS-resolution/rebinding defense for arbitrary user-supplied hostnames. Keep this narrow allowlist; expanding it or adding arbitrary webhooks requires a dedicated outbound-request policy and network-level protections.

## Automated verification

Run:

```sh
node --experimental-strip-types --test tests/control-contract.test.mjs
```

The suite requires Node 24 and uses its built-in in-memory SQLite support. It executes the actual server and validation modules against the actual generated schema migration. Only platform identity/environment imports and the external fetch response in the redirect test are stubbed. No real provider or existing product is contacted by these tests.

The implemented contracts cover:

- All 18 independent registry entries and corrected names, without shared environment-config objects.
- Strict request parsing, byte limits, same-origin checks, secret-pattern/field rejection and hostile structural input.
- Rejection of client-fabricated connection verification, deployment success, approvers and execution evidence.
- URL and health-path restrictions, including a redirect toward a metadata-service address that is never followed.
- Missing authenticated identity and per-owner project, connection, plan and audit isolation.
- Concurrent stale revisions with exactly one winning edit and its audit event.
- Concurrent identical-request retries and conflicting idempotency-key reuse.
- Project/environment capability binding and preservation of unverified provider status.
- Reviewed plans retaining execution blockers; no-runner execution rejection.
- Project and connection changes invalidating prior plan snapshots.
- Archived-plan transition rejection and immutable manifest project binding.

The completed run after the dependency updates to Zod 4.6.7 and Next 16.5.1 reported **23 passing tests, 0 failed and 0 skipped** under Node 24.22.3 (314 ms total reported duration). Rerun the suite after dependency or backend changes; the terminal test output from that run is the current evidence. The test suite does not independently verify the hosted identity gateway, real D1 service behavior, browser accessibility, external provider permissions or deployed uptime. Deployment and browser evidence belong in the release handoff.

## Operational limits

Audit records are append-only through the application API, but are not a cryptographically tamper-evident compliance ledger. Database administrators remain within the trust boundary. The displayed retention and notification preferences do not by themselves provision scheduled purge jobs or a delivery provider. Monitoring history contains the saved observed checks, not synthetic uptime percentages.

This review is a focused implementation review, not a penetration test, compliance certification or assurance that every production failure mode has been eliminated.
