# Ecosystem production roadmap

**Live:** https://ecosystem.silentbot.online/
**Source:** private GitHub repository, with the live release tree mirrored to `main`.
**Deployment owner:** the existing Sites/Cloudflare project, not GitHub Actions. The mirror does not contain live records, backups, or provider secrets.

| Stage | Release gate |
| --- | --- |
| 1. Source and CI | Use one commit, a locked dependency install, TypeScript checks, authorization tests, dependency audit, and the Worker build. Retain the CI run for that commit. |
| 2. Staging | Use a separate D1 database and synthetic users. Verify own-project access, empty new workspace, save/reload, rejection of cross-user access, and server health. Confirm mobile and desktop layout. |
| 3. Recovery | Record the currently published version. Back up D1 before schema work and prove a restore to staging. Prefer additive migrations; a version rollback does not undo data changes. |
| 4. Deploy | Promote the tested artifact with Sites, preserving the current domain, access settings, and D1. Do not deploy directly from the GitHub mirror or connect production credentials to its CI. |
| 5. Verify | Check TLS and the live landing page; confirm protected APIs reject guests; using an authorized session, verify database health and read-back. Roll back to the preceding verified version if any release check fails. |
| 6. Integrations | Connect one low-risk staging project with scoped access and proof of deployment and rollback. Expand only then; an integration card is not evidence that a provider is connected. |

GitHub validation and the website's hosting release are tracked separately. Do not redeploy the same live application just to publish a documentation update.
For operational details, see [Deployment and recovery](DEPLOYMENT.md) and [Delivery roadmap](ROADMAP.md).
