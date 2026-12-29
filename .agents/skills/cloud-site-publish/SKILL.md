---
name: cloud-site-publish
description: Publish a saved SilentBot Ecosystem Site version from Codex Cloud and verify its deployment-specific GitHub Actions parity report.
---

Run on a managed Codex Cloud environment with authenticated Sites and GitHub
connections. Use the exact saved version requested by the operator. Start with
`sites_get_site_version`. Obtain the expected build UUID from
`lib/site-build.json` at its hosted source commit, using the Sites source helper
in a cloud checkout, or use a previously verified source/build pair supplied by
the operator. Never derive the expected marker from the current production URL.

Use the trusted GitHub main copy of `scripts/cloud-site-publish.cjs`. Call its
exported function with `versionId`, `source`, `build`, and an async
`call(name, args)` adapter that invokes the named Sites or GitHub connector tool,
throws on tool errors, and returns its structured result. In a code-mode runner
load the reviewed file into a CommonJS module object. The function uses no
local checkout or desktop credentials. The two GitHub file operations target
only the `site-publish-receipts` branch. A single publish is the default.
Use `count:2` only for an explicitly requested two-publish run.

On interruption recover an existing deployment by passing its captured
`resumeId`, using the same source and build. When a publish outcome is ambiguous,
reconcile before repeating a publish. Confirm one terminal GitHub **Hosted
deployment parity** run with a matching native ID for every returned ID. Return
the individual IDs, conclusions, and run URLs. The daily check is independent.
