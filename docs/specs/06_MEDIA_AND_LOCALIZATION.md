# Media library and localization

Version 1.0. MED and LOC identifiers are acceptance requirements. Numeric limits below are proposed product defaults, not measured capacities or purchased service limits. Storage, rendering and moderation status must remain visible to administrators.

## Asset model and upload lifecycle

MED-001. Each upload MUST belong to a workspace and brand and have an asset ID independent of its filename. Store its original name, detected media type, byte size, dimensions, uploader, creation time, processing status, rights/attribution notes and available variants. Module content uses media references; publication resolves them to immutable variants. Asset IDs do not grant access across brands.

The lifecycle is uploading, validating, processing, ready, rejected or failed. A file is not publishable until ready. Interrupted uploads can be retried without duplicate records through an upload-session identifier. Processing jobs must be idempotent. A failed crop or conversion preserves the original upload and reports the failed step; the UI must not show a broken image as ready.

| Asset kind | Proposed upload limit | Additional validation |
|---|---|---|
| Raster image | 10 MiB | At most 40 megapixels after orientation; detected format and successful decode |
| SVG icon | 256 KiB | Sanitization or rasterization; external references and executable content removed |
| Video | 100 MiB | Up to 300 seconds; approved codec/container and successful metadata extraction |
| Caption track | 1 MiB | WebVTT text parsed as timed cues; valid ordering, permitted cue formatting and no executable content |
| Font | Administrator-managed only | Approved license, format and family metadata |

Allowed raster formats initially are JPEG, PNG, WebP and AVIF when the chosen processor supports them. Actual capabilities must be established in deployment preflight. Animated inputs require an explicit supported conversion policy; they must not be silently accepted as a static first frame. General document or executable uploads are outside this media library. An app-download module stores an approved destination; it does not turn the CMS into an unrestricted software-upload repository.

MED-002. Validation MUST use detected content and successful decoding rather than file extensions alone. Enforce byte, dimension, frame and processing-time limits. Normalize orientation, remove unnecessary EXIF/location metadata from public derivatives, and generate safe server-side filenames. Re-encoded public images must not contain hidden original metadata by default. Original source access is permission-controlled. The technical security specification governs upload isolation and parser maintenance.

## Image variants and editor controls

MED-003. The processing service MUST generate appropriate immutable widths from 320, 640, 960, 1440 and 1920 px without upscaling. It may skip sizes larger than the source. Preserve transparency when required. Delivery uses the smallest suitable variant for the displayed container and device density. A future codec must be introduced through a capability/version change rather than changing old publication URLs unpredictably.

The image picker displays thumbnail, name, dimensions, size, status and usage count. Search supports filename and tags. Folders are organizational metadata; moving an asset does not change references. Users can upload from the picker without leaving the current module. Upload progress must distinguish transferring bytes from processing the image.

Crop settings belong to the module's image usage unless the user explicitly creates a reusable named variant. Each usage stores fit mode, ratio, focal point, optional mobile asset, and localized alt text. A new crop generates or resolves a variant, not an overwrite of the original. The UI displays whether an edit changes only this use or every linked use.

MED-004. Icons can come from an approved bundled icon set or a sanitized uploaded asset. The icon picker exposes searchable labels and a preview on the module's resolved background. Decorative icons have no redundant accessible name. Standalone icon buttons require an explicit action label. The system must not accept arbitrary SVG markup directly into a public page; only processed assets or bundled icon definitions are rendered.

Video uploads require a poster image, localized title and captions when speech conveys information. Caption tracks are a narrowly approved media type: parse WebVTT, validate cue timing against the known media duration, reject arbitrary HTML/scripts or external-resource styling, and retain language metadata. Caption assets follow the same ownership and immutable-publication rules as images. A configured external video provider is a separate allowlisted integration. Public autoplay is off by default; muted decorative video requires a pause control and still-image fallback. The module must not start audible playback without visitor action. Videos load after deliberate engagement or an agreed lazy-loading rule, keeping the initial page payload bounded.

## Replacement, deletion and publication references

MED-005. Replace this occurrence and Replace linked uses MUST be separate actions. The first updates one draft's reference. The second creates a proposed shared replacement and lists affected drafts, published pages and shared components before publication. Replacing an asset never mutates bytes at a URL already referenced by an immutable published revision.

MED-006. The Used on panel MUST identify direct and indirect usage through footers, templates and shared modules. Assets referenced by a live release, retained revision or active preview cannot be physically removed through ordinary deletion. Deleting such an asset hides it from new selection and records a retirement request while preserving required bytes. Permanent reclamation is a privileged retention process after reference verification.

An asset copied between brands is a newly authorized reference or separate asset record according to storage policy. The destination brand must be able to publish it without inheriting another brand's private access. Duplicating a page must not transfer private unpublished media implicitly across workspace boundaries. The editor identifies missing media access before publication.

MED-007. Media delivery MUST use durable object storage and versioned public URLs; application container disks are not the source of truth. Private originals and drafts are served through authorized, expiring access. Public derivatives become accessible only when the publication policy permits them. The renderer must reserve image proportions while assets load and provide an appropriate alternative if delivery fails. A missing decorative image may be omitted; a missing image carrying essential content makes the page publication invalid unless an equivalent text alternative is supplied.

## Media acceptance examples

MED-008. Tests MUST demonstrate: a disguised non-image is rejected; an oversized image is rejected before excessive resource consumption; the original survives a failed variant job; focal crops are correct at two ratios; replacing one occurrence leaves other pages unchanged; shared replacement updates only the chosen dependency set; an image used by a rollback revision cannot disappear; and another brand cannot retrieve a private original by guessing its ID. Processing tests must use benign fixtures, not live customer files.

## Language model

Changed by [ADR-007](14_ASSUMPTIONS_AND_DECISIONS.md): the system is in English only. The rules below about other languages apply only if the owner adds one again.

LOC-001. English is the initial default locale and Amharic the initial additional locale. Each brand chooses its enabled locales and default; each page chooses which enabled locales it publishes. Localized strings use locale keys, for example en and am. Titles, body content, button labels, badges, captions, alt text, guide instructions, validation messages and footer text MUST support localization. IDs, destination keys and structural order are not translated.

LOC-002. A page defines its fallback policy explicitly. The initial options are require_complete and fallback_to_default. Under require_complete, missing required localized fields block publication of that locale. Under fallback_to_default, the editor shows exactly which fields will use the default language and publication records the resolved values. Empty and missing are distinguished: an intentionally empty optional subtitle does not unexpectedly become an English subtitle.

Templates may supply layout and sample field names but MUST NOT pretend to provide verified translations. Machine translation, if introduced, remains a draft aid requiring review. Source promotion terms and support instructions must not be rewritten by the renderer. Changing the default locale requires a validation report before publication.

LOC-003. Locale selection MUST be deterministic: an explicit supported locale on the placement/page takes precedence, followed by the configured page default. An approved host adapter may pass a supported locale. Browser preference may be an optional, documented rule; it must not override an explicit visitor choice. Unsupported locales resolve according to a visible fallback policy, without inventing routes or emitting private draft translations.

## Localization design and data formatting

LOC-004. The editor MUST preview each locale with text expansion and the same responsive widths as the normal design checks. Mixed English/Amharic text, numerals, punctuation and currency must remain readable. A font that lacks Ethiopic glyphs cannot be the only configured font. Do not place essential editable text permanently inside uploaded artwork unless an equivalent localized text field exists.

Structured values remain independent from display labels. Currency stores ISO currency code and a validated decimal amount where an amount is genuinely part of content. The CMS must not compute customer wallet values. Dates and instants store UTC; the editor displays them with an IANA timezone, initially Africa/Addis_Ababa. Relative phrases such as Ends tomorrow are derived from an actual instant and locale, never hardcoded into a countdown.

LOC-005. User-visible forms, loading notices, empty states, validation errors, data freshness labels and expired-campaign messages need localization too. A half-translated error screen is not complete localization. External connector responses should map codes to approved localized labels and keep raw diagnostic text in the back office.

LOC-006. Acceptance includes switching between en and am without losing draft edits, blocking incomplete required translations under require_complete, showing default-language fallback in preview, maintaining layout for expanded Amharic text, retaining proper image alternatives, and preserving timezone interpretation during scheduled publication and rollback. Translation acceptance requires a competent language review; the documentation does not certify supplied promotional translations.
