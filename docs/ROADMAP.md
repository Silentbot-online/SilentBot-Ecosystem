# Delivery roadmap

Planning baseline: Technical Specification 1.3.0. Release: 1.0.0.

The current source implements a private management foundation. Provider execution is a
separate integration milestone, not an already completed feature.

| Milestone | Deliverable | Acceptance criterion |
| --- | --- | --- |
| Control-center foundation | Registry, isolated settings, D1 persistence, audit, plans, manifests, tasks and exports | Build and behavioral checks pass; authenticated saved changes survive reload |
| Verified provider connections | Account authentication, discovery, actual capability enumeration and scope binding | Provider API identifies the account and confirms permissions for the selected resource |
| Repository and CI integration | Source revisions, workflow definitions and signed callbacks | Evidence comes from a real run bound to the exact plan hash and project/environment |
| Staging deployment | One project and one supported target | Actual build/test/backup/deploy/health evidence; verified rollback |
| Production promotion | Immutable artifact promotion and approval | Current approval matches target, artifact, configuration revision and policy |
| Backup and reliability | Provider-supported backups, restore drills, scheduled checks and alerts | Restored copy verified; actual alert receipt observed; no synthetic uptime claims |
| Team and tenant access | Membership, project roles, invite/revocation and policy evaluation | Cross-tenant isolation, permission denials and revocation tested end to end |
| Dynamic Admin Studio runtime | Manifest-driven resources, forms and operations backed by adapters | Only discovered, authorized operations execute; unsupported capabilities stay unavailable |

## Provider lifecycle

Register profile → authenticate with the provider → validate account → discover resources →
enumerate granted capabilities → bind project/environment → preview exact change → approve
where policy requires → operate → verify → audit.

This release implements the profile, binding, planning and recording portions. It does not
perform account authentication or discovery through an invented universal provider API.

## Runner contract for the next milestone

Each job should contain a unique request ID, plan ID, canonical manifest digest, tenant/project/
environment scope, exact source SHA, artifact digest, approved target, secret reference IDs and
expiration. The worker authenticates to the control plane using a scoped service identity.

The runner must reject stale signatures, replayed callbacks, missing approval and cross-project
targets. It must publish ordered stage results with authentic timestamps and evidence links.
Duplicate dispatches return the existing run; an ambiguous result is reconciled before retry.

The callback API must not accept a browser-supplied `succeeded` flag as evidence. Verification
and rollback remain separate recorded stages.

## Priority order

Start with one low-impact staging application whose repository, build and backup are known.
Prove the adapter and recovery path there, then expand to the remaining applications. Desktop
Windows releases and mobile signing require their own runner environments and signing controls.
