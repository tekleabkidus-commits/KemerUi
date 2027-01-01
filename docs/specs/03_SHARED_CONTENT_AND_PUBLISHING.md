# Shared content, footers, and publishing

Version 1.0. This document defines editorial and publication behavior for pages, reusable modules, themes, destinations, and standard footers. It specifies intended behavior and acceptance cases; implementation status is NOT RUN until evidence is recorded.

## Shared-content semantics

An independent module instance belongs to its page draft. Editing it affects that draft only. A shared module has its own draft and published revision history. Consumers choose follow or pinned: follow participates in later dependency publications, while pinned remains on a specific immutable revision until a user explicitly rejoins shared updates.

A page template is a source for creating a new draft. It is not a background subscription. Applying a template must show any shared references it contains and let the authorized user retain or detach them. The interface must always identify the scope of an edit before a shared publication is requested.

Shared content must be acyclic. Direct or indirect self-reference is invalid. Reference validation is server-side and includes inherited footers, nested shared modules, and locale-specific content. A disabled module may remain in a draft, but disabled content does not excuse an invalid reference graph in a proposed publication.

## Standard-footer contract

Every full page contains exactly one footer selection object:

| Field or value | Meaning | Publication behavior |
|---|---|---|
| mode: brand_default | Resolve the brand's default footer | Follow its published changes unless the page is explicitly pinned |
| mode: selected | Use the specified footer_id | Follow that footer's publication unless explicitly pinned |
| mode: none | Do not insert a CMS footer | Footer changes do not create a footer on this page |
| footer_id | Required only for selected | Must identify an authorized, usable footer within the brand |

Module-only embeds have no automatic footer. The editor must reject a layout containing a standard-footer embed/reference when it also requests automatic page-footer insertion. A page may contain an ordinary support section, but it must not accidentally render the same shared footer twice. If brand_default has no usable published default, validation requires the administrator to configure one or choose selected or none; an unfinished draft may still be saved.

The footer editor supports brand identity, contact actions, navigation, social links, payment logos, legal notices, copyright, colors, and responsive layout through structured fields. It uses draft, preview, validate, publish, and revision history like other shared components. Setting a footer as the brand default changes the default binding; it is a distinct operation from editing that footer's content.

When the default footer changes from F1 to F2, pages using brand_default are affected. A page explicitly selecting F1 continues to select F1. Publishing a new content revision of F1 still affects followers explicitly selecting F1. Pages set to none are unaffected by either operation. Pinned pages show their historical dependency state and do not silently rejoin.

| ID | Footer requirement | Acceptance evidence |
|---|---|---|
| FOOT-001 | Standard footers MUST have a dedicated editor and publication history. | Editing a footer draft does not change any live page |
| FOOT-002 | A full page MUST support brand_default, selected, and none. | Each mode resolves the correct footer or absence |
| FOOT-003 | A page using a footer MUST receive exactly one CMS footer; none MUST receive zero. | Automatic insertion plus a duplicate footer reference is rejected |
| FOOT-004 | Footer publication MUST list all affected live followers before commit. | The impact list includes correct pages and excludes none/pinned consumers |
| FOOT-005 | Shared updates MUST use the current published page content, not an unrelated unpublished page draft. | A footer update leaves unfinished page text out of the public release |
| FOOT-006 | Default reassignment and footer-content publication MUST have distinct impact calculations. | Explicit selection of the old default is preserved during reassignment |
| FOOT-007 | A referenced footer MUST remain available to historical releases. | Rollback renders the prior footer and its prior assets |
| FOOT-008 | Native host footers MUST remain outside the CMS's automatic deletion/hiding behavior. | Disabling the CMS footer does not alter host markup |
| FOOT-009 | Footer changes MUST publish atomically with their affected page artifacts at the brand release boundary. | A failed consumer build leaves the previous live release selected |
| FOOT-010 | The interface MUST expose follow/pin state and explicit rejoin behavior. | A pinned page stays unchanged until a user previews and publishes rejoining |

## Editorial state and publication state

An object can have a live revision while a newer draft is being edited. A single ambiguous status such as Published must not hide that distinction. The page list should show live revision, draft revision/state, and pending schedule separately.

| State | Meaning | Allowed next action |
|---|---|---|
| Draft | Editable revision, possibly incomplete | Save, validate, preview, discard according to retention policy |
| Validated | Candidate passed validation against identified dependency versions | Request publication or schedule; a subsequent edit invalidates validation |
| Queued/building | A publication job owns the immutable candidate | Inspect progress or cancel before commitment where supported |
| Ready to commit | Artifacts built and dependency preconditions being checked | Atomic commit, conflict, or failure |
| Published | A release pointer selects the resulting revision | Create a new draft, inspect, schedule another change, rollback |
| Failed | Build or operational work could not complete | Inspect diagnostics, fix cause, retry idempotently |
| Conflict | Source revision, dependency inputs, or live preconditions changed | Recalculate impact and review a new candidate |
| Withdrawn/archived | Resource is no longer served as live content | Restore to draft; republish through the normal process |

Cancellation cannot retroactively undo a committed release. Once a commit has occurred, the recovery action is a new rollback or withdrawal release. A client timeout is not proof of failure; the client retrieves the operation by its existing identifier rather than submitting a duplicate request.

## Publication review and frozen inputs

The review screen shows the brand, operation type, source draft revision, content diff, affected pages/modules, locale completeness, footer mode, shared dependencies, destination changes, asset readiness, schedule time, and validation results. A publisher must be able to identify the exact candidate being released.

A publication revision freezes module content and schema versions, layout, theme, destination mappings, footer revision, media variants, locale/fallback policy, renderer version, and visibility rules. A mutable URL to the latest footer or image bytes is insufficient for historical reproducibility. Public rendering uses the frozen publication, not the editor's latest draft.

The system uses one immutable brand release manifest mapping public resource identities to publication artifacts. A transactional live-release pointer selects the current manifest. Readers may temporarily see an older cached release during propagation, but each selected release must be internally consistent. The product does not promise that every already-open browser changes at exactly the same instant.

## Dependency-aware publication procedure

1. Authorize the requested operation and exact brand scope. Validate its idempotency key and source revision precondition.
2. Resolve the candidate's dependency graph and freeze source versions. Determine current live followers that are affected. Exclude pinned consumers and pages with footer mode none where appropriate.
3. Capture the current live release identity, affected consumer membership, and input revision fingerprints. Build candidates from currently published consumer content when publishing only a shared dependency; preserve unrelated unpublished drafts.
4. Validate localized fields, module contracts, destination configuration, media readiness, reference cycles, limits, footer duplication, and required integration capabilities.
5. Build immutable public artifacts for every affected page and independently published module. Check that referenced assets and renderer versions are available before exposing the release.
6. Begin the commit transaction and lock the brand live-release pointer. If inputs have changed, either prove a safe merge or fail with a conflict. A safe merge may retain unrelated changes from the latest manifest only when affected consumer membership and every affected input still match the captured preconditions.
7. If an affected page, default binding, shared dependency, or relevant consumer set changed, do not overwrite it. Mark the candidate conflicted and require a freshly calculated review.
8. Insert the new immutable manifest, switch the live pointer, and write the audit event and transactional outbox records. These changes form one commit boundary.
9. Perform cache notification and other post-commit delivery through retryable jobs. Record completion or propagation warnings without pretending that the committed release never occurred.

If any build fails before the commit, the previous release remains live. A partial set of successfully generated artifacts is not a partial publication. Retrying the same operation must reuse its identity and must not generate competing releases or duplicate scheduled actions.

## Publishing requirements

| ID | Requirement | Acceptance evidence |
|---|---|---|
| PUB-001 | Saving a draft MUST never change the live pointer. | Public output remains unchanged after draft saves |
| PUB-002 | Validation MUST bind to exact content and dependency revisions. | An edited candidate cannot reuse stale validation |
| PUB-003 | Public artifacts and manifests MUST be immutable and reproducible. | Historical references return the same content and dependency versions |
| PUB-004 | A shared publication MUST build all affected resources before switching the live release. | Injected failure leaves the old manifest selected |
| PUB-005 | Concurrent publication MUST prevent lost updates. | An unrelated safe merge preserves newer entries; a changed affected entry conflicts |
| PUB-006 | Idempotent retry MUST resolve one logical publication operation. | Repeating the request does not publish twice |
| PUB-007 | A committed release MUST remain distinguishable from failed cache propagation. | The UI reports the live release and the retryable propagation problem separately |
| PUB-008 | Preview MUST be private, expiring, revocable, and tied to identified revisions. | Public identifiers do not retrieve draft content; revoked previews stop resolving |
| PUB-009 | Schedule execution MUST use its pinned candidate and explicit preconditions. | Later edits or target rollback cannot be silently overwritten |
| PUB-010 | Timezone and expiry behavior MUST be explicit. | The displayed local instant maps to the stored UTC instant and expected transition |
| PUB-011 | Rollback MUST create a new release instead of mutating history. | The audit records the source revision, previous live release, and new release |
| PUB-012 | A single-page rollback MUST pin its historical dependencies. | Later shared-footer publication does not immediately undo the rollback |
| PUB-013 | Rejoining shared updates MUST be explicit and previewable. | The page shows the resulting latest dependency versions before publication |
| PUB-014 | Public withdrawal MUST preserve host usability and retained editorial history. | An unavailable embed does not prevent the host page's other content from loading |
| PUB-015 | Publish status MUST be recoverable after client timeout or process restart. | Reloading the operation displays its authoritative terminal or current state |

## Scheduling and timezone behavior

The default editor timezone is Africa/Addis_Ababa. Store instants in UTC and retain the selected IANA timezone for display and audit. The scheduling dialog shows both the intended local time and timezone. Reject an end time before its start. For zones with ambiguous or nonexistent local times, require an explicit resolution rather than guessing an offset.

A schedule references an exact immutable candidate, not whatever draft happens to exist when the job runs. It also records the target live revision precondition. Editing that candidate requires a replacement schedule. A changed target, including rollback, produces a visible conflict rather than silently overwriting the newer decision. The schedule review must show any related future operations that could supersede the candidate.

The proposed lateness grace is 15 minutes, configurable at workspace level. A delayed job may publish within this window only if all preconditions still hold and the target page campaign has not already expired. Beyond the grace it becomes Missed and requires review. After scheduler recovery, an expired page campaign must not be briefly activated merely to catch up. Publish and expiry jobs are idempotent and use the same authoritative clock and release service.

Page-campaign expiry is distinct from module or collection-item visibility. An evergreen page or a shared-footer release may retain an expired module/item snapshot, provided its renderer hides it or displays the approved ended state according to its visibility policy. That expired item must not become active again during publication, rollback or a late scheduler run. Its presence alone does not block an unrelated valid footer update. Publication still validates the remaining active content and all mandatory dependencies.

Countdowns and campaign end messages must use an actual configured instant. Their client display does not grant the browser authority to determine a transactional promotion's eligibility. Any such eligibility remains in the relevant backend service.

## Rollback and rejoining shared updates

A brand-wide rollback selects a complete prior manifest and creates a new release that points to the selected historical artifacts. It does not erase intervening history. The review screen lists pages, shared components, theme/destination versions, and scheduled operations affected by the change.

A single-page rollback constructs a new release with that page's selected historical snapshot while retaining other current manifest entries. Its dependencies become pinned, including the footer, linked modules, theme, destinations, media variants, and renderer references needed to reproduce it. The page editor displays Pinned historical dependencies and identifies what it no longer follows.

To rejoin, the user selects Resume shared updates, previews a new candidate resolved against the current brand/shared publications, and publishes it normally. Rejoining is not a background side effect of merely opening the editor. If a historical asset or renderer is unavailable, rollback is blocked with a specific reason; the system must not claim success while substituting a different image or rendering contract.

## Acceptance scenarios

FOOT-A01: pages A and B follow footer F1, while page C uses none. Editing F1 changes no public page; publishing F1 updates A and B only. FOOT-A02: page D explicitly selects F1 and page E uses the brand default. Reassigning the default to F2 changes E but preserves D's choice.

PUB-A01: one affected page fails publication validation during a shared-footer release. No affected page becomes live at the new version. PUB-A02: a publisher updates an unrelated page while the footer build runs. A proven safe merge preserves that update; a changed affected page instead produces a conflict. PUB-A03: a scheduled campaign reaches execution after its target has been rolled back. The job conflicts and does not override the rollback.

PUB-A04: a single page is rolled back, then the shared footer is published again. The rolled-back page remains pinned; other followers update. PUB-A05: the user resumes shared updates and publishes the reviewed candidate; the page follows the latest footer again. PUB-A06: the client loses its connection after commit. Reopening the operation reports the successful release rather than creating another one. All scenario statuses begin NOT RUN.
