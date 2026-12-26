# Studio interface implementation

## Current account and module navigation updates

The **Switch account** menu adds another account, switches this tab, or signs out only the selected account. Other tabs keep their own account context; switching respects unsaved edits. Authenticator prompts are temporarily paused and completed database sessions persist as described in [Staff sign-in and account switching](SIGN_IN.md).

The seven edited families appear first under **Updated modules · 1–7**: **1. Animated icon navigation**, **2. Payment banners**, **3. Countdown banners**, **4. Social banners**, **5. Floating & sticky banners**, **6. Promotion cards carousel**, and **7. Support & contact panels**. The other 21 families remain in **Other modules**. Search recognizes the original names and IDs as well as the new labels. This changes editorial labels and ordering only; saved module type keys, 86 layout variants, design IDs, animation IDs and public rendering stay intact.

This change implements the approved Studio concept in the existing Laravel and React CMS. It uses the current database, permissions, publication pipeline and public renderer. The static prototype is a design reference; it is not installed as a second CMS or a browser-local content database.

## Editing workflow

1. Open **Pages → Create page**. Choose a starter, a name and slug, enabled languages, and a footer choice. Published templates can also create independent pages.
2. Click eligible text directly on the canvas. The selected language is edited independently. Rich-text marks, links and surrounding content are retained. Ambiguous matches remain editable in the inspector.
3. Select a module or an individual card. Use **Content**, **Design**, **Motion**, **Image** and **More** to reach its existing fields. Per-card design and motion inherit from the module until an override is selected.
4. Use the visual **Add modules** chooser to inspect populated samples, variants and animation options. Layers, duplicate, ordering, visibility, media selection, focal points and responsive preview widths remain available. Page settings expose localized search titles/descriptions, indexing and standalone/embed delivery controls. Brand appearance includes typography and content width.
5. Autosave follows the workspace preference. **Save** and **Ctrl/Command S** remain available. Conflict comparison, tab recovery, undo/redo and permission checks remain connected to the original save pipeline.
6. Preview the saved draft, then review, schedule or publish through the existing reviewed publication flow. Opening a global dialog keeps the editor mounted and retains undo history.

## Navigation

The sidebar has three groups. **Work** (Overview, Pages, Media library, Inbox, Publishing) and **Build** (Module library, Shared modules, Templates, Standard footers, Forms, Datasets, Translations) are always visible. **Settings** holds occasional administration (Brand appearance, Destinations, Embeds & domains, Team & access, Brands, Workspace settings, Operations, Activity log, Archive). It starts closed and opens itself while one of its screens is active.

Browser Back and Forward move between screens. Back also closes an open editor, after the usual unsaved-changes prompt. Design & motion is a tab of the Module library. Approved origins are edited only in Embeds & domains.

An unpublished draft can be put away with **More actions → Archive** and brought back from **Settings → Archive**. Published content must be withdrawn first, and a queued or scheduled publication must be cancelled first. Archived drafts no longer appear in ordinary lists.

## Screen coverage

| Screen               | Connected behavior                                                                                                                |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Overview             | Recent content, real readiness data, creation and direct editing shortcuts                                                        |
| Pages                | Search, language filtering, creation, editing and existing resource actions                                                       |
| Module library       | All 28 original families and 86 layouts with actual-renderer samples                                                              |
| Templates            | Independent pages from published templates and template editing                                                                   |
| Design & motion      | Six numbered collections, 30 unique presets and independent animations                                                            |
| Media library        | Existing uploads, metadata, replacement, processing and usage                                                                     |
| Shared modules       | Reusable modules, linked consumers and revisions                                                                                  |
| Standard footers     | Separate footer editing, page choices and dependency review                                                                       |
| Translations         | Side-by-side English/Amharic plain localized fields with versioned draft saves; structured rich text remains in the visual editor |
| Forms                | Existing definition, validation, privacy and success-message editing                                                              |
| Inbox                | Permission-scoped retained submissions, New/Open/Resolved triage and visible-page CSV export                                      |
| Datasets             | Existing manual and provider-backed dataset workflow                                                                              |
| Publishing           | Reviewed releases, scheduling, operation details and exact revision history                                                       |
| Embeds & domains     | Standalone URLs, iframe/loader snippets, scoped placements, approved origins and actor-owned private previews                     |
| Destinations         | Existing typed destinations and consumer review                                                                                   |
| Operations           | Actual publication jobs, failed media and pending delivery receipts; authorized recovery links/actions                            |
| Brands               | Creation, independent cloning, metadata, reviewed archival and restoration                                                        |
| Brand appearance     | Theme, languages, tokens, defaults and standard-footer settings                                                                   |
| Team & access        | Invitations, roles, inbox/integration grants and ownership workflows                                                              |
| Activity log         | Existing audit records and readable detail inspection                                                                             |
| Archive              | Bounded search across archived documents/media and reviewed private restoration                                                   |
| Workspace settings   | Owner-managed preferences and actual deployment-configuration summaries                                                           |
| My account           | Profile, editing preferences, security, sessions and attention-panel preferences                                                  |
| Help & shortcuts     | The path from idea to published page, keyboard shortcuts and editor guidance |
| Authentication       | Studio styling around the existing sign-in, MFA, recovery and invitation flows                                                    |

The small-screen interface uses a navigation drawer and editor panels. The command palette is available with **Ctrl/Command K** or **/**; **N** starts page creation and **?** opens help when typing is not in progress.

Brand appearance uses compact **Colors**, **Typography**, **Logo**, **Languages**, **Footer** and **Advanced** sections beside a persistent live preview. Optional corner choices are 0, 8, 16 and 24 pixels; page and module overrides take precedence. The optional brand logo uses a ready image from the same brand. Editors can choose **Use brand logo** in an individual module image field; saving a brand logo does not insert a public header or replace existing module images. These optional choices remain absent in existing settings until selected. Publication includes the selected logo's normal media protections, and independent brand clones never retain a foreign-brand asset reference.

## Numbering and design compatibility

Every original module display name begins with **`1. `**, for example **1. Hero banner** and **1. Support/contact panel**. Stable type keys, module IDs and the 86 original variant keys are unchanged. This is a display-name change, not a destructive content migration.

| Collection                  | Presets | Compatible family                      |
| --------------------------- | ------: | -------------------------------------- |
| 1. Category Navigation      |       5 | Icon navigation                        |
| 2. Payment Banners          |       5 | Payment actions                        |
| 3. Countdowns               |       5 | Countdown                              |
| 4. Social Banners           |       5 | Social strip and Support/contact panel |
| 5. Floating Sticky Banners  |       5 | Sticky actions                         |
| 6. Promotion Cards Carousel |       5 | Promotion collection                   |

The promotion choices include five approved source concepts: **D04 Neon Arena**, **D06 Champions Ticket**, **D08 Stacked Depth**, **D09 Panorama Rail** and **D10 Pocket Tiles**. Their UI numbers are 1–5 within the promotion collection. All 13 promotion samples remain available. Each design supports all five animation choices, including Cascade Reveal, Gentle 3D and Light Sweep, independently at module and card level.

Each specialized collection retains its five existing animation choices. The remaining 21 families additionally expose the five optional general styles: **Smooth Slide**, **Floating Glide**, **Cascade Reveal**, **Gentle 3D** and **Light Sweep**. Choosing no animation retains the existing presentation. Motion pauses when hidden, out of view or under relevant focus/hover conditions and respects reduced-motion preferences.

Support/contact now exposes the five approved social/contact styles and independent channel overrides while retaining support hours and response notes. No default public layout is changed merely by opening the new Studio interface.

## Persistence and access

Migration `2026_12_25_000014_studio_preferences.php` adds defaulted workspace preferences/version and submission status/version columns. It does not rewrite existing document bodies, releases, media or keys. Apply it through the normal deployment migration step before serving the updated interface.

New Studio endpoints are brand-scoped:

- `GET/PUT workspace`: actual preferences; owner-only writes with `If-Match` and workspace locking.
- `GET archive`, `POST archive/{kind}/{id}/restore`: private restore with explicit review and current version. Disabled flags and live release pointers remain unchanged. Media needs its original private file and returns through the normal processor.
- `GET previews`: only the current actor's unexpired grants; private snapshots are excluded.
- `GET operations`: bounded jobs, failed media and delivery counts; raw candidate payloads are excluded.
- `GET integrations/{placements|connectors}`: integration permission, bounded search, safe configuration fields and ETags.
- `PATCH submissions/{id}`: inbox permission, retention, workspace/brand locks and version preconditions.

Inbox export covers the visible page only. Cells are quoted and formula-like content is escaped. Expired submissions are excluded before their content is decrypted. Personal attention preferences are merged without erasing unrelated preferences.

## Verification scope

Focused tests cover inline editing and rich-text preservation, complete inspector-field coverage, array item defaults, navigation/access, translations, exports, workspace concurrency, scoped restoration, private preview inventory, operations redaction, inbox retention and integration configuration. CI also exercises the real Laravel application in Chromium using an explicitly guarded synthetic testing database.

During implementation, exact renderer comparisons against the starting main tree covered 172 standard bilingual variant outputs and 290 existing bilingual design/motion outputs: **462 unchanged outputs**. Additional structure comparisons covered 210 new general-motion cases. These comparisons preserve existing design output; they are not a substitute for external release acceptance.

Local browser review uses production React components with explicit synthetic API fixtures outside the repository. That harness is not shipped. Full PHP and real backend browser results are established by the delivered GitHub Verify run.

No acceptance-register outcomes are promoted by this interface change. Existing provider transport, native host integration, physical-device, assistive-technology, staging and operational signoffs retain their prior status. Email, object storage and CDN panels report configuration; they do not claim a live external delivery check. The approved full-site UI does not create a fictitious backup, monitoring or provider connection.

## Deployment

The deployment destination remains the existing **KemerUi CMS on Laravel Cloud**. Build assets and run additive migrations using the application's normal deployment configuration. Existing application keys, persistent storage, database contents and publication artifacts must be retained. A GitHub merge alone is not proof of a successful Laravel Cloud deployment.

## Catalogue image follow-up

The approved Studio implementation was merged first in PR #2 at `b292c0ed6c162413bfd66346eccc38ef439fd4df`. The subsequent image-only follow-up fills missing optional artwork in the standard Module gallery, using the landscape illustration supplied in `KemerUi_Design_Catalogue_79ee7fc(1).zip`.

| Module | Preview image slots filled | Layouts |
| --- | --- | ---: |
| M04 Promotion collection | Each sample promotion card | 3 |
| M08 Step guide | Each sample step | 3 |
| M19 App/download | Sample app artwork | 3 |
| M27 Popup/drawer | Sample campaign artwork | 3 |

These 12 gallery layouts reuse `public/sample-landscape.svg`, which is byte-identical to the supplied catalogue asset. The attachment contains one landscape illustration and the existing silent demo video; it does not contain additional module photographs. No duplicate asset files or media records are added.

The module chooser and new-page starters already illustrate all 31 image-capable layouts across ten families. Their stadium artwork and promotion atlases remain unchanged. Existing gallery image references, saved pages, uploads and public module rendering are preserved. Text, icon and data layouts retain their intended appearance. Preview-only sample image objects do not contain fabricated asset IDs and cannot satisfy publication media requirements.
