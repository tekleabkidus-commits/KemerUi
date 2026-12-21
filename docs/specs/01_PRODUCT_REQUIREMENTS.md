# Product requirements

Version 1.0. Prepared 21 December 2026. Status: specification for implementation. Requirements in this document are proposed product behavior, not evidence that software has been implemented or tested. The decision baseline governs terminology and resolves conflicts.

## Product purpose

Modular CMS gives a content team its own visual back office for building branded pages and reusable website sections. Staff select modules, enter content, upload artwork, adjust presentation, choose a shared footer, preview the result, and publish a version. A page or reusable module keeps the same public embed identifier when its title, artwork, layout, or published revision changes.

The principal operational outcome is that routine visual changes can be performed through this back office after the website's embed integration is established. The CMS supplies content presentation and configured navigation. It does not supply a sportsbook, wallet, payment gateway, game session, account identity service, or live jackpot service.

The captured Zplay homepage provides seven visual references: product navigation, a Telegram strip, a tournament banner, a payment action panel with guides, a promotion slider, a JetX strip, and a footer. These references must be converted into structured templates with editable fields. Importing a large saved HTML string is not a substitute for an editable module model. Original brand links and integration scripts must not become silent defaults for newly created brands.

## Users and operating scenarios

| User | Main responsibility | Typical successful action |
|---|---|---|
| Workspace owner | Owns workspace configuration and access | Creates two brands and assigns staff without exposing one brand's drafts to an unauthorized editor |
| Brand administrator | Maintains a brand's settings and content structure | Sets its destinations, theme, default footer, and templates |
| Content editor | Prepares text, artwork, layouts, and translations | Creates a campaign draft and previews mobile artwork without changing the live page |
| Publisher | Reviews and releases content | Sees all affected pages, publishes a footer change, and verifies the released revision |
| Reviewer | Checks content without modifying it | Opens an authorized preview and records review outside the publishing action |
| Public visitor | Uses a published page or module | Reads content, navigates a carousel by touch or keyboard, and reaches the configured destination |

The first demonstration must recreate a useful homepage, update an image and a color through the editor, and publish the change through an unchanged embed. A second demonstration must update one footer on two linked pages while a third page with no footer remains unchanged. A third must prove that a LiyuBet page copied from a Kemerbet template uses the target brand's inherited destinations and theme.

## Domain vocabulary

| Object | Meaning | Independence and reuse |
|---|---|---|
| Workspace | Administrative ownership boundary | Contains brands and workspace-level staff assignments |
| Brand | Site identity and authorization boundary | Owns theme, destinations, content, media, and default footer |
| Module definition | A registered functional type and its schema | Defines allowed fields, variants, validation, and renderer version |
| Module instance | One configured use of a module | Usually belongs to a page and is independently editable |
| Shared module | A deliberately reusable configured module | Consumers either follow its publication or pin a specific revision |
| Page template | A starting arrangement for a new page | Applying it creates an independent draft unless the user deliberately retains shared references |
| Page | A named collection of layout nodes and modules | Has a stable public identity, draft revisions, and published snapshots |
| Footer definition | A shared footer edited separately | Pages use the brand default, a selected footer, or no footer |
| Publication revision | Frozen content and dependency references | Does not change when a future draft or shared item changes |
| Brand release | Immutable map of public resources to revisions | A live pointer selects one release for a brand |

Copy, template, and shared reference are separate actions. A copy can be edited without changing its source. A template is a reusable starting point. A followed shared reference intentionally receives a centrally published update. The interface must label these relationships wherever an edit could affect another page.

## Full product scope and staged delivery

All M01-M28 definitions in the decision baseline are part of the specified product. The first module release includes M01-M20: hero, banner slider, icon navigation, promotions, tournament showcase, game/provider showcase, payment actions, step guides, FAQ, rich text, gallery, video, announcements, countdown, support, social strip, tabs, comparison table, download card, and legal content.

M21-M28 add leaderboard, results feed, statistics, agent directory, location directory, forms, popup/drawer campaigns, and sticky actions. Their additional data, submission, or host behavior must pass explicit acceptance gates. They may use validated manual data where that mode is specified, but must not pretend to be connected to a live source. An unavailable module stays labeled as unavailable in the administrator's catalogue and is never offered as an operational public feature.

Rows, columns, sections, groups, spacers, and dividers are layout tools. They do not count toward the promised 28 functional types. Different colors or sizes are settings or variants of a type. A release cannot be described as the complete product merely because it contains 28 differently colored banners.

Advanced modules may be delivered later in the roadmap, but the backlog, contracts, acceptance cases, and completion reporting must retain them. Completion reporting must distinguish implemented modules, configured integrations, blocked external dependencies, and tests not run.

## Mandatory product requirements

| ID | Requirement | Acceptance evidence |
|---|---|---|
| PROD-001 | The system MUST provide a separate authenticated back office and a public renderer. Public access MUST expose published content only. | Public retrieval cannot obtain a draft; an authorized editor can preview it |
| PROD-002 | The system MUST support multiple brands within a workspace, with authorization enforced on every object operation. | Changing an object ID cannot cross the user's authorized brand scope |
| PROD-003 | Every page MUST have a stable public identifier independent of its editable name and slug. | Rename and publish twice while the original embed continues to resolve |
| PROD-004 | Every published page MUST offer a direct URL, embed URL, and generated installation snippet. | All three outputs resolve the same selected publication |
| PROD-005 | A reusable module MUST be independently publishable and embeddable without an automatic page footer. | A promotion strip embeds alone with no unrelated header or footer |
| PROD-006 | The full catalogue MUST contain the 28 canonical functional types, with staged availability reported honestly. | Catalogue keys match M01-M28 and each enabled type has a working renderer and editor |
| PROD-007 | Each supported module MUST expose its relevant content, media, design, action, and responsive controls. | A reviewer changes each declared editable field and observes the documented result |
| PROD-008 | Layout MUST adapt to actual available container width. Required content MUST remain usable at the documented test widths. | Responsive acceptance cases pass in both standalone and embedded contexts |
| PROD-009 | The system MUST provide a reusable media library with upload, search, usage information, replacement scope, and original preservation. | One asset is reused, replaced locally, and restored through a prior publication |
| PROD-010 | Standard footers MUST be edited separately and attached per page using brand_default, selected, or none. | The three footer modes produce the intended layouts and update behavior |
| PROD-011 | Theme inheritance MUST resolve brand, then page, then module settings, with explicit reset-to-inherited controls. | An override survives a brand change; resetting it restores inheritance |
| PROD-012 | Actions MUST select a configured destination or supported action type; unresolved mandatory actions MUST block publication. | A broken destination is identified beside its module before release |
| PROD-013 | English and Amharic content MUST be editable and previewable, with visible and deliberate fallback behavior. | Missing required localized content is flagged or follows an explicitly selected fallback |
| PROD-014 | Draft saving, preview, publishing, scheduling, and rollback MUST be distinct operations. | Saving a draft does not alter a public response |
| PROD-015 | Duplication, template application, and linking shared content MUST have different, clearly explained effects. | Editing a copy does not change its source; publishing a followed shared module updates its consumers |
| PROD-016 | The loader MUST support multiple placements and host SPA navigation without duplicate initialization. | Navigate away and back, then verify one instance per placement and working controls |
| PROD-017 | The product MUST provide actionable empty, loading, validation, permission, conflict, and failure states. | No failing operation ends only in an unexplained spinner or generic success message |
| PROD-018 | Staff roles and audit records MUST support accountable editing and publication. | The release record identifies the actor, source revisions, affected resources, and result |
| PROD-019 | Unpublishing or archiving public content MUST have explicit public behavior and a recoverable editorial record. | The resource stops being served live while its audit and retained revisions remain available |
| PROD-020 | Product documentation, contracts, and acceptance results MUST remain aligned with the implemented scope. | The release report maps requirement IDs to evidence and lists unresolved gates |

## Page and component limits

The proposed default is 100 content modules per page and a maximum layout nesting depth of three. The editor must count actual modules inside groups and tabs toward the limit. Nested shared content must not form reference cycles. Limits protect usability and publication size; raising them requires measured performance evidence and a recorded configuration change, not a client-side bypass.

Raster uploads default to 10 MiB and 40 megapixels maximum. Sanitized SVG uploads default to 256 KiB. Video uploads default to 100 MiB and 300 seconds. These are product limits to implement and test, not statements about measured platform capacity. The media specification defines validation and processing behavior in detail.

## Public behavior and integration boundaries

A public page may contain text, media, navigation, configured action buttons, and permitted data presentations. A payment button is a route or adapter action; its visual presence does not imply the CMS processes money. A game card may link to a configured destination; it does not create an authenticated game session by itself.

Host-specific features require a verified integration: native login/deposit dialogs, authenticated account state, full-host overlays, viewport-fixed controls outside the frame, live jackpots, and provider-specific game launches. Missing integrations must be visible to staff. Public fallbacks must be defined by the module, such as a normal approved link or a clear unavailable state, rather than silently invoking an unrelated destination.

The CMS footer is distinct from a footer already rendered by the host platform. Selecting no CMS footer must not attempt to hide arbitrary host elements. Removing or changing the host's footer remains a deliberate host-layout task.

## Out of scope and change control

The baseline excludes betting settlement, wallet accounting, payment authorization, account registration/authentication for betting customers, secret recovery from a host browser, arbitrary third-party JavaScript execution, and an unrestricted website-code editor. These capabilities are neither inferred from reference artwork nor created by displaying a button.

Future requests for such behavior must identify a supported service or adapter, its authorization model, data contract, failure behavior, and acceptance evidence. Product changes must update the affected requirements, schemas, module definition, editor controls, renderer, documentation, and tests together. A visual-only change can be localized; a content-schema change must include migration and historical-renderer compatibility decisions.

## Completion and remaining external decisions

Acceptance starts with real embedding in the user's intended DG Builder field. The application domain, approved host domains, supported field types, platform action hooks, hosting resource availability, actual brand destinations, translated copy, and data-provider contracts require external verification. These are recorded decisions or integration gates; they must not be filled with invented values.

Every implementation test initially has status NOT RUN. A passed test requires recorded evidence from the identified implementation version and environment. The final release report must distinguish documented scope from completed software and must retain any blocked gate with its owner and next action. Documentation completeness does not establish production readiness.
