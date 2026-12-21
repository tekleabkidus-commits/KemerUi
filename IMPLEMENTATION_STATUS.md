# Modular CMS implementation status template

Copy this file to IMPLEMENTATION_STATUS.md in the implementation repository and replace the bracketed fields with observed values. Keep prior evidence in the linked register/history. This template describes no implemented software or executed test. Initial implementation states are NOT STARTED; initial test states are NOT RUN.

## 1. Session and repository identity

| Field | Observed value |
|---|---|
| Last updated | [ISO timestamp, displayed timezone and author/session] |
| Repository and workspace | [authorized repository path and remote, where applicable] |
| Branch / worktree | [exact branch and worktree path] |
| Commit / uncommitted state | [commit ID and concise working-tree summary] |
| Applicable instructions | [AGENTS.md paths and relevant user directions] |
| Specification package | [version, location and recorded amendments] |
| Current milestone | [earliest incomplete B00-B11 dependency] |
| Current environment | [local/staging/production; actual URL only if available] |
| Last verified build | [artifact/commit, environment and evidence link; otherwise none] |

Record only a model identity actually supplied by the environment, if relevant. Do not infer or claim that these prompts selected a model.

## 2. Current outcome

Describe what currently works in concrete sentences, naming persistent application behavior and its tested limits. Distinguish implementation present in the working tree, reviewed changes, passing tests, configured integrations, staging release and production release. If only a scaffold exists, say so.

Current outcome: [observed behavior].

Most important unresolved risk: [specific risk and evidence needed].

Next concrete action: [executable implementation or verification step].

## 3. Authorization and environment actions

| Action or scope | Existing authorization | Current state | Remaining step |
|---|---|---|---|
| Local repository implementation | [user instruction/reference] | [observed] | [next action] |
| External repository writes | [authorization or not authorized] | [observed] | [specific gate if needed] |
| Hosting/resource changes | [authorization or not authorized] | [observed] | [reviewable change set] |
| Staging or production deployment | [environment and authorization] | [observed] | [exact deployment step] |
| External communications | [explicit authorization or none] | [observed] | [only if requested] |

Carry forward existing authorization accurately. Do not turn this table into a recurring approval request for ordinary reversible work. Record any consequential action already performed, its environment, result and rollback reference. Never record credential values or private personal records.

## 4. Milestone status

Implementation status vocabulary: NOT STARTED, IN PROGRESS, IMPLEMENTED, BLOCKED, ACCEPTED. IMPLEMENTED means code exists; ACCEPTED additionally requires the milestone's relevant evidence and resolved mandatory gates. Test status vocabulary: NOT RUN, PASS, FAIL, BLOCKED, SKIPPED. A skipped mandatory test needs an explicit decision and does not silently count as passing.

| Milestone | Implementation status | Evidence / material gap | Next dependency |
|---|---|---|---|
| B00 Foundation | NOT STARTED | None recorded | Repository inspection |
| B01 Access and brands | NOT STARTED | None recorded | B00 |
| B02 Media and themes | NOT STARTED | None recorded | Scoped persistent foundation |
| B03 Editor foundation | NOT STARTED | None recorded | Shared contracts and persistence |
| B04 Core modules A | NOT STARTED | None recorded | Registry/editor foundation |
| B05 Core modules B | NOT STARTED | None recorded | Registry/editor foundation |
| B06 Shared content | NOT STARTED | None recorded | Persistent reference model |
| B07 Publication | NOT STARTED | None recorded | Dependency resolution and artifacts |
| B08 Delivery and embedding | NOT STARTED | None recorded | Real published artifacts |
| B09 Advanced data | NOT STARTED | None recorded | Registry/data contracts/access |
| B10 Advanced presentation | NOT STARTED | None recorded | Renderer and embed boundary |
| B11 Operations and acceptance | NOT STARTED | None recorded | Candidate release and gates |

Dependencies are logical rather than a prohibition on useful parallel work. Record the shared schema, renderer and publication owners if several agents or developers are active.

## 5. Requirement traceability

Canonical register: validation/Modular_CMS_Requirements.csv in the specification package, or its documented maintained copy in this repository. Preserve requirement IDs. Link implementation files, review evidence, tests and environment. Do not overwrite the baseline requirement text merely to fit an incomplete implementation.

| Requirement ID | Implementation status | Files / decision | Test and evidence |
|---|---|---|---|
| [exact existing ID] | NOT STARTED | [paths or none] | NOT RUN; [test IDs] |

Summaries must report counts by domain and state, backed by the complete register. A missing row is a tracking defect, not evidence that a requirement is optional. Record justified non-applicability separately with its scope and decision owner.

## 6. Complete module coverage

Keep all 28 rows until the product's full scope is accepted. Add detailed variant/field coverage in the linked catalogue/register rather than removing a family once its simplest variant works.

| Module | Milestone | Implementation | Test evidence / integration state |
|---|---|---|---|
| M01 hero | B04 | NOT STARTED | NOT RUN |
| M02 banner_slider | B04 | NOT STARTED | NOT RUN |
| M03 icon_navigation | B04 | NOT STARTED | NOT RUN |
| M04 promotion_collection | B04 | NOT STARTED | NOT RUN |
| M05 tournament_showcase | B04 | NOT STARTED | NOT RUN |
| M06 game_showcase | B04 | NOT STARTED | NOT RUN |
| M07 payment_actions | B04 | NOT STARTED | NOT RUN |
| M08 step_guide | B04 | NOT STARTED | NOT RUN |
| M09 faq | B04 | NOT STARTED | NOT RUN |
| M10 rich_text | B04 | NOT STARTED | NOT RUN |
| M11 image_gallery | B05 | NOT STARTED | NOT RUN |
| M12 video | B05 | NOT STARTED | NOT RUN |
| M13 announcement | B05 | NOT STARTED | NOT RUN |
| M14 countdown | B05 | NOT STARTED | NOT RUN |
| M15 support_panel | B05 | NOT STARTED | NOT RUN |
| M16 social_strip | B05 | NOT STARTED | NOT RUN |
| M17 tabs | B05 | NOT STARTED | NOT RUN |
| M18 comparison_table | B05 | NOT STARTED | NOT RUN |
| M19 app_download | B05 | NOT STARTED | NOT RUN |
| M20 legal | B05 | NOT STARTED | NOT RUN |
| M21 leaderboard | B09 | NOT STARTED | NOT RUN; provider/manual mode unverified |
| M22 results_feed | B09 | NOT STARTED | NOT RUN; provider/manual mode unverified |
| M23 statistics | B09 | NOT STARTED | NOT RUN; provider/manual mode unverified |
| M24 agent_directory | B09 | NOT STARTED | NOT RUN; provider/manual mode unverified |
| M25 location_directory | B09 | NOT STARTED | NOT RUN; provider/manual mode unverified |
| M26 form | B09 | NOT STARTED | NOT RUN; submission/delivery unverified |
| M27 popup | B10 | NOT STARTED | NOT RUN; local/host adapter mode unverified |
| M28 sticky_actions | B10 | NOT STARTED | NOT RUN; local/host adapter mode unverified |

Report core coverage and full coverage separately. A completed manual-data mode does not establish a live provider integration. An implemented adapter interface does not establish compatibility with the user's host.

## 7. Verification runs

Canonical acceptance register: validation/ACCEPTANCE_TESTS.csv or its documented maintained repository copy. Each run needs timestamp, candidate identity, environment, exact command/procedure, actual result and evidence. Keep source/document validation distinct from functional application tests.

| Run / test IDs | Candidate and environment | Exact command or procedure | Result and evidence |
|---|---|---|---|
| [run ID; relevant T-* IDs] | [commit/artifact; browser/device/services] | [executed command/manual steps] | NOT RUN until executed; [log/artifact] |

For a PASS, identify the relevant assertion and artifact. For a FAIL, retain the failing output and reproduction path. For BLOCKED, name the unavailable prerequisite. For SKIPPED, name the reason and decision. Do not translate a missing tool, inaccessible host or screenshot into a passing result. Changed code may require rerunning affected prior tests; explain the selection and remaining risk.

Required evidence categories include persistent editing; server authorization; media validation; responsive rendering; language support; accessibility; all module contracts; shared footer publication; concurrency/failure/idempotency; private preview; schedule/expiry; rollback/pin/rejoin; embed messaging/SPA behavior; provider/form behavior where enabled; and isolated restore.

## 8. Migrations, configuration and compatibility

| Change | Scope and compatibility | Applied where | Recovery / next step |
|---|---|---|---|
| [migration/config/renderer/schema change] | [retained revisions/jobs affected] | [local/staging/production or not applied] | [rollback/forward action] |

Record dependency locks, new environment-variable names, changed permissions, feature flags, schema/renderer versions and data migrations. Distinguish a migration file created from a migration actually applied. Identify compatible reader/writer versions before removing old schema support. Record secret names and storage locations only; never values.

## 9. Decisions and conflicts

| Decision ID | Issue and chosen behavior | Authority / affected artifacts | Evidence / migration consequence |
|---|---|---|---|
| [ADR or change ID] | [specific conflict and resolution] | [user instruction or approved decision; files] | [tests and compatibility] |

Reconcile footer modes, shared-reference semantics, roles, module IDs and embed messages across every affected schema, example, API, editor, renderer and test. A convenient local workaround must not silently become a new product contract.

## 10. Blockers and defects

| ID / requirements | Concrete missing input or defect | Owner and independent work | Next resolution step |
|---|---|---|---|
| [EXT/defect ID and requirements] | [specific observable blocker] | [responsible owner; work that can continue] | [needed fact, access, fix or test] |

External gates include the actual host-builder field/CSP/SPA contract, supported host actions, approved destination URLs, provider APIs, content rights, production resources and operating policy. Do not invent these facts. A blocker for one connector does not block independent editor, renderer or manual-mode work.

## 11. Continuation record

Last completed concrete step: [what changed and how it was verified].

Current unfinished work: [exact files, approach and local state].

Earliest incomplete dependency: [milestone and reason].

Next three actions:

1. [specific action and expected result]
2. [specific action and expected result]
3. [specific action and expected result]

Relevant commands and services: [actual start/test commands; ports; running sessions if applicable].

Open approvals or facts: [only genuinely outstanding items; preserve existing authorization].

Work preservation: [commit or patch/worktree location, with unrelated changes identified].

## 12. Final acceptance snapshot

Complete this section only with actual evidence. State which of these has been reached: local implementation, core-module acceptance, full 28-module acceptance, tested host integration, staging acceptance, authorized production release. Do not collapse them into a single Done label.

Release identity: [commit, artifact, configuration, renderer and schema versions].

Actual access/setup instructions: [verified paths and account bootstrap method without credentials].

User workflows demonstrated: [create/edit/publish/embed; separate footer edit and per-page attachment; media replacement; recovery].

Evidence and remaining limitations: [register export, tests, accessibility, host compatibility, restore, open issues].

Operating ownership and recovery: [owners, monitoring, backup/restore, incident guide].

Next authorized action: [deployment, remediation, integration, acceptance review, or none].
