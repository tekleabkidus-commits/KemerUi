# 14. Decisions, assumptions and external confirmations

## 14.1 Confirmed product requirements

The user requests an independent modular CMS with its own back office; new pages with their own embed links; uploadable images and icons; sliders and different module sizes/designs; complete mobile responsiveness; more than 15 module types; module content and color controls; a separate standard-footer editing page; and a per-page choice to attach that footer. The user wants Codex to build the system after receiving complete documentation.

This specification expands that request into 28 module families, a typed module registry, multiple brands, reusable content, publication history, preview and operational controls. Those additions are recommended professional defaults where the user did not prescribe a specific implementation. They are explicit so the future builder has a coherent design to follow.

## 14.2 Decision register

| ID | Decision | Reason and consequence |
|---|---|---|
| ADR-001 | Independent hosted CMS with a lightweight public renderer | Allows staff to edit content without changing the provider application; needs a hosted service and storage. |
| ADR-002 | Isolated iframe behind a small script loader is the default | Separates CSS and IDs from the host; host-wide dialogs and sticky overlays need an approved adapter. |
| ADR-003 | Laravel, React/TypeScript, PostgreSQL and S3-compatible storage | Fits the user's existing hosting direction and supports a structured visual editor; versions remain an implementation-time choice. |
| ADR-004 | Immutable brand release manifests with an atomic live pointer | Gives consistent footer/shared-content publication and reviewable rollback; requires explicit dependency and conflict management. |
| ADR-005 | Brand-default, selected and no-footer modes | Directly satisfies per-page attachment control while keeping one dedicated footer editor. |
| ADR-006 | Structured content and constrained styles | Makes validation, versioning, responsive controls and safe rendering predictable; arbitrary staff JavaScript is outside normal editing. |
| ADR-007 | English only. The owner removed the second language on 2026-12-26 | One language makes every page faster to write and publish. Texts keep their `en` key, so stored pages stay valid. Statements about Amharic in other specifications no longer apply. |
| ADR-008 | 20 core and 8 advanced modules, all in full scope | Supports useful staged delivery while retaining the user's broad module requirement. |
| ADR-009 | Stable public IDs independent of slug | Existing embed codes survive page renaming and new publications. |
| ADR-010 | Media references pinned at publication | Replacing an image does not silently alter old published versions or rollback results. |
| ADR-011 | Proposed limits and service objectives are measurable targets | Prevents design defaults from being mistaken for proven production capacity. |
| ADR-012 | Reference archives remain separate from new product code | Preserves evidence without importing old trackers, provider scripts or obsolete destinations. |

## 14.3 External confirmation register

These items do not prevent documentation or most development work. They must be resolved before the corresponding live integration or production acceptance. No value is invented on the user's behalf.

| ID | Confirmation needed | Owner / acceptance gate |
|---|---|---|
| EXT-01 | Target repository and organization; whether to create a new project or use an existing one | Product owner; before repository writes outside the provided workspace |
| EXT-02 | Final product name, brand assets, palettes, approved font licenses and content | Brand owner; before customer-facing publication |
| EXT-03 | Hosting account, production domain, storage/database/worker capacity and backup capabilities | Technical owner; before deployment |
| EXT-04 | Host builder accepts script tags or JavaScript-only code, provides a placement element and permits the required frame/script origins | Provider/technical owner; before embed acceptance |
| EXT-05 | Host SPA lifecycle and supported native-action integration contract | Provider/technical owner; before host dialog or account-dependent actions |
| EXT-06 | Distinct approved deposit, withdrawal, login, game, support and legal destinations | Product/provider owner; before relevant actions go live |
| EXT-07 | Approved API contracts and credentials for leaderboards, results, statistics, agents and locations | Data owners; before advanced live-data modules |
| EXT-08 | Privacy notices, retention policy, public data permission and optional analytics/consent requirements | Business/data owner; before forms or personal-data publication |
| EXT-09 | Initial traffic profile, availability expectation, storage volume and acceptable recovery objectives | Product/operations owner; before capacity and SLA acceptance |
| EXT-10 | Production publishing roles, review policy, staff invitations and incident contacts | Business owner; before staff onboarding |
| EXT-11 | Current supported dependency versions and browser support matrix | Engineering owner; B00 and release qualification |
| EXT-12 | Exact content rights and authenticity for promotions, winner/result data, payment logos and provider logos | Content owner; before their publication |

## 14.4 Proposed defaults and change control

Use 100 content modules per page after expanding linked content, a maximum nesting depth of three, a two-second idle autosave, and a 15-minute scheduled-publication lateness grace. Never activate a page campaign after its explicit expiry, even inside the grace period. Expired modules/items inside an otherwise valid evergreen page remain hidden or ended according to their visibility policy; they do not by themselves block a footer-only update. Raster upload default is 10 MiB/40 megapixels; SVG default is 256 KiB; video default is 100 MiB/300 seconds. The media specification defines exact accepted formats and processing behavior, including constrained WebVTT captions up to 1 MiB.

Public live-resolution cache lifetime is at most 60 seconds; immutable versioned artifacts may have a one-year cache lifetime subject to the documented emergency-disable model. Proposed recovery targets are RPO 15 minutes and RTO 4 hours. These figures are configurable engineering choices, not measured results or promises. The technical specification is the detailed source for retention and operational policy.

DEC-001: Any change to a common field, module ID, footer mode, publication semantic, access rule or message contract must update its schema, API description, examples, requirement mapping and tests together. Record the decision date, author, reason, affected scope and migration consequence. Preserve prior document versions and do not rewrite acceptance evidence to match a later design.

## 14.5 Explicit boundaries

The CMS manages and publishes presentation content. A betting engine, odds feed, settlement ledger, player wallet, payment gateway, customer authentication system, app-store release and regulatory approval are not supplied by the CMS. They can be linked or integrated only through their own authorized interfaces. This boundary keeps the project measurable while allowing the requested design and back-office control.

The wireframes are design specifications. The JSON examples are contract fixtures. The source archives are reference inputs. None is a deployed application. The full package aims to cover the agreed product comprehensively, while this register makes remaining external facts visible rather than pretending they are already known.
