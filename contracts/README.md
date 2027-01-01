# Machine contracts and synthetic examples

Version 1.0, 21 December 2026. These files specify the proposed Modular CMS. They do not implement a server, establish an integration, publish a website or certify that the product is operational.

The contracts use JSON Schema Draft 2020-12 and OpenAPI 3.1. Every standalone schema is self-contained: its references resolve to its own definitions. Its illustrative cms.example schema identifier is an identifier, not a network dependency. The validator makes no network requests.

## Authoritative inputs and generated outputs

The module catalogue is authoritative for the 28 module type keys, 86 registered variants, content field names, defaults, limits and publication conditions. The generator derives typed nested content schemas from its 259 field definitions. The design-token file supplies the common color, typography, spacing, responsive and media defaults. OpenAPI supplies the administrative, publication, data-authoring and frame-protocol envelopes.

| File | Validates | Important boundary |
|---|---|---|
| module.schema.json | One complete module authoring document, including all 28 types | Intended publication input; external references are unresolved |
| page.schema.json | Page envelope, structural nodes, module content and shared references | The publisher must still resolve and authorize dependencies |
| page_draft.schema.json | Safe incomplete page drafts | Missing/null content is allowed; unknown shapes and unsafe types are rejected |
| footer.schema.json | Shared footer authoring document | Automatic footer mode is none; allowed footer-component policy is additional |
| frame_message.schema.json | All eight protocol message types and their payloads | Browser origin/source and session sequence validation are additional |
| public_manifest.schema.json | Public published page/module mapping | Does not expose management inventory or private approval metadata |
| release_manifest.schema.json | Private immutable release manifest with exact dependencies | Atomic activation and historical consistency need transaction tests |
| action_registry.schema.json | Published actions for a placement and release | Does not grant host-adapter permissions |
| destinations.schema.json | Versioned brand destination draft | Visitor changes require reviewed shared publication |
| brand_settings.schema.json | Versioned theme, locale and default-footer draft | Theme registration and resolved contrast still need validation |
| dataset_draft.schema.json | Typed manual leaderboard, result or agent dataset draft | Saving does not approve public display |
| dataset_snapshot.schema.json | Immutable approved dataset snapshot encoding | Approval and public projection are real server workflows |
| promo_personal.json, promo_ready.json, holidays.json | Words of the personal designs, the rounds in which ready designs were added, and the dates of holidays | Fixed files of the product, without any player |
| promo.schema.json | Settings of the Promo codes place, with promo_defaults.json as the start of every brand | Codes are rows of their own; a code that has not started never travels with these settings |
| form_definition_draft.schema.json | Versioned form-definition draft | Empty initial field sets are allowed before approval |
| form_definition.schema.json | Approved immutable form revision | Field policy, privacy review and consumer agreement remain mandatory |
| form_submission.schema.json | Public submission envelope and bounded values | Server validates values against the exact permitted form revision |
| template_draft.schema.json | Safe incomplete template authoring draft | Templates are copy sources, not visitor pages |
| template_version.schema.json | Immutable selectable template version | Copying creates fresh draft instances without continuing synchronization |
| page_create.schema.json | Creation from a document or a selected template | Exactly one source; explicit template version requires template ID |
| media_upload.schema.json | Declared format, usage and per-format byte limits | Declared bytes/MIME are untrusted until inspected |
| media_asset.schema.json | Processing state, immutable variant metadata and retirement | Object existence, decoded content and worker success are additional |

OpenAPI contains the route methods, authentication, request/response shapes, preconditions, status codes and error envelopes. Its generic page/module envelopes are specialized by the companion schemas. A route consumer must not treat the permissive OpenAPI content object alone as complete publication validation. No endpoint is claimed implemented by this documentation.

## Drafts, publication input and immutable output

A draft may have a missing headline, a null image or an empty incomplete collection. It must retain the seven required module envelope fields: id, kind, type_key, schema_version, renderer_version, variant and content. Stable repeatable record IDs/keys remain required even when other draft fields are incomplete. Unknown module keys, unknown variants, unsupported record fields, executable markup nodes and invalid bounded values are rejected.

Publication input requires all catalogue-required fields, correct non-null values, minimum collection sizes and conditional fields. An image hero requires an image; uploaded video requires an asset; map-list locations require coordinates and a provider configuration reference. Manual data modes require the relevant dataset or metric values. A QR variant enables QR, a dismissible announcement enables dismissal, and slider arrows cannot be disabled through content settings.

Both schemas are authoring contracts. A document that passes publication-input validation is not yet a published immutable revision. The publication service still checks permissions, scope, media readiness, approved data/form snapshots, delivery capabilities, references and graph constraints. It then freezes exact dependencies and builds the complete candidate release. Live delivery does not resolve drafts at request time.

Optional content fields may be omitted or null unless a conditional publication requirement makes them mandatory. Optional style properties may be omitted or cleared to null to inherit. Explicit zero spacing remains a real override. Common style, responsive, visibility, accessibility and data_source property names match the catalogue; unknown properties fail validation.

### Banner fields

M07, M14, M16 and M28 accept an optional `content.banner_mode` boolean and a localized `content.banner_kicker` of up to 80 characters. M14 also accepts `banner_description` up to 240 characters. M28 accepts `banner_helper` up to 80 characters. The text fields follow the same rules as other plain text. Existing modules keep their prior settings when these fields are absent.

Run `python3 scripts/sync-banner-fields.py` from the repository root to sync these fields across the standalone contracts. The CI register check verifies that each schema matches its draft or publication rules.

### Module typography

Each module can store a `style.typography` object keyed by text role. For example, `{"body":{"font_size":18},"heading":{"font_weight":700,"text_color":"#123456"}}` sets three properties while inheriting the others. Remove a property or role to restore its default. Page theme overrides do not accept this object.

The role and font choices come from `common_settings.style.typography` in `module_catalogue.json`. Sizes are integer CSS pixels from 10 through 96. Weights follow `typography.allowed_weights` in `design_tokens.json`. Each role accepts only `font_family`, `font_size`, `font_weight`, `font_style` and `text_color`. Run `python3 scripts/sync-typography.py` from the repository root after changing these inputs to update all embedded module schemas.

## Exact shared value encodings

Text is an object with a single `en` key. Content saved while Amharic was offered is reduced to English as it is read (`App\English`); stored drafts and releases are not rewritten.

Media references contain asset_id, kind, optional immutable variant_id, localized alt or explicit decorative status, and optional fit, ratio and focal_point. Focal coordinates range from zero to one. Images and icons require alternative text unless explicitly decorative. Publication resolves authoring references to ready immutable variants. A media_ref is never an arbitrary external URL. Icon references use either source=bundled with a registered key, or source=asset with a sanitized icon media reference.

The media processing enum is uploading, validating, processing, ready, rejected and failed. Uploaded is an event and quarantine is a storage zone. archived_at records retirement separately. Caption assets use the dedicated text/vtt workflow, have a proposed 1 MiB limit and do not have raster dimensions. Their actual syntax, cue text and timing must be checked by the processor.

Rich text is a locale map whose values are typed documents. A document has type=doc and a children array. Allowed blocks are paragraphs, headings at levels 2–4, ordered/bullet lists, and approved callouts. Text supports strong/emphasis marks. Links reference action_id; they do not carry executable code or arbitrary embedded markup. List items contain paragraphs. The x-max-total-text-chars-per-locale annotation records the catalogue's total-text limit; a normal JSON Schema validator does not execute that annotation. The server must count text across the complete document per locale.

| Action type | Payload fields | Additional rule |
|---|---|---|
| open_url | url | HTTPS plus configured destination policy, or a short link such as /en/promotions on the website that shows the page. `python3 scripts/sync-links.py` keeps the pattern of App\SiteLink in every schema |
| open_page | page_public_id, optional locale | Resolve a published stable page identity |
| brand_destination | destination_key | Resolve the approved published brand registry |
| telegram | username, optional start | Registered destination policy; no script |
| scroll_to | node_id | Existing allowed target inside the embed |
| open_dialog | node_id | Compatible dialog target inside the embed |
| download | asset_id, variant_id, optional filename | Approved immutable downloadable variant |
| host_action | capability, optional route_key | Requires adapter_key and the approved host capability |

Action IDs must resolve within the published document/brand action registry. Repeated shared-module instances need deterministic instance namespacing so references remain unambiguous. A frame submits only a known published action ID; it cannot supply a replacement URL or arbitrary JavaScript.

## Data, forms and templates

Dataset records have kind-specific closed schemas. Leaderboards use approved public aliases and scores. Results use public aliases or reviewed masked identifiers with event data. Agent directories use approved display/contact references, method keys and observed availability. Records are never an unrestricted provider response. Dataset approval freezes a reviewed snapshot, and a shared publication updates affected consumers atomically. Connectors use separately approved adapters and source policies; none is invented or provisioned by an example.

Form definitions own stable field keys and stable select-option keys. M26's fields array is a presentation override. Its field keys, types, requiredness, option count and option order must agree with the approved definition revision. Its localized options array contains labels in canonical option order. The renderer submits canonical option keys, never translated labels or array positions. The bound form example demonstrates this relationship. Structural changes belong to the form-definition editor and publication process. The form submission schema is only an outer envelope: field-specific validation, acceptance state, consent and rate limiting are server responsibilities.

Templates may deliberately contain incomplete placeholders that pass the draft schema. Saving a selectable template version does not create public artifacts or move the brand live-release pointer. Page creation captures the selected template version, assigns fresh occurrence IDs, remaps applicable references and creates an independent draft. Template edits do not update pages already copied from it.

## Synthetic example inventory

examples/manifest.json lists every JSON fixture and the schema it is expected to satisfy. The set contains one default fixture for each M01–M28 type, a bound-form example, complete page inputs, an intentionally incomplete page, all footer choices through the page examples, shared follow/pinned bindings, brand settings/destinations, public/private manifests, all eight action types, all eight message types, three dataset kinds, form definitions/submission, template copying and caption processing shapes.

All IDs, participants, scores, amounts, timestamps, assets, approvals, contacts, providers and domains are synthetic. A state named approved or ready demonstrates the state encoding; it is not evidence that anything was approved or processed. Asset IDs and .example endpoints are unprovisioned. Do not seed these fixtures into production as real content, winners, payment information or operating records.

The .html.txt installation snippets show the agreed mount and iframe shape. They are documentation, not a production loader implementation. The actual configured delivery origin, placement, CSP and host adapter must be provisioned and tested. The loader snippet references a future versioned endpoint. The plain iframe example has a fixed height and does not claim automatic resizing or whole-host actions.

## Rules deliberately outside JSON Schema

| Rule | Required implementation check |
|---|---|
| Authorization and scope | User, job, media, footer, dataset, form and template references belong to the authorized workspace/brand |
| Exact dependency resolution | Referenced IDs exist, are usable and resolve to approved immutable revisions |
| Graph size | Count at most 100 content modules after shared expansion; enforce maximum nesting depth three |
| Ownership and cycles | Nodes have one owner; IDs are stable/unique in scope; references cannot form cycles |
| M17 tabs | Immediate child IDs are assigned exactly once, initial_tab_id exists, and descendants exclude M17/M27/M28 |
| Array relationships | FAQ open IDs exist; comparison rows match column count; stable record/field/option keys are unique |
| Locales | Page locales are brand-enabled; default belongs to the set; required translations/fallbacks are complete |
| Media | Actual bytes/format, megapixels, duration, quarantine inspection, sanitized output and ready variants |
| Text and design | Aggregate rich-text length, approved links/fonts/icons, contrast, reading order and responsive layout |
| Time | Start precedes end, IANA timezone exists, source timestamps are honest and campaign expiry is evaluated correctly |
| Form bindings | Module overrides match the approved definition; submitted values use allowed keys and limits; form still accepts data |
| Safe public data | Manual approval and connector projection remove private/disallowed data; labels do not fabricate live status |
| Host trust | Exact normalized origin, event.source, channel, instance, direction, sequence and adapter capability checks |
| Navigation | Approved destinations, supported target context, popup behavior and iframe confinement |
| Publication | All artifacts ready, relevant concurrent changes reconciled, atomic pointer switch and idempotent outbox handling |
| Scheduling | Pinned input/live expectations, cancellation, late grace and fully expired page-campaign rejection |
| Retention and recovery | References protect historical bytes; deletion policies, restoration and measured propagation are exercised |

An evergreen page or footer may contain locally expired modules/items that render hidden or ended. This differs from activating a fully expired page campaign. A schema cannot determine either outcome from shape alone.

## Reproduce document validation

Run the scripts from this directory or provide their full paths. The generator uses Python and PyYAML. The validator also uses jsonschema with Draft 2020-12 support.

    python generate_contracts.py
    python validate_contracts.py

Generation replaces generated schemas, JSON examples and their manifest from the catalogue, tokens and OpenAPI inputs. It does not contact a server or publish content. The validation script checks schema syntax/local references, every listed fixture, selected required rejections, catalogue type coverage, the bound-form fixture's key ordering, and OpenAPI reference/operation/path/authentication consistency. It writes validation_report.json.

These are documentation checks. A full OpenAPI conformance tool, HTTP contract tests, browser/CSP tests, semantic validator tests, concurrent publication tests, integration approval and operational restoration tests remain implementation gates. Product acceptance statuses remain NOT RUN until those tests have implementation evidence. The report records its exact limited scope rather than treating valid JSON as a working CMS.
