# 15. Sources, glossary and document control

## 15.1 How to read the evidence

This is a design and implementation specification. User requirements come from this conversation. Observations about the captured Zplay homepage come from the supplied files and the extraction records. Browser, accessibility, API and platform mechanisms are supported by the official references below. Architecture choices, module limits, timing defaults, delivery stages and performance budgets are proposed product decisions, not facts established by those references.

Public sources were checked on 21 December 2026. Documentation pages can change. The implementation must record the actual supported software versions and test their compatibility before locking dependencies. The specification intentionally selects OpenAPI 3.1 and JSON Schema 2020-12 as contract formats; it does not claim either is the latest possible version.

## 15.2 Reference inputs

| ID | Source | Purpose |
|---|---|---|
| S01 | references/original_uploads/Zplay.bet_files.zip | First user-supplied saved homepage and related assets |
| S02 | references/original_uploads/Zplay.bet1.zip | Second user-supplied snapshot used for comparison |
| S03 | references/extracted_homepage/SOURCE_MAP.json and original_blocks/ | Exact extraction boundaries, byte counts and block hashes |
| S04 | references/extracted_homepage/README.txt, VALIDATION.json, EMBEDDED_ASSET_VALIDATION.json and ORIGINAL_LINKS.csv | Prior adaptation, recorded checks, integration limits and original destinations |
| S05 | references/prior_deliverables/ZplayBet_Homepage_Code.zip | Preserved prior deliverable, unchanged |

These inputs are included for traceability and design study. Their presence does not authorize loading every captured third-party script in the future CMS. Source checks can be repeated from the supplied bytes without making a live-platform claim.

## 15.3 Primary technical references

| ID | Official source | What it supports |
|---|---|---|
| R01 | [MDN Window.postMessage](https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage) | Exact target origins and sender/source validation for cross-window messages |
| R02 | [MDN CSP frame-ancestors](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors) | Controlling which ancestor origins may embed a page |
| R03 | [MDN CSP frame-src](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-src) | Host policy controlling permitted frame sources |
| R04 | [MDN ResizeObserver](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver) | Observing element-size changes for bounded embed resizing |
| R05 | [MDN CSS container queries](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Containment/Container_queries) | Layout based on the actual container rather than only viewport width |
| R06 | [Laravel Cloud application resources](https://laravel.com/cloud/app-resources) | Hosting resource categories and object-storage options |
| R07 | [Laravel Cloud deployment](https://laravel.com/cloud/deploy-a-laravel-app) | Application deployment concepts; actual account capabilities still require verification |
| R08 | [Laravel file storage](https://laravel.com/php/docs/filesystem) | Framework storage abstraction and filesystem integration |
| R09 | [Laravel validation](https://laravel.com/php/docs/validation) | Server validation mechanisms; the product still supplies its own rules |
| R10 | [Web Vitals](https://web.dev/articles/vitals) | LCP, INP and CLS guidance and the 75th-percentile evaluation convention |
| R11 | [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/) | Accessibility conformance requirements and success criteria |
| R12 | [W3C target size minimum](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum) | The AA target-size criterion and its exceptions; the product's 44-pixel preference is a stricter design default |
| R13 | [OWASP File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) | Defensive file-type, storage, size and processing controls |
| R14 | [OWASP SSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html) | Defensive restrictions for approved server-side connector destinations |
| R15 | [PostgreSQL explicit locking](https://www.postgresql.org/docs/current/explicit-locking.html) | Transactional locking mechanisms used by the proposed release-pointer design |
| R16 | [PostgreSQL constraints](https://www.postgresql.org/docs/current/ddl-constraints.html) | Relational integrity constraints and uniqueness rules |
| R17 | [RFC 9110 HTTP semantics](https://www.rfc-editor.org/rfc/rfc9110.html) | Conditional request and status-code semantics |
| R18 | [OpenAPI 3.1.1 specification](https://spec.openapis.org/oas/v3.1.1.html) | Structure of the included API description |
| R19 | [JSON Schema 2020-12](https://json-schema.org/draft/2020-12) | Structure and validation vocabulary of the content schemas |
| R20 | [Laravel queues](https://laravel.com/php/docs/master/queues) | Background job and after-commit concepts; use the selected stable-version documentation during implementation |

## 15.4 Glossary

| Term | Meaning in this project |
|---|---|
| Workspace | Top-level administrative ownership and access boundary |
| Brand | A configured visual/content identity within a workspace |
| Page | A stable public resource composed of ordered layout nodes and modules |
| Module | A registered content type with validated fields, variants and a renderer |
| Variant | A supported visual arrangement of one module type |
| Structural node | Section, row, columns, group, spacer or divider; not counted as a module family |
| Shared module | Reusable content whose following instances can update through reviewed publication |
| Independent copy | Content copied into a new independent draft without a continuing shared link |
| Footer definition | Separately edited shared footer content and settings |
| Draft | Mutable editorial work that is not publicly visible |
| Revision | Immutable captured content and dependency references |
| Release manifest | Complete immutable selection of published page/module artifacts for a brand |
| Live pointer | The transactional reference selecting the brand's active release |
| Publication | Validation, snapshotting, artifact construction and release activation |
| Pinned dependency | A specific historical revision retained instead of following current defaults |
| Destination | An approved managed action target such as a CMS page, HTTPS URL or host adapter |
| Placement | One configured page/module embed location and allowed host context |
| Renderer | Versioned software turning validated published data into the public interface |
| Preview grant | Expiring, revocable authorization to review a frozen unpublished snapshot |
| Tombstone | A public-resolution instruction that a resource is unavailable or disabled |
| ETag / If-Match | A resource version and HTTP precondition used to prevent stale writes |
| Outbox | Durable post-commit work records used to deliver retryable notifications/jobs |
| RPO | Maximum acceptable amount of data loss measured in time, subject to tested backup capability |
| RTO | Target time to restore the required service after an incident |
| NOT RUN | A specified product test without execution evidence yet |

## 15.5 Version and precedence

Version 1.0 is the initial complete specification for review and implementation. The decision baseline defines common invariants. The module catalogue and schemas define fields; the OpenAPI document defines request/response contracts; chapter requirements define behavior and acceptance. Any conflict must be reconciled across all affected artifacts before implementation is considered accepted.

The master Word and PDF contain the narrative specifications. Separate Markdown files remain the convenient source for Codex and change review. The design guide illustrates intended layouts. The validation report records checks performed on this package, and the requirements CSV tracks future implementation. The user can revise product priorities without losing the record of deferred scope.
