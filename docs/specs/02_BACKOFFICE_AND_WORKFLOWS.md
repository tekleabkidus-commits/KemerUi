# Back-office screens and workflows

Version 1.0. This document defines the intended administrator experience. It is read alongside the module catalogue, design system, media specification, publishing contract, and role requirements. Example route patterns are application routes to implement, not currently deployed URLs.

## Navigation and screen responsibilities

The workspace selector and active brand must remain visible. Brand-specific screens must display the selected brand name and identify whether the user is viewing a draft or a published version. A preview must visibly identify draft content for authorized reviewers without inserting editorial labels into a normal public page.

| Screen and route pattern | Main information | Main actions | Essential state handling |
|---|---|---|---|
| Access and profile, /admin/login and /admin/profile | Sign-in, invitations, recovery, account preferences, sessions | Sign in, accept invitation, recover access, revoke a session | Invalid, expired, revoked, and already-used invitations provide safe recovery paths |
| Dashboard, /admin | Brands, drafts, failed jobs, scheduled releases, recent activity | Open work, create page, review failed publication | Empty workspace offers brand setup; inaccessible brand data is omitted |
| Brands, /admin/brands | Brand name, lifecycle, languages, domains, assigned staff | Create, edit, open, archive | Archive lists public resources and requires an explicit withdrawal plan |
| Brand overview, /admin/brands/{brand} | Setup completion, live release, default footer, destinations | Complete setup, preview site, inspect release | Missing domain or destinations appear as actionable setup items |
| Pages, /admin/brands/{brand}/pages | Title, slug, live revision, draft state, footer mode, author, update time | Search, filter, create, duplicate, archive | Empty list explains templates; no results offers reset filters |
| Page editor, /admin/pages/{page}/edit | Outline, canvas, selected-module inspector, save state | Add, reorder, edit, undo, preview, publish | Save errors preserve work; conflict blocks silent overwrite |
| Shared modules, /admin/brands/{brand}/modules | Type, shared revision, consumers, follow/pin state | Create, edit, duplicate, publish, usage review | Unconfigured advanced types explain the missing integration |
| Templates, /admin/brands/{brand}/templates | Thumbnail, supported modules, source brand, last change | Create from page, apply, duplicate, archive | Applying a template previews retained shared references |
| Media, /admin/brands/{brand}/media | Thumbnail, processing state, type, size, usage | Upload, tag, crop, replace, archive | Failed processing offers retry or replacement; unusable variants cannot publish |
| Footers, /admin/brands/{brand}/footers | Default marker, live/draft revisions, consumer count | Create, edit, preview, set default, publish | An unused footer is identified; a used footer cannot be silently deleted |
| Theme, /admin/brands/{brand}/theme | Tokens, typography, inherited preview | Edit, reset, compare, publish | A change shows the pages and modules following the affected settings |
| Destinations, /admin/brands/{brand}/destinations | Action key, URL or adapter, consumers, validation | Add, edit, test allowed navigation, disable | Invalid schemes and missing required keys block affected publication |
| Integrations, /admin/brands/{brand}/integrations | Adapter, configured capabilities, health, last check | Configure, verify, disable | Not configured, testing, verified, degraded, and disabled are distinct |
| Embeds and domains, /admin/brands/{brand}/embeds | Stable public links, snippets, allowed hosts, installation diagnostics | Copy code, configure host policy, test installation | Unpublished resources cannot claim to be live; blocked hosts receive a clear configuration explanation |
| Data records and inbox, /admin/brands/{brand}/records | Permitted directory entries, feed mappings, form submissions, retention | Edit authorized records, inspect submissions, export with permission | Disabled providers show supported fallbacks; sensitive records have separate access checks |
| Publishing, /admin/brands/{brand}/releases | Revision inputs, state, actor, impact, timing, failure | Preview diff, publish, cancel queued work, rollback | Failed/conflicted jobs retain diagnostics and unchanged live state |
| Staff, /admin/staff | Workspace and brand assignments, role bundles | Invite, assign, revoke | Last-owner removal is blocked; inaccessible assignments are not exposed |
| Audit, /admin/audit | Actor, operation, object, timestamp, result | Filter, inspect, authorized export | Redacted details remain useful; no credentials or session tokens appear |
| Workspace settings, /admin/settings | Default timezone, security policies, retention, operational contacts | Edit permitted settings, inspect backup status | Invalid policy changes explain affected behavior; recovery actions require explicit capability |

## Page editor composition

The editor has a module picker and page outline, a central canvas, and a contextual inspector. The top bar contains the page title, active brand, language selector, viewport selector, save state, preview, and publishing actions. At narrow administrator widths the outline and inspector become drawers; the canvas remains reachable. The back office is usable on smaller screens, although complex layout work is optimized for desktop.

The canvas uses the same rendering contract as the public page. Editor selection handles, empty placeholders, and warnings are an overlay rather than a second approximation of the public markup. Preview must include the resolved theme, links, locale, media crop, and footer. Draft preview is never served through the public published endpoint.

Selecting a module opens Content, Media, Design, Layout, Mobile, Actions, and Behavior controls as applicable. Irrelevant controls are hidden. A text block does not show slider timing. Shared modules show a persistent Shared label, consumer count, and a choice to edit the shared source or detach an independent copy.

## Page field definitions

| Field | Meaning | Validation or behavior |
|---|---|---|
| title | Internal page name | Required; does not change public identity |
| public_id | Permanent page identifier | Generated and immutable; never used as an authorization credential |
| slug | Human-readable standalone path | Unique within the brand and locale policy; changes preserve embeds and use an explicit redirect policy |
| locales | Enabled page languages | Must be supported by the brand; required content and fallback are checked per locale |
| layout | Ordered structural nodes and module instances | Maximum 100 content modules and nesting depth three by default |
| theme_overrides | Page-level changes to brand tokens | Only supported tokens; reset removes an override rather than copying a default value |
| footer | Footer selection object | mode is brand_default, selected, or none; selected requires footer_id |
| publication binding | Dependency behavior | Follow current shared publications or explicitly pin the selected historical revisions |
| metadata | Standalone title and description | Localized; not a promise about search-engine indexing of embeds |
| visibility windows | Optional start/end instructions | Explicit timezone, valid order, documented expiry action |
| draft_revision | Optimistic-concurrency version | Updated only after a successful server save |

## Common editor requirements

| ID | Requirement | Required behavior |
|---|---|---|
| UX-001 | The active brand and draft/live context MUST be visible. | Switching brands never silently preserves a source brand's destination values |
| UX-002 | Reordering MUST work by drag and keyboard/button controls. | Move up/down, move to position, and focus restoration are available |
| UX-003 | Undo/redo MUST cover local content and layout edits. | Publishing is not undone through the local edit stack; rollback is separate |
| UX-004 | Autosave MUST expose pending, saving, saved, and failed states. | Recommended idle debounce is two seconds; the confirmed server revision is shown |
| UX-005 | Concurrent updates MUST never silently overwrite another editor. | A stale revision returns a conflict and offers reload, compare, or save an independent copy |
| UX-006 | Validation MUST identify the page, module, field, and corrective action. | Selecting an error opens the relevant inspector control |
| UX-007 | Deleting a local module MUST offer immediate undo before publication. | Removing a shared reference does not delete its shared source |
| UX-008 | Responsive previews MUST cover the required widths and actual container behavior. | Staff can switch widths and inspect overflowing or truncated content |
| UX-009 | Preview MUST reflect configured language fallback. | Fallback use is flagged in the editor and included in validation results |
| UX-010 | Lists MUST support accessible search, filtering, sorting, and pagination. | Filters survive returning from an item; empty search differs from an empty library |
| UX-011 | Destructive editorial actions MUST explain affected scope. | Archive, shared replacement, and unpublish summaries list their consequences |
| UX-012 | Failed operations MUST preserve recoverable work. | Retry does not create duplicate records or duplicate publications |
| UX-013 | Staff MUST be able to inspect inherited versus overridden values. | Reset restores inheritance and updates the preview immediately |
| UX-014 | Every operational control MUST have its corresponding server capability. | UI visibility is not the only authorization check |
| UX-015 | Access journeys MUST explain their next valid step without revealing whether an unrelated account exists. | Expired invitations and expired sessions lead to appropriate recovery; unsaved work is preserved where permitted |
| UX-016 | Embed installation MUST provide a selectable page/module, locale, sizing mode, code, and diagnostics. | Copying a snippet preserves its stable identity and does not expose a draft token |
| UX-017 | Advanced-module administration MUST expose configuration and record states needed by each enabled module. | A form inbox requires forms.read_submissions separately from page editing |

The keyboard reorder procedure is: focus the selected outline item, activate its Move control, choose up/down or a destination position, confirm, and receive an announcement of its new position. Escape cancels the move. Focus remains on the moved item. Mouse drag is an alternative to this procedure. A module nested in a group cannot be moved into a location that violates its allowed-parent rules or creates excessive depth.

Autosave applies to drafts. A brief network loss retains unsaved changes in memory and offers a recoverable local draft only under the approved privacy policy. On reconnection the client compares revisions before resubmitting. It must not repeatedly replay a stale document over a newer server version. Navigation away with truly unsaved work offers save/retry, preserve locally where enabled, or deliberate discard.

## Access and module administration

Access entry supports the authentication methods selected in the security specification, invitations, recovery, session expiry, and administrative revocation. Profile settings include display name, preferred editing language, timezone, and accessible interface preferences. A user with no authorized brands sees a request-access explanation; a successful login must not land them in another brand by default. Data-record editors use their module schemas and preserve server-side scope and validation. Form submissions are operational records rather than editable page content, with independent read, export, and deletion permissions.

## Create and edit a page

1. Choose the brand and select Create page.
2. Enter a title, supported locales, and an optional starting template.
3. Select the initial footer mode; brand_default is the default for a full page.
4. Add modules and edit content, media, presentation, and actions.
5. Check mobile and desktop previews, including alternate language text.
6. Save the draft and resolve validation errors.
7. Open the publication review, inspect the exact revision and affected resources, and publish or schedule according to permissions.
8. Copy the direct link or embed snippet after a successful publication.

An incomplete draft is allowed. An incomplete public release is not. The editor may display placeholder artwork as an editing aid, but publication must either replace it with valid content or use an explicitly supported empty presentation. Placeholder financial amounts or invented winner records must never become default live data.

## Duplicate or copy between brands

Duplicating within a brand creates a new page identity, title, and draft. The dialog asks whether shared-module links remain linked or become independent copies. It does not create a second live page automatically.

Cross-brand copying requires destination access and creates a target-brand draft. Brand-inherited theme, support, Telegram, payment, and footer settings resolve to the target brand. Explicit source URLs are listed for review. An unresolved mandatory destination blocks publication. Shared references cannot cross brand boundaries unless a separately authorized workspace-shared capability has been implemented; the baseline uses independent target-brand copies.

Media may be copied into the target brand or referenced through a deliberately permitted shared-library mechanism. The user must not gain access to the source brand's media merely by guessing an asset identifier. Copying preserves provenance and does not change the original page or its audit history.

The new-brand wizard supports a blank brand or an authorized source brand as a starting point. It assigns a new brand identity and new public resource identities, then previews which theme tokens, templates, pages, media, and footer drafts will be copied. Staff assignments, integration credentials, domains, schedules, live publications, and form submissions are excluded from the baseline clone. Target destinations start unset or require explicit review of retained values. Setup cannot report Ready to publish until required links, domains, translations, and integration capabilities have been checked. A clone is a set of independent target-brand drafts, not a continuing synchronization relationship.

## Media and translation workflows

Uploading begins with a visible progress state, followed by validation and processing. The item becomes selectable only when its required variants are ready. The editor shows actual dimensions, recommended ratio, crop/focal point, and a mobile-specific alternative where supported. Processing failure identifies the failed operation and offers retry or replacement without duplicating the successful original upload.

Replace this occurrence changes one draft reference. Replace linked uses creates a shared replacement candidate and an affected-resource list. The operation does not mutate bytes behind existing versioned URLs. Publication selects the new variants while historical releases retain their previous references. Archive removes an item from routine pickers; deletion is allowed only after the retention and reference checks defined by the media policy.

Localized text is entered per enabled language. Translation status is Missing, Draft, or Complete, with an explicit fallback language where allowed. The same field structure applies across languages, but images, links, and ordering may be locale-specific when declared by the module schema. Preview must display the chosen locale, not the administrator's browser language by accident. Amharic text must be tested for wrapping, font support, and longer button labels.

## Roles and permission boundaries

The five default roles are Owner, Brand administrator, Editor, Publisher, and Viewer. The Reviewer persona uses Viewer permissions. Roles are permission bundles applied to workspace or brand scopes. A user may receive more than one approved brand role. Server checks use the resolved permissions and object scope, not the visible menu or a client-supplied brand identifier.

| Capability | Owner / brand administrator | Editor | Publisher | Viewer |
|---|---|---|---|---|
| Read authorized brand content and previews | Yes | Yes | Yes | Yes |
| Create/edit page and module drafts | Yes | Yes | No, unless also Editor | No |
| Upload and select media | Yes | Yes | No, unless also Editor | No |
| Edit shared footer drafts | Yes | Yes | No, unless also Editor | No |
| Publish, schedule, unpublish, rollback | Yes | No | Yes | No |
| Edit brand theme and destinations | Yes | No by default | No | No |
| Configure integration credentials | Yes, with explicit integration permission | No | No | No |
| Assign ordinary brand roles | Owner or authorized brand administrator | No | No | No |
| Create brands or grant administrator access | Owner | No | No | No |
| Manage workspace ownership and retention | Owner | No | No | No |
| View audit and authorized exports | Scoped permission | Own editing history | Publishing history | Read-only where granted |

| ID | Mandatory role rule | Acceptance evidence |
|---|---|---|
| ROLE-001 | Every read and mutation MUST enforce workspace and brand scope on the server. | Cross-brand access fails even when requested directly |
| ROLE-002 | Publishing MUST require release.publish independently of draft editing. | Editor can save but cannot invoke the publish endpoint |
| ROLE-003 | Role assignment MUST not allow self-escalation or granting a higher privilege than permitted. | An editor cannot grant Publisher; brand administrator cannot grant workspace ownership |
| ROLE-004 | Removing the final active owner MUST be prevented. | Owner transfer is completed before the old owner's access can be removed |
| ROLE-005 | Revoked membership MUST cease authorizing new actions and previews. | Revoked access fails on subsequent server requests |
| ROLE-006 | Audit records MUST identify actor, scope, operation, object revision, result, and time. | Publication and access changes are reconstructable without logging secrets |
| ROLE-007 | Disabled or hidden UI controls MUST not substitute for authorization. | Direct requests receive the same restriction as the interface |

## Archive, unpublish, and restoration

Archiving a page removes it from normal editorial lists but retains its history. If it is live, the workflow first presents the configured public withdrawal behavior and publishes that change. The default is an unavailable response for its standalone URL and a controlled empty/fallback state for its embed; the host page must remain usable. Restoration returns the editorial record as a draft and does not automatically republish it.

A footer or shared module with live consumers cannot be deleted. Staff must replace references, detach eligible consumers, or archive it from new selection while existing published references remain valid. Archiving a brand requires withdrawal of its live resources and a review of active schedules; it does not destroy retained content, media, or audit records.

## Screen states and acceptance scenarios

Loading uses a bounded progress indication, with an accessible status message. Empty states explain the next valid action. Permission-denied states avoid leaking unavailable object details. A disconnected integration shows its last known status and the supported fallback. A server failure supplies a safe diagnostic identifier and a retry action only when retry is appropriate. Optimistic-concurrency conflicts show that newer work exists and preserve the current user's unsaved changes.

Scenario UX-A01: an editor changes a button while another editor saves the same page. The stale save must conflict; neither user's version is silently lost. Scenario UX-A02: a keyboard-only user adds and reorders a module and previews it at 390 pixels. Scenario UX-A03: a cross-brand copy presents source-specific links and cannot publish unresolved mandatory actions. Scenario UX-A04: an uploaded image fails processing; the existing live page continues to use its prior version. Scenario UX-A05: revoking Publisher prevents both the publish button and a direct publish request. All scenario statuses begin NOT RUN.
