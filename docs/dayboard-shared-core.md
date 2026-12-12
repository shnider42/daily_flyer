# Dayboard, Mayhem Managed, and future consumers

## Ownership

`shared/dayboard-core/` is the canonical implementation of shared project-board behavior. Dayboard and Mayhem Managed consume that code in their builds; they do not own separate copies to edit. Dayboard's existing `public/*.mjs` entry points remain compatibility re-exports so existing tests and app imports continue to work.

The shared core owns task validation, areas and projects, task transitions and recurrence, date urgency, import parsing, display rules, and shared task-card/board presentation. Each host owns its navigation, identity, authorization, storage transport, and product-specific context.

| Responsibility | Shared core | Dayboard host | Mayhem Managed host |
| --- | --- | --- | --- |
| Canonical task and workspace validation | Yes | Consumes | Consumes through adapter |
| Task transitions and recurrence | Yes | Consumes | Consumes through adapter |
| Board and card presentation | Yes | Supplies context/actions | Supplies client context/actions |
| Project-board filters and host interactions | Reusable rules | Personal/team experience | Client delivery experience |
| Browser/private/shared board persistence | No | Owns | No access by sharing code |
| Client records, personas, audit evidence | No | No access by sharing code | Owns |
| Marketing, campaigns, sources, reporting | No | Independent | Owns |

Mayhem Managed's adapter retains its business envelope and the full normalized Dayboard task. Its cloud workspace remains in the existing Mayhem Managed document and ownership model. Reusing a module grants no permission to open another application's boards. The integration does not automatically join client and personal workspaces.

## What is implemented versus operational

The repository includes a shared module package, both consumer integrations, a compatibility workflow, and a local release-preparation tool. These are separate from deployment configuration.

At the initial implementation audit on December 12, 2026:

- The live Dayboard service used `feat/dayboard-personal` (released Dayboard 1.6.1).
- The live Mayhem Managed service used `feat/mayhem-managed`.
- Both services deployed when their configured branch changed.
- The private-account-sync work on `feat/dayboard-personal-sync` was initially a separate preview; this integration did not promote it.
- `feat/dayboard-shared-core` is the initial combined integration branch.

### Reconciliation with the later Dayboard release

The other Dayboard workstream subsequently released version 1.7.0 to
`feat/dayboard-personal`. This integration was reconciled locally against the
confirmed production commit `964542de57771e3bbfeb90812688b82b0bfdda18` on December
12, 2026. Its private-account synchronization, sign-in verification and recovery,
workspace-scoped imports, account/shared-board permissions, privacy text,
database migration sources, and tests are retained from that release.

Only the existing shared-core wrappers, board presentation calls, and build-copy
steps are reapplied to the newer Dayboard host. The original account and team
implementation is not replaced by Mayhem Managed's adapter. The merge records
the production commit as an ancestor, so a later release can be compared against
that exact baseline instead of treating those changes as unrelated additions.

The compatibility build explicitly disables both private-account and shared-team
transport and removes inherited Dayboard/Mayhem backend configuration from its
child build environment. Production build configuration remains unchanged.
No push, deployment, or hosted database operation is part of this reconciliation.

Do not describe GitHub checks, cross-branch updates, or a new production version as active until the relevant workflow is committed to the triggering branch and its run or deployment is observed. The already scheduled weekly integration review is a separate operational audit; this change does not create another scheduled task.

## Build and compatibility contract

Each application calls `copyDayboardCore(destination)` from `shared/dayboard-core/build.mjs`. The helper copies canonical browser modules and writes `manifest.json` containing the package version, API version, supported workspace schemas, capabilities, file list, and a deterministic hash of canonical content.

The current deployment destinations are:

- Dayboard: `apps/dayboard/dist/`.
- Mayhem Managed: `apps/mayhem-managed/dist/dayboard/`.

Run the complete compatibility gate from the repository root:

```sh
node scripts/dayboard-verify.mjs --build
```

This runs the shared-contract and release-preparation tests, both application builds and their existing test suites, and compares both deployed manifests **and actual module bytes** with the canonical source. The comparison strips only Mayhem Managed's generated cache suffix. A matching version label alone does not pass.

The compatibility builds use no production credentials and disable Dayboard's live private-account and team transports. They exercise the local app tests and database fixtures, not a live account or production database. Production auth configuration and real browser behavior still need their appropriate release checks.

To compare builds that already exist:

```sh
node scripts/dayboard-verify.mjs
```

That command only checks built artifact parity. It does not rerun tests. `--output /absolute/path/report.json` optionally writes a machine-readable result; the report records whether this run rebuilt and tested the consumers.

`.github/workflows/dayboard-core-checks.yml` runs the complete gate when core code, either consumer, or the pipeline changes on a push or pull request. It has read-only repository permissions and produces a compatibility report. It does not publish code or change Render settings. A workflow file must exist on the branch receiving the relevant event for that event to use it. GitHub's [workflow event reference](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows) describes the event-specific rules.

## How improvements should travel

The integration branch should contain both consumers and the canonical core. Develop generic board improvements there, or bring them there through a normal PR from a Dayboard feature branch. Use that PR to change any affected adapters and validate both consumers together. Features developed outside the shared boundary remain explicit integration work; a weekly audit catches these rather than pretending every Dayboard screen is automatically part of Mayhem Managed.

For immediate shared releases, the simplest long-term deployment setup is for both Render services to build their own application from the same reviewed integration branch. They retain separate build commands, domains, environment variables, data permissions, and deployment histories. Repointing existing services is a separate release operation and is not performed by these scripts.

If the separate release branches are retained, each must first receive the initial integration PR, including the consumer adapter, wrappers/build changes, canonical core, and validation tooling. Thereafter, use reviewed core promotions. Do not blindly replace either application's full source tree from another branch.

### Prepare a later core-only promotion

Fetch the relevant refs, then run:

```sh
node scripts/dayboard-prepare-release.mjs \
  --source origin/feat/dayboard-shared-core \
  --target origin/feat/mayhem-managed \
  --baseline ACCEPTED_UPSTREAM_COMMIT \
  --branch review/dayboard-core-update \
  --directory /tmp/mayhem-dayboard-core-update
```

The first promotion requires the exact previously accepted upstream commit. After a promotion is committed, `scripts/dayboard-core-upstream.json` records that baseline, so later promotions omit `--baseline`.

The tool resolves immutable commits and requires the target's shared-core tree to match its last accepted baseline. It applies only the changed shared-core paths and new tracking metadata in a **new isolated worktree**. It will not overwrite an existing directory, an edited source checkout, or consumer-specific files. If the target core has diverged, it stops so those changes can be reconciled upstream. A three-way patch failure also stops without committing or pushing.

Review the staged diff and run the full compatibility gate **inside the prepared worktree**. If either adapter needs changes, make them in this review branch and reconcile generic changes into the canonical source. Then commit, push a review branch, and open an ordinary PR against the intended release branch. The preparation tool never performs those remote actions or deploys.

This is an explicit reviewable promotion workflow, not an unattended cross-branch updater. The distinction matters: a core version change can require a schema migration or a host-specific integration decision even if the patch applies cleanly.

## Versioning and release policy

- Keep the same task semantics and supported stored data for compatible fixes. A core patch must pass both consumer suites.
- Add new generic capabilities in the core with host-controlled presentation. Hosts can expose a feature deliberately without forking its implementation.
- Keep experiments behind an explicit capability or feature setting until the consuming host supports them.
- Raise the API compatibility version for breaking host contracts; document adapter changes and migration behavior before promotion.
- Never make a data migration implicit in a board renderer or a build script.
- Keep previous application artifacts available for rollback. Reverting frontend code does not automatically reverse a data migration.
- Record a meaningful new package version with a release; the content hash catches unversioned code differences as well.

## HoltsniderTech

HoltsniderTech is a planned consumer of the same capability. This change does not alter its site, navigation, marketing copy, account system, or customer-visible functionality.

When its project/client functionality is scoped, it should consume the canonical core and implement its own host adapter and permissions. It should then join the compatibility workflow as another consumer. If HoltsniderTech only needs a service overview or a project-status summary, use a limited read-only projection instead of exposing an entire personal or client board. The product decision belongs in that site's follow-up work; the reusable contract is ready for it.

## Audit checklist

The weekly integration review should compare the canonical core, deployed manifests, and both host branches; identify useful Dayboard features still implemented outside the shared layer; and report failing checks or pending migrations. Check improvements in both directions. A useful Mayhem Managed task capability should move into the same core rather than creating a second implementation.

If later automation opens PRs using GitHub Actions, account for [GitHub token permissions](https://docs.github.com/en/actions/tutorials/authenticate-with-github_token) and [workflow triggering rules](https://docs.github.com/en/actions/how-tos/writing-workflows/choosing-when-your-workflow-runs/triggering-a-workflow). Do not assume a bot-created push or PR automatically starts another workflow. Run the consumer gate in the promotion workflow itself or configure an explicitly authorized trigger, and never infer that tests ran from the existence of a PR.
