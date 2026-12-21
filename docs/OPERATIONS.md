# Operations and page guide

## Access and records

The application is published for its owner. Hosting establishes ChatGPT identity; the API
uses the authenticated user ID as the record boundary. The initial 18 registry entries are
derived from the conversation, not discovered through hosting accounts. Their existence
in this registry does not prove a website is currently operational.

Each project has three independent configuration objects: development, staging and
production. Editing Silent Browser staging must not change Silent Browser production or
Silent MailBox staging. Global settings remain a separate record.

## Pages

| Route | Purpose | Saved or observable result |
| --- | --- | --- |
| `/` | Ecosystem overview | Derived counts, readiness and recent activity |
| `/projects` | Full registry | Search, filters, favorite state and project creation/editing |
| `/projects/{id}` | Individual project | Source, environment, build, deployment, database and policy settings |
| `/connections` | Master Connection Hub | Provider metadata and per-environment binding profiles |
| `/deployments` | Release planning | Immutable snapshots, blocker lists, review notes and cancellation |
| `/infrastructure` | Hosting inventory | Project deployment targets and provider configuration |
| `/databases` | Database inventory | Engine, hostname, database name and secret references |
| `/security` | Access and release controls | Actual configured controls and unresolved setup requirements |
| `/monitoring` | Availability | User-triggered HTTP checks, observed status and check timestamps |
| `/studio` | Application manifests | Validated declarative JSON saved per project and export |
| `/roadmap` | Implementation work | Tasks, priorities and status updates |
| `/settings` | Organization preferences | Timezone, deployment defaults, policy preferences and notification contact |
| `/activity` | Audit history | Server-generated activity records and export |

Settings for notifications and retention are configuration in this release. Entering an
email does not send mail or create an alert schedule. Recording retention days does not
delete anything or start a backup job. The interface must not represent these as active services.

## First-project workflow

### 1. Verify the project

Choose the intended application. Verify its main URL and aliases. Fill in missing technical
details from its source repository and hosting account. Preserve existing product boundaries.

### 2. Configure one environment

Select staging. Record the repository, branch, runtime, dependency command, build command,
output directory, target and document root. Build commands are configuration strings; they
are not executed by this API. Record only database metadata and references to secrets.

### 3. Register a provider profile

Choose a provider and name the intended account. Bind the profile to one project/environment.
Record a secret reference such as `vault://silent-browser/staging/deploy-key`; the actual
secret belongs in the provider or an external secret manager. A profile stays unverified
until a supported authenticated adapter confirms access and granted capabilities.

### 4. Prepare the release

Create a plan for the exact project and environment. Pin the Git commit. Add the artifact
digest when available and an explicit rollback reference. The server captures the relevant
configuration and calculates a manifest hash. Missing inputs and the missing runner are
shown as blockers.

### 5. Record review

A review note records that an operator inspected the plan. It is not deployment approval
or evidence that tests passed. Changing project configuration makes previous plans stale.
The next runner integration must bind approvals and evidence to the exact manifest digest.

### 6. Inspect availability

Run an on-demand check from Monitoring. A 2xx HTTP result means that the checked URL
responded, not that login, payments, database operations or every application feature works.
Redirects and HTTP errors remain distinguishable. No scheduler or background alert loop is
created by this release.

## Daily operating routine

Review open setup tasks and stale plans, inspect recent checks, and record new project
configuration only after verifying its source. Use the activity trail to identify who changed
which record. Export project configuration before a major control-center change.

## Supported input rules

- Enter absolute HTTPS project URLs without user names, passwords or token query strings.
- Save secrets as references, never API keys or passwords.
- Use immutable commits for release plans; branch names alone do not identify a release.
- Resolve conflicting edits by reloading the latest record before saving again.
- Use the supported declarative manifest format; uploaded manifest strings are never executed.

## Inventory naming

The preserved registry contains Silent Bot, SilentBot AI, Silent Browser, Silent ChatBox,
Silent MultiProfile, Silent CLI, Silent VPN, Silent Antivirus, Silent MailBox,
Silent Workspace, Silent CRM, SMS Agent, Cracking, Bangali Enterprise, Bangali Business,
Bangali Bazzer, JILIASIA 09 and Zero2hero. Some names and domains originate in earlier
conversation context and should be verified during onboarding. Cracking's purpose remains
unspecified, and three website entries have no supplied domain.
