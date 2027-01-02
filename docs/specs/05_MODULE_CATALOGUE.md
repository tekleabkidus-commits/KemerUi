# Module catalogue and acceptance contract

Version 1.0. The full requested product contains **28 content module families**, with distinct variants and editing controls. M01–M20 form the Core release and M21–M28 the Advanced release. All remain in scope. Structural tools such as section, row, columns, group, spacer and divider are separate. This is a specification; no implementation acceptance has been run.

## Common module contract

MOD-C01. A module node uses `id`, `kind: module`, `type_key`, `schema_version`, `renderer_version`, `variant`, `content`, `style`, `responsive`, `visibility`, `actions`, `accessibility` and optional `data_source`. M17 alone may add `children`, its owned child-node definitions. Shared references use the separate `shared_module` node shape defined in the canonical page schema. IDs must remain stable through reordering, translation and variant changes.

MOD-C02. Brand > Page > Module determines effective design. Unset means inherit, while zero remains an intentional override. Common style fields are `background_color`, `text_color`, `accent_color`, `border_color`, `font_family`, `font_size`, `font_weight`, `line_height`, `icon_size`, `padding`, `gap`, `radius`, `shadow`, `max_width`, `min_height` and `density`. Registered fonts, approved color formats and the safe ranges in the design chapter apply. Icon size ranges from 16–96 CSS px without reducing its enclosing action target. Density is compact, regular or spacious. A visual variant changes presentation without deleting content, IDs, translations or actions.

Responsive bands are `mobile`, `tablet` and `desktop`, each optionally overriding `columns`, `item_width`, `gap`, `padding`, `alignment`, `stacking`, `image_ratio`, `crop_position` and `visible`. The space decides how many cards stand beside each other: `desktop_columns`, `mobile_columns` and a `columns` override on a module are accepted from older content and have no effect. Layout follows actual container width. Text always has natural height. Visibility contains `enabled`, `locales`, `devices`, `starts_at`, `ends_at` and `expiry_behavior` (hide or message). Enabled defaults true, devices include all bands, and expiry defaults to hide. A message behavior requires an appropriate localized expired message from the module or common renderer dictionary. Accessibility settings are `label`, `heading_level` and `description`; all user-facing names are localized.

MOD-C03. An `action_ref` is a stable key resolved through node actions or approved brand destinations at publication. It supports the contract’s permitted navigation, guide/dialog or approved adapter behavior. It is never raw JavaScript. Missing required actions prevent publication. Buttons such as Deposit, Withdraw or Play are destination controls; financial transactions, game sessions and account operations remain responsibilities of the connected platform. Public controls must not claim success when an adapter is absent.

MOD-C04. Data modules M21–M24 use `data_source.mode` (manual or connector), `connector_id` when connector mode is selected, `max_stale_seconds`, `refresh_seconds` and `failure_mode` (hide, stale_labelled or message). Proposed defaults are manual, 300 seconds maximum staleness, 60 seconds refresh and message on failure. Proposed refresh range is 30–3600 seconds; staleness range is 0–86400. Connector quotas may require stricter settings. M21/M22/M24 select manual data through `content.dataset_id`; M23 stores manual metric values and observation times. Source observation time must not be replaced by a later fetch timestamp. Public data contains only an approved server-side projection.

MOD-C05. The tables below specify exact content-field names. Required means required **at publication**, allowing incomplete saved drafts with visible validation errors. A null default means no invented content. Array defaults are empty authoring placeholders and must satisfy their minimum size before publishing. Strings are localized unless explicitly marked string. Limits apply per language; rich-text limits count visible text. Conditional requirements are written explicitly. Optional content may be absent or null. Booleans and enum defaults are proposed authoring choices, not facts about a brand.

### Shared field types

| Type | Contract |
|---|---|
| `localized_string` | An object keyed by enabled locale, such as en and am, containing plain text. Null means unset; an empty string is an intentional empty value, subject to required-field rules. Max characters applies per locale. |
| `media_ref` | A brand-scoped asset reference with usage crop/fit/focal settings and localized alt or explicit decorative status. Publication freezes immutable processed variants; no arbitrary external URL is accepted as an uploaded asset. |
| `icon_ref` | An approved bundled icon key or ready sanitized brand-scoped icon asset reference. A visible label or explicit accessible name is required for standalone controls. |
| `action_ref` | Stable action key resolving to the node actions collection or an approved brand destination. Publication freezes the resolved destination/adapter contract; it is not executable script. |
| `node_ref` | An allowed node ID in the same page graph; the resolver checks ownership, type compatibility and absence of cycles. |
| `node_ref_array` | An ordered array of unique immediate child node IDs. For M17, IDs refer to its owned node.children and each child belongs to exactly one tab. |
| `rich_text_doc` | A structured document allowing paragraphs, approved headings, lists, emphasis, strong text and approved links/callouts. No arbitrary HTML, CSS, scripts or iframe markup. |
| `timestamp` | An ISO 8601 instant including offset, normalized to UTC storage. The displayed/editing zone is a separate IANA timezone. |
| `timezone_id` | A validated IANA timezone ID, not a raw numeric offset substituted for a region. |
| `decimal_string` | A validated nonnegative decimal string, normally at most two fraction digits; a dataset may define a documented alternate precision. Never use binary floating point to calculate financial amounts. |
| `currency_code` | An approved ISO 4217 currency code. ETB is a proposed editable authoring default, not an assumption that every brand uses it. |
| `dataset_ref` | A brand-scoped approved manual dataset reference with immutable publication snapshot, typed rows and a reviewed public projection. |
| `locale_asset_map` | A map from enabled locale codes to approved caption assets; caption validation belongs to the video integration, not general unrestricted file upload. |
| `localized_string_array` | An ordered array of localized_string values. Per-item limits apply to each language string. |
| `string_array` | An array of unique strings unless the field explicitly allows duplicates. |

### Module index

| ID | Module | Release | Variants |
|---|---|---|---|
| M01 | Hero banner | Core | Image Overlay, Image Left, Image Right, Image Only, Text Only |
| M02 | Banner slider | Core | Full Bleed, Rounded, Split |
| M03 | Product and icon navigation | Core | Rail, Grid, Pill, Slim bar, Tickets |
| M04 | Promotion collection | Core | Cards Grid, Cards Carousel, Compact List |
| M05 | Tournament showcase | Core | Prize Hero, Compact Card, Tier List |
| M06 | Game or provider showcase | Core | Art Grid, Horizontal Rail, Provider Logos |
| M07 | Deposit and withdrawal action panel | Core | Two Buttons, Stacked, Compact Strip |
| M08 | Step-by-step guide | Core | Vertical, Cards, Compact |
| M09 | FAQ accordion | Core | Single Open, Multiple Open, Grouped |
| M10 | Text and editorial section | Core | Plain, Callout, Split |
| M11 | Image gallery | Core | Grid, Masonry, Carousel |
| M12 | Video section | Core | Player, Split, Poster |
| M13 | Announcement strip or ticker | Core | Static, Ticker, Dismissible |
| M14 | Countdown campaign | Core | Digits, Inline, Card |
| M15 | Support/contact panel | Core | Large Card, Compact, Channel Grid |
| M16 | Telegram and social strip | Core | Single Strip, Chips, Cards |
| M17 | Tabbed content | Core | Underline, Pills, Vertical |
| M18 | Comparison or benefits table | Core | Table, Cards, Benefits |
| M19 | App/download card | Core | Split, Compact, Qr |
| M20 | Legal and responsible-gaming section | Core | Compact, Full, Links |
| M21 | Leaderboard | Advanced | Table, Podium, Cards |
| M22 | Results or winners list | Advanced | List, Cards, Table |
| M23 | Statistics panel | Advanced | Tiles, Strip, Large |
| M24 | Agent directory | Advanced | Cards, List, Featured |
| M25 | Shop/location directory | Advanced | Cards, List, Map List |
| M26 | Contact or feedback form | Advanced | Stacked, Two Column, Compact |
| M27 | Popup or drawer campaign | Advanced | Modal, Bottom Sheet, Side Drawer |
| M28 | Sticky action bar | Advanced | Bottom, Top, Floating |

## M01 Hero banner

**MOD-001 · `hero` · Core.** Lead a page with one clear campaign, proposition or navigation destination.

**Variants:** `image_overlay`, `image_left`, `image_right`, `image_only`, `text_only`. Default: `image_overlay`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `headline` | `localized_string` | Required | max chars 100; default unset |
| `body` | `localized_string` | Optional | max chars 500; default unset |
| `image` | `media_ref` | Optional; required when variant != 'text_only' | media kind image; default unset |
| `mobile_image` | `media_ref` | Optional | media kind image; default unset |
| `badge` | `localized_string` | Optional | max chars 24; default unset |
| `buttons` | `array` | Required | min items 0; max items 2; default [] (draft) |
| `buttons[].id` | `string` | Required | max chars 64; pattern ^[A-Za-z0-9_-]+$; default unset |
| `buttons[].label` | `localized_string` | Required | max chars 40; default unset |
| `buttons[].action` | `action_ref` | Required | default unset |
| `buttons[].treatment` | `enum` | Required | one of primary, secondary, text; default primary |
| `overlay_opacity` | `number` | Required | min 0; max 0.85; default 0.35 |

**Responsive behavior.** Desktop split variants use two columns; mobile stacks image and copy in configured reading order. Overlay copy retains padding, natural height and a contrast treatment. Image-only still exposes the accessible headline.

**Empty, error and expired states.** Empty required copy or missing essential artwork blocks publication. Optional images may use a text variant. Expired campaigns follow common visibility settings and leave no empty fixed-height slot.

**Publication rules.** Require headline in publishable locales, ready artwork for image variants, descriptive alt text unless decorative, and a resolved destination for every button. Do not encode essential terms only in artwork.

**Accessibility.** Use a semantic heading, real links/buttons and visible focus. Decorative art has empty alt; meaningful art has localized alt independent of the headline.

**Actions and dependencies.** Resolved brand theme, media references and approved destinations where used.

**Acceptance cases — all NOT RUN:**

- AT-M01-01: Switch between all variants without losing content or actions.
- AT-M01-02: At 320 px long Amharic copy grows naturally and focal crops remain usable.
- AT-M01-03: A button with an unresolved destination blocks publication.

## M02 Banner slider

**MOD-002 · `banner_slider` · Core.** Display several editorial banners within a stable, manually navigable carousel.

**Variants:** `full_bleed`, `rounded`, `split`. Default: `full_bleed`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `slides` | `array` | Required | min items 1; max items 10; default [] (draft) |
| `slides[].id` | `string` | Required | max chars 64; pattern ^[A-Za-z0-9_-]+$; default unset |
| `slides[].image` | `media_ref` | Required | media kind image; default unset |
| `slides[].mobile_image` | `media_ref` | Optional | media kind image; default unset |
| `slides[].headline` | `localized_string` | Optional | max chars 100; default unset |
| `slides[].body` | `localized_string` | Optional | max chars 300; default unset |
| `slides[].buttons` | `array` | Required | min items 0; max items 2; default [] (draft) |
| `slides[].buttons[].id` | `string` | Required | max chars 64; pattern ^[A-Za-z0-9_-]+$; default unset |
| `slides[].buttons[].label` | `localized_string` | Required | max chars 40; default unset |
| `slides[].buttons[].action` | `action_ref` | Required | default unset |
| `slides[].buttons[].treatment` | `enum` | Required | one of primary, secondary, text; default primary |
| `slides[].starts_at` | `timestamp` | Optional | default unset |
| `slides[].ends_at` | `timestamp` | Optional | default unset |
| `autoplay` | `boolean` | Required | default false |
| `interval_ms` | `integer` | Required | min 5000; max 20000; default 6000 |
| `transition` | `enum` | Required | one of slide, fade; default slide |
| `transition_ms` | `integer` | Required | min 0; max 600; default 180 |
| `show_arrows` | `boolean` | Required | const True; default true |
| `show_dots` | `boolean` | Required | default true |

**Responsive behavior.** Slides fill their container; split variants stack on mobile. Reserve artwork aspect ratio, allow text growth, and constrain swipe handling to the carousel rather than blocking page scroll.

**Empty, error and expired states.** One valid slide renders without redundant controls. Zero valid slides is hidden publicly and flagged in the editor. Failed optional artwork uses its text equivalent; expired slides are omitted.

**Publication rules.** Slides require unique stable IDs, ready media and ordered optional start/end instants. show_arrows MUST remain true: previous/next controls are mandatory whenever more than one eligible slide exists; dots remain optional. A single slide may suppress redundant controls. Autoplay requires a visible pause control and minimum five-second interval. Preserve current slide identity across nonstructural content refreshes.

**Accessibility.** Give controls explicit previous/next labels and slide position names. Pause on focus/hover and reduced motion; do not move keyboard focus when slides change. Hidden slides must not retain focusable controls.

**Actions and dependencies.** Resolved brand theme, media references and approved destinations where used.

**Acceptance cases — all NOT RUN:**

- AT-M02-01: Keyboard users reach every slide without a swipe; publication rejects show_arrows=false.
- AT-M02-02: Reduced motion disables automatic motion and shows a stable first slide.
- AT-M02-03: Removing an expired slide keeps the active surviving slide and correct dots.

## M03 Product and icon navigation

**MOD-003 · `icon_navigation` · Core.** Offer compact links to products, pages or guides using recognizable icons and labels.

**Variants:** `rail`, `grid`, `pill`. Default: `rail`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `items` | `array` | Required | min items 1; max items 24; default [] (draft) |
| `items[].id` | `string` | Required | max chars 64; pattern ^[A-Za-z0-9_-]+$; default unset |
| `items[].label` | `localized_string` | Required | max chars 40; default unset |
| `items[].icon` | `icon_ref` | Required | default unset |
| `items[].action` | `action_ref` | Required | default unset |
| `items[].badge` | `localized_string` | Optional | max chars 16; default unset |
| `items[].highlight` | `boolean` | Required | default false |
| `desktop_columns` | `integer` | Required | min 2; max 12; default 8 |
| `mobile_columns` | `integer` | Required | min 2; max 6; default 4 |

**Responsive behavior.** Grid wraps into configured columns; rail uses a labelled horizontal scroll region on small containers. Labels wrap without shrinking below the type minimum; pills grow to their text.

**Empty, error and expired states.** Unconfigured items block publication; individually disabled items disappear and remaining items reflow. Empty navigation is hidden publicly with an editor warning.

**Publication rules.** Every item has a unique ID, visible label and approved destination. A badge is editorial text, not a computed account balance. Navigation must not imply that the CMS supplies authentication.

**Accessibility.** Use navigation semantics, visible labels and focus that scrolls hidden rail items into view. Decorative icons do not repeat the visible label; highlight must not rely only on color.

**Actions and dependencies.** Resolved brand theme, media references and approved destinations where used.

**Acceptance cases — all NOT RUN:**

- AT-M03-01: A 20-item rail is keyboard reachable at 320 px.
- AT-M03-02: Changing a brand destination updates the next immutable release only.
- AT-M03-03: Long labels wrap without overlapping adjacent hit targets.

## M04 Promotion collection

**MOD-004 · `promotion_collection` · Core.** Collect time-limited promotions with independent copy, art, schedules and destinations.

**Variants:** `cards_grid`, `cards_carousel`, `compact_list`. Default: `cards_grid`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `heading` | `localized_string` | Optional | max chars 80; default unset |
| `items` | `array` | Required | min items 1; max items 30; default [] (draft) |
| `items[].id` | `string` | Required | max chars 64; pattern ^[A-Za-z0-9_-]+$; default unset |
| `items[].title` | `localized_string` | Required | max chars 100; default unset |
| `items[].summary` | `localized_string` | Optional | max chars 300; default unset |
| `items[].image` | `media_ref` | Optional | media kind image; default unset |
| `items[].badge` | `localized_string` | Optional | max chars 24; default unset |
| `items[].action` | `action_ref` | Required | default unset |
| `items[].starts_at` | `timestamp` | Optional | default unset |
| `items[].ends_at` | `timestamp` | Optional | default unset |
| `desktop_columns` | `integer` | Required | min 1; max 6; default 3 |
| `mobile_columns` | `integer` | Required | min 1; max 2; default 1 |
| `show_all_action` | `action_ref` | Optional | default unset |

**Responsive behavior.** Cards use responsive columns and a common image ratio while allowing natural text heights. Mobile carousels retain manual controls; compact lists stack art beside or above text as space permits.

**Empty, error and expired states.** Future items remain unpublished to visitors until eligible; expired items disappear or use a configured ended state. No active items hides the collection. Failed optional artwork leaves readable text.

**Publication rules.** Validate date ordering, per-item destinations, unique IDs and localized titles. Do not infer eligibility or promotional terms from a decorative badge. Common schedule evaluation uses actual instants.

**Accessibility.** Each card has one clear primary link; secondary links must not be nested inside it. Announce dates in readable text and provide access beyond swipe gestures.

**Actions and dependencies.** Resolved brand theme, media references and approved destinations where used.

**Acceptance cases — all NOT RUN:**

- AT-M04-01: A schedule boundary removes an item without a blank card.
- AT-M04-02: Grid-to-carousel changes retain every item ID and action.
- AT-M04-03: Cards remain readable at 200 percent text scaling.

## M05 Tournament showcase

**MOD-005 · `tournament_showcase` · Core.** Present tournament information and editorial prize tiers with a link to the actual service.

**Variants:** `prize_hero`, `compact_card`, `tier_list`. Default: `prize_hero`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `title` | `localized_string` | Required | max chars 100; default unset |
| `description` | `localized_string` | Optional | max chars 500; default unset |
| `image` | `media_ref` | Optional | media kind image; default unset |
| `prizes` | `array` | Required | min items 1; max items 10; default [] (draft) |
| `prizes[].id` | `string` | Required | max chars 64; pattern ^[A-Za-z0-9_-]+$; default unset |
| `prizes[].label` | `localized_string` | Required | max chars 60; default unset |
| `prizes[].amount` | `decimal_string` | Required | default unset |
| `prizes[].currency` | `currency_code` | Required | default ETB |
| `starts_at` | `timestamp` | Optional | default unset |
| `ends_at` | `timestamp` | Optional | default unset |
| `action` | `action_ref` | Required | default unset |
| `terms` | `localized_string` | Optional | max chars 1000; default unset |

**Responsive behavior.** Desktop may emphasize the lead prize and artwork. Mobile stacks tiers, titles and action; long currency labels wrap. Images reserve ratio but never impose a maximum on text.

**Empty, error and expired states.** No valid prize/title blocks publication. Ended campaigns show an explicit ended message or hide under common visibility. Data is editorial unless a separately approved source is configured.

**Publication rules.** Amounts must be nonnegative decimal strings with currency codes; start precedes end. Require destination and clear terms where eligibility restrictions apply. Do not label an edited prize as a live jackpot.

**Accessibility.** Present prizes as text with currency, not images alone. Decorative animation must have a static equivalent and reduced-motion behavior; headings describe the tournament.

**Actions and dependencies.** Resolved brand theme, media references and approved destinations where used.

**Acceptance cases — all NOT RUN:**

- AT-M05-01: A long prize amount and Amharic label fit at 320 px.
- AT-M05-02: An end before a start fails validation.
- AT-M05-03: Static prize values never appear as automatically verified live totals.

## M06 Game or provider showcase

**MOD-006 · `game_showcase` · Core.** Display approved artwork or provider logos linked to configured host destinations.

**Variants:** `art_grid`, `horizontal_rail`, `provider_logos`. Default: `art_grid`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `heading` | `localized_string` | Optional | max chars 80; default unset |
| `items` | `array` | Required | min items 1; max items 60; default [] (draft) |
| `items[].id` | `string` | Required | max chars 64; pattern ^[A-Za-z0-9_-]+$; default unset |
| `items[].title` | `localized_string` | Required | max chars 80; default unset |
| `items[].image` | `media_ref` | Required | media kind image; default unset |
| `items[].provider` | `localized_string` | Optional | max chars 60; default unset |
| `items[].badge` | `localized_string` | Optional | max chars 20; default unset |
| `items[].action` | `action_ref` | Required | default unset |
| `desktop_columns` | `integer` | Required | min 1; max 8; default 5 |
| `mobile_columns` | `integer` | Required | min 1; max 3; default 2 |

**Responsive behavior.** Art grids use a selected ratio and natural captions; provider logos use contain fitting. Horizontal rails remain usable by buttons and keyboard. Mobile columns obey minimum touch-target spacing.

**Empty, error and expired states.** Unavailable destinations are disabled with a reason or omitted according to a recorded policy. Missing essential art blocks publication. Empty collections hide; no fabricated game availability is displayed.

**Publication rules.** Validate title, ready licensed artwork, unique IDs and destination per item. Launching a game or account flow requires an approved destination or adapter; CMS content cannot manufacture a session token.

**Accessibility.** Give artwork links meaningful names, avoid duplicate spoken provider text, and keep focus visible across scrolling rails. Badges require text equivalents.

**Actions and dependencies.** Resolved brand theme, media references and approved destinations where used.

**Acceptance cases — all NOT RUN:**

- AT-M06-01: Provider logos preserve their proportions in every band.
- AT-M06-02: Keyboard navigation reveals offscreen rail items.
- AT-M06-03: A missing game destination cannot produce a working-looking launch button.

## M07 Deposit and withdrawal action panel

**MOD-007 · `payment_actions` · Core.** Expose configured deposit, withdrawal or help destinations without implementing a wallet.

**Variants:** `two_buttons`, `stacked`, `compact_strip`. Default: `two_buttons`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `heading` | `localized_string` | Optional | max chars 80; default unset |
| `actions_list` | `array` | Required | min items 1; max items 4; default [] (draft) |
| `actions_list[].id` | `string` | Required | max chars 64; pattern ^[A-Za-z0-9_-]+$; default unset |
| `actions_list[].label` | `localized_string` | Required | max chars 40; default unset |
| `actions_list[].icon` | `icon_ref` | Optional | default unset |
| `actions_list[].action` | `action_ref` | Required | default unset |
| `actions_list[].guide_module_id` | `node_ref` | Optional | default unset |
| `actions_list[].emphasis` | `enum` | Required | one of primary, secondary; default primary |
| `supporting_text` | `localized_string` | Optional | max chars 240; default unset |

**Responsive behavior.** Two-button desktop layouts become stacked or equal-width mobile buttons according to available text width. Compact strips wrap; action labels must not be ellipsized to ambiguity.

**Empty, error and expired states.** Missing primary destinations block publication. Optional help links disappear if intentionally unset. Adapter unavailability displays an honest unavailable state rather than a successful payment message.

**Publication rules.** Deposit and withdrawal destinations are independent references. Guide references must exist in the same allowed page/module graph. No collection of passwords, payment credentials or account balances in this module.

**Accessibility.** Actions and separate How it works links use distinct controls, never nested buttons. Labels describe the destination and keyboard focus remains visible.

**Actions and dependencies.** Approved brand destinations; optional approved host adapter and M08 guide references. Financial execution remains with the connected service.

**Acceptance cases — all NOT RUN:**

- AT-M07-01: Deposit and withdrawal resolve to their separate configured routes.
- AT-M07-02: A guide opens with correct focus and returns to its triggering control.
- AT-M07-03: An unavailable adapter does not claim a transaction succeeded.

## M08 Step-by-step guide

**MOD-008 · `step_guide` · Core.** Explain a procedure through ordered, editable steps, screenshots and optional actions.

**Variants:** `vertical`, `cards`, `compact`. Default: `vertical`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `title` | `localized_string` | Required | max chars 100; default unset |
| `intro` | `localized_string` | Optional | max chars 400; default unset |
| `steps` | `array` | Required | min items 1; max items 12; default [] (draft) |
| `steps[].id` | `string` | Required | max chars 64; pattern ^[A-Za-z0-9_-]+$; default unset |
| `steps[].title` | `localized_string` | Required | max chars 100; default unset |
| `steps[].body` | `rich_text_doc` | Required | max text chars 10000; default unset |
| `steps[].image` | `media_ref` | Optional | media kind image; default unset |
| `steps[].action` | `action_ref` | Optional | default unset |
| `buttons` | `array` | Required | min items 0; max items 2; default [] (draft) |
| `buttons[].id` | `string` | Required | max chars 64; pattern ^[A-Za-z0-9_-]+$; default unset |
| `buttons[].label` | `localized_string` | Required | max chars 40; default unset |
| `buttons[].action` | `action_ref` | Required | default unset |
| `buttons[].treatment` | `enum` | Required | one of primary, secondary, text; default primary |

**Responsive behavior.** Desktop card guides may use columns; mobile returns to a single readable sequence. Screenshots have zoom or readable alternatives when needed. Step bodies grow naturally.

**Empty, error and expired states.** An empty guide cannot publish. Failed optional screenshots keep the written instructions. Expired instructions must be withdrawn or visibly replaced, never silently left as current.

**Publication rules.** Require unique step IDs, titles and meaningful rich-text bodies. Step numbers are derived from order. Screenshots must not expose real credentials or personal account information.

**Accessibility.** Use an ordered list or equivalent semantic sequence. Screenshots receive useful alt text; links remain distinguishable. If presented inside a dialog, apply dialog focus requirements.

**Actions and dependencies.** Resolved brand theme, media references and approved destinations where used.

**Acceptance cases — all NOT RUN:**

- AT-M08-01: Reordering steps updates numbering without losing IDs or content.
- AT-M08-02: Amharic instructions remain readable at 200 percent zoom.
- AT-M08-03: Removing an optional image does not remove its step body.

## M09 FAQ accordion

**MOD-009 · `faq` · Core.** Answer repeated questions through compact expandable content.

**Variants:** `single_open`, `multiple_open`, `grouped`. Default: `single_open`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `heading` | `localized_string` | Optional | max chars 80; default unset |
| `items` | `array` | Required | min items 1; max items 50; default [] (draft) |
| `items[].id` | `string` | Required | max chars 64; pattern ^[A-Za-z0-9_-]+$; default unset |
| `items[].question` | `localized_string` | Required | max chars 180; default unset |
| `items[].answer` | `rich_text_doc` | Required | max text chars 10000; default unset |
| `items[].group` | `localized_string` | Optional | max chars 60; default unset |
| `initially_open_ids` | `string_array` | Required | max items 10; default [] (draft) |

**Responsive behavior.** The accordion uses full available width in every band, wrapping question text and expanding answer height. Grouped headings remain outside disclosure controls.

**Empty, error and expired states.** No valid items hides the module. Empty questions/answers block publication. Removed initially-open IDs are rejected in drafts before publication rather than silently targeting another item.

**Publication rules.** All initially-open IDs must exist; single-open allows at most one. Rich text uses the allowed schema. Item IDs stay stable through reordering.

**Accessibility.** Disclosure buttons expose expanded state and control IDs. Enter/Space toggle; tab order follows visual reading order. Collapsed content must not retain focusable descendants.

**Actions and dependencies.** Resolved brand theme, media references and approved destinations where used.

**Acceptance cases — all NOT RUN:**

- AT-M09-01: Keyboard toggling updates expanded state and iframe height.
- AT-M09-02: Single-open rejects two initially-open IDs.
- AT-M09-03: Long answer links remain reachable after expansion.

## M10 Text and editorial section

**MOD-010 · `rich_text` · Core.** Provide readable editorial text, instructions and short structured callouts.

**Variants:** `plain`, `callout`, `split`. Default: `plain`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `heading` | `localized_string` | Optional | max chars 120; default unset |
| `body` | `rich_text_doc` | Required | max text chars 20000; default unset |
| `icon` | `icon_ref` | Optional | default unset |
| `tone` | `enum` | Required | one of neutral, information, success, warning; default neutral |

**Responsive behavior.** Text uses a readable line measure and natural height. Split layouts collapse to a single column; unbroken URLs wrap. Mobile typography follows the brand scale without tiny fitted text.

**Empty, error and expired states.** Empty required body blocks publication. Unsupported pasted nodes are rejected or safely converted with an editor notice. Expired content follows common visibility rules.

**Publication rules.** Allow paragraphs, approved headings, lists, emphasis, strong text and approved links/callouts. No raw scripts, arbitrary HTML, inline event handlers, style tags or embedded iframes.

**Accessibility.** Maintain logical headings, list semantics and underlined or otherwise distinguishable links. Tone colors must not be the only indication of a warning.

**Actions and dependencies.** Resolved brand theme, media references and approved destinations where used.

**Acceptance cases — all NOT RUN:**

- AT-M10-01: Pasted unsupported markup is removed or rejected safely.
- AT-M10-02: A long URL does not cause page-level horizontal overflow.
- AT-M10-03: Heading changes preserve a logical page outline.

## M11 Image gallery

**MOD-011 · `image_gallery` · Core.** Arrange licensed images with optional captions and an accessible enlarged view.

**Variants:** `grid`, `masonry`, `carousel`. Default: `grid`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `heading` | `localized_string` | Optional | max chars 80; default unset |
| `items` | `array` | Required | min items 1; max items 30; default [] (draft) |
| `items[].id` | `string` | Required | max chars 64; pattern ^[A-Za-z0-9_-]+$; default unset |
| `items[].image` | `media_ref` | Required | media kind image; default unset |
| `items[].caption` | `localized_string` | Optional | max chars 240; default unset |
| `lightbox` | `boolean` | Required | default false |
| `desktop_columns` | `integer` | Required | min 1; max 6; default 3 |

**Responsive behavior.** Grid uses configured ratios; masonry preserves reading order and intrinsic aspect ratios. Mobile reduces columns or uses a controllable carousel. Lazy-loaded media reserves dimensions.

**Empty, error and expired states.** Rejected/missing required assets block publication; transient delivery errors show a reserved fallback with caption. Zero images is hidden. Expired module visibility closes an active enlarged view safely.

**Publication rules.** Every image must be ready and have contextual alt or explicit decorative status. Lightbox uses public delivery variants, never private originals. Do not reorder semantic reading order to fill gaps.

**Accessibility.** Enlarged views have a labelled close button, focus trap, Escape and focus restoration. Gallery controls have meaningful names and do not require swipe.

**Actions and dependencies.** Resolved brand theme, media references and approved destinations where used.

**Acceptance cases — all NOT RUN:**

- AT-M11-01: Lightbox Escape restores focus to the same thumbnail.
- AT-M11-02: Masonry preserves keyboard and screen-reader reading order.
- AT-M11-03: Lazy loading does not collapse reserved image space.

## M12 Video section

**MOD-012 · `video` · Core.** Present an uploaded or approved-provider video with readable context and playback controls.

**Variants:** `player`, `split`, `poster`. Default: `player`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `title` | `localized_string` | Required | max chars 100; default unset |
| `source_kind` | `enum` | Required | one of uploaded, approved_provider; default uploaded |
| `video_asset` | `media_ref` | Optional; required when source_kind == 'uploaded' | media kind video; default unset |
| `provider_video_id` | `string` | Optional; required when source_kind == 'approved_provider' | max chars 200; default unset |
| `poster` | `media_ref` | Required | media kind image; default unset |
| `captions` | `locale_asset_map` | Optional | default unset |
| `description` | `localized_string` | Optional | max chars 500; default unset |
| `loop` | `boolean` | Required | default false |

**Responsive behavior.** Player width follows the container and reserves the media ratio. Split copy stacks on mobile; portrait footage may use a capped visual frame while controls and text remain natural height.

**Empty, error and expired states.** Before engagement show poster/title. Source failures display a clear retry or alternative description. Expired sources are unavailable, never a broken endless spinner.

**Publication rules.** Exactly one source kind must resolve. Approved-provider IDs are validated against the selected provider integration, not arbitrary embed markup. Speech or essential audio requires captions or an approved equivalent transcript workflow.

**Accessibility.** Use keyboard-operable player controls, visible focus, localized accessible title and captions. Never autoplay audible media; looping decorative media must be pausable.

**Actions and dependencies.** Media processing, approved video-provider configuration where used, caption assets and public player capability.

**Acceptance cases — all NOT RUN:**

- AT-M12-01: Provider rejection leaves a readable fallback and error state.
- AT-M12-02: Captions can be enabled with keyboard controls.
- AT-M12-03: A page load does not start audible playback.

## M13 Announcement strip or ticker

**MOD-013 · `announcement` · Core.** Show brief service or campaign notices, optionally dismissible for a limited interval.

**Variants:** `static`, `ticker`, `dismissible`. Default: `static`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `messages` | `array` | Required | min items 1; max items 10; default [] (draft) |
| `messages[].id` | `string` | Required | max chars 64; pattern ^[A-Za-z0-9_-]+$; default unset |
| `messages[].text` | `localized_string` | Required | max chars 240; default unset |
| `messages[].action` | `action_ref` | Optional | default unset |
| `tone` | `enum` | Required | one of information, success, warning, urgent; default information |
| `dismissible` | `boolean` | Required | default false |
| `persistence_hours` | `integer` | Required | min 1; max 168; default 24 |

**Responsive behavior.** Text wraps in compact bands. Ticker motion must pause and become static when reduced motion is requested. Small containers avoid fixed single-line heights.

**Empty, error and expired states.** No active notices hides the strip. Dismissal keys include module/publication identity so a new notice is not hidden by an old dismissal. Blocked storage falls back to current-page dismissal.

**Publication rules.** Messages need stable IDs and localized text. The dismissible variant requires dismissible=true; the editor enables it when selecting that variant, and publication rejects a conflicting false value. Urgent tone requires editorial justification; it does not authorize repeated intrusive alerts. Optional actions must resolve before publication.

**Accessibility.** Use a named close button and readable text. Do not continuously announce ticker cycles. Nonurgent notice updates must not seize focus.

**Actions and dependencies.** Resolved brand theme, media references and approved destinations where used.

**Acceptance cases — all NOT RUN:**

- AT-M13-01: The dismissible variant rejects dismissible=false, and an old dismissal does not suppress a newly published notice.
- AT-M13-02: Storage denial still permits dismissal for the current page.
- AT-M13-03: Reduced motion exposes every message without scrolling animation.

## M14 Countdown campaign

**MOD-014 · `countdown` · Core.** Show time remaining until one real campaign deadline.

**Variants:** `digits`, `inline`, `card`. Default: `digits`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `title` | `localized_string` | Required | max chars 100; default unset |
| `ends_at` | `timestamp` | Required | default unset |
| `starts_at` | `timestamp` | Optional | default unset |
| `timezone` | `timezone_id` | Required | default Africa/Addis_Ababa |
| `ended_text` | `localized_string` | Required | max chars 160; default unset |
| `expiry_action` | `enum` | Required | one of message, hide; default message |
| `action` | `action_ref` | Optional | default unset |
| `show_days` | `boolean` | Required | default true |

**Responsive behavior.** Digits may use equal-width cells on desktop; narrow containers wrap or use inline text. Localized labels remain visible and natural-height. Time is calculated from the deadline, not animation ticks.

**Empty, error and expired states.** Before start use scheduled visibility. At or after end display ended_text or hide; values never go negative and never restart per visitor. Unavailable clock correction must not invent a fresh deadline.

**Publication rules.** Require a valid UTC end instant and IANA display timezone. Start, when present, precedes end. The publication revision contains the same deadline for every visitor.

**Accessibility.** Expose a readable deadline and coarse remaining-time summary. Do not announce every second through a live region. Reduced motion retains complete information.

**Actions and dependencies.** Resolved brand theme, media references and approved destinations where used.

**Acceptance cases — all NOT RUN:**

- AT-M14-01: Reloading or changing device does not reset the deadline.
- AT-M14-02: Exactly at expiry the module follows its configured ended behavior.
- AT-M14-03: A screen reader is not interrupted once per second.

## M15 Support/contact panel

**MOD-015 · `support_panel` · Core.** Give visitors clear support destinations and honest service-hour information.

**Variants:** `large_card`, `compact`, `channel_grid`. Default: `large_card`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `heading` | `localized_string` | Required | max chars 100; default unset |
| `description` | `localized_string` | Optional | max chars 300; default unset |
| `channels` | `array` | Required | min items 1; max items 6; default [] (draft) |
| `channels[].id` | `string` | Required | max chars 64; pattern ^[A-Za-z0-9_-]+$; default unset |
| `channels[].label` | `localized_string` | Required | max chars 60; default unset |
| `channels[].icon` | `icon_ref` | Optional | default unset |
| `channels[].action` | `action_ref` | Required | default unset |
| `channels[].hours` | `localized_string` | Optional | max chars 120; default unset |
| `response_note` | `localized_string` | Optional | max chars 180; default unset |

**Responsive behavior.** Large cards split illustration and channels where space allows; compact and mobile layouts stack. Channel buttons wrap and retain full labels. Hours and response notes are visible text.

**Empty, error and expired states.** No configured channel blocks publication. An unavailable external channel can be disabled with a reason. The panel must not invent online availability or response-time promises.

**Publication rules.** At least one channel resolves to an approved destination. Service-hour and response claims require editorial ownership. Do not collect account secrets through the support presentation module.

**Accessibility.** Channel names describe the communication method. External-app behavior is indicated where helpful. Icons are decorative beside visible labels, and hours are not conveyed only by color.

**Actions and dependencies.** Resolved brand theme, media references and approved destinations where used.

**Acceptance cases — all NOT RUN:**

- AT-M15-01: Each channel opens its own approved destination.
- AT-M15-02: Long hours and response copy remains readable on mobile.
- AT-M15-03: An unavailable channel has an explicit, non-success state.

## M16 Telegram and social strip

**MOD-016 · `social_strip` · Core.** Link to approved social communities and public communication channels.

**Variants:** `single_strip`, `chips`, `cards`. Default: `single_strip`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `heading` | `localized_string` | Optional | max chars 80; default unset |
| `channels` | `array` | Required | min items 1; max items 8; default [] (draft) |
| `channels[].id` | `string` | Required | max chars 64; pattern ^[A-Za-z0-9_-]+$; default unset |
| `channels[].service` | `enum` | Required | one of telegram, website, other_approved; default telegram |
| `channels[].label` | `localized_string` | Required | max chars 60; default unset |
| `channels[].icon` | `icon_ref` | Optional | default unset |
| `channels[].action` | `action_ref` | Required | default unset |
| `channels[].benefit` | `localized_string` | Optional | max chars 120; default unset |

**Responsive behavior.** Single strips wrap text beside the action; chips wrap into rows; cards reduce columns on mobile. Icon size is independent from text size and retains comfortable hit targets.

**Empty, error and expired states.** Missing links block publication. Disabled channels disappear or show an explicit unavailable label. Expired campaigns use common visibility without sending visitors to guessed replacement handles.

**Publication rules.** Only approved URL schemes and destinations are allowed. Preserve validated deep-link parameters. Clicking a link must not automatically subscribe, send a message or imply completed membership.

**Accessibility.** Use explicit channel names rather than unlabeled service icons. Keyboard focus and external-app hints remain visible. Avoid third-party widgets where a simple link meets the requirement.

**Actions and dependencies.** Resolved brand theme, media references and approved destinations where used.

**Acceptance cases — all NOT RUN:**

- AT-M16-01: Approved deep-link parameters survive publication correctly.
- AT-M16-02: A visible link does not claim that a user joined a channel.
- AT-M16-03: Eight chips wrap without page overflow at 320 px.

## M17 Tabbed content

**MOD-017 · `tabs` · Core.** Organize related modules into accessible tab panels without duplicating their content.

**Variants:** `underline`, `pills`, `vertical`. Default: `underline`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `heading` | `localized_string` | Optional | max chars 80; default unset |
| `tabs` | `array` | Required | min items 2; max items 8; default [] (draft) |
| `tabs[].id` | `string` | Required | max chars 64; pattern ^[A-Za-z0-9_-]+$; default unset |
| `tabs[].label` | `localized_string` | Required | max chars 50; default unset |
| `tabs[].child_ids` | `node_ref_array` | Required | min items 1; max items 10; default [] (draft) |
| `initial_tab_id` | `string` | Required | max chars 64; default unset |
| `activation` | `enum` | Required | one of manual, automatic; default manual |

**Responsive behavior.** Desktop vertical tabs may become a horizontal, labelled scrollable tablist on mobile. Active panels use natural content height and notify the embed loader when height changes. Inactive panels are not focusable.

**Empty, error and expired states.** Empty tabs or an invalid initial tab block publication. If a referenced child becomes unavailable, the panel displays its configured empty state. Expiry must not strand keyboard focus in hidden content.

**Publication rules.** Only M17 may add node.children to a module envelope. These are owned child-node definitions; content.tabs[].child_ids reference immediate children, each assigned exactly once. Children are not repeated in Page.nodes. Reject cycles, duplicate ownership and M17/M27/M28 anywhere beneath tabs; enforce expanded depth three and 100-module limits.

**Accessibility.** Use tablist/tab/tabpanel semantics and roving focus. Arrow/Home/End move between tabs; manual activation uses Enter/Space. Automatic activation is allowed only when panels activate without disruptive latency.

**Actions and dependencies.** Owned node.children collection, immediate child ID references, page graph validation and common renderer lifecycle.

**Acceptance cases — all NOT RUN:**

- AT-M17-01: Every child renders exactly once in its owning panel, never again at page root.
- AT-M17-02: Nested tabs, popups or sticky descendants fail publication.
- AT-M17-03: Keyboard activation updates panel visibility and iframe height.

## M18 Comparison or benefits table

**MOD-018 · `comparison_table` · Core.** Compare editorial features, benefits or service options using consistent labels.

**Variants:** `table`, `cards`, `benefits`. Default: `table`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `title` | `localized_string` | Optional | max chars 100; default unset |
| `columns` | `array` | Required | min items 1; max items 5; default [] (draft) |
| `columns[].id` | `string` | Required | max chars 64; pattern ^[A-Za-z0-9_-]+$; default unset |
| `columns[].label` | `localized_string` | Required | max chars 60; default unset |
| `columns[].highlight` | `boolean` | Required | default false |
| `rows` | `array` | Required | min items 1; max items 20; default [] (draft) |
| `rows[].id` | `string` | Required | max chars 64; pattern ^[A-Za-z0-9_-]+$; default unset |
| `rows[].label` | `localized_string` | Required | max chars 100; default unset |
| `rows[].cells` | `localized_string_array` | Required | min items 1; max items 5; max chars each 240; default [] (draft) |
| `footnote` | `localized_string` | Optional | max chars 600; default unset |

**Responsive behavior.** Desktop tables retain row and column relationships. Mobile uses labelled horizontal scrolling or stacked comparison cards, preserving each cell label. Do not shrink all text to fit.

**Empty, error and expired states.** Missing cells or mismatched column counts block publication. Unknown values are explicitly labelled, not replaced with a favorable checkmark. Expired content follows common visibility.

**Publication rules.** Each row must have exactly one cell per column. Column IDs are unique; column order defines cell order. Values are editorial and cannot determine account eligibility or financial entitlements.

**Accessibility.** Use proper row/column headers and captions. Icons need equivalent text. Scrollable regions are keyboard reachable and named; card transforms repeat relevant labels.

**Actions and dependencies.** Resolved brand theme, media references and approved destinations where used.

**Acceptance cases — all NOT RUN:**

- AT-M18-01: Adding a column without corresponding cells fails validation.
- AT-M18-02: Mobile cards preserve row and column meaning.
- AT-M18-03: Keyboard users can inspect a wide table without page-level overflow.

## M19 App/download card

**MOD-019 · `app_download` · Core.** Link to an approved application download or official store with installation guidance.

**Variants:** `split`, `compact`, `qr`. Default: `split`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `title` | `localized_string` | Required | max chars 100; default unset |
| `description` | `localized_string` | Optional | max chars 500; default unset |
| `image` | `media_ref` | Optional | media kind image; default unset |
| `download_action` | `action_ref` | Required | default unset |
| `version_label` | `localized_string` | Optional | max chars 40; default unset |
| `platform_label` | `localized_string` | Required | max chars 40; default unset |
| `show_qr` | `boolean` | Required | default false |
| `instructions` | `rich_text_doc` | Optional | max text chars 10000; default unset |

**Responsive behavior.** Split layouts stack on small containers; QR artwork remains sufficiently sized and sits beside a direct accessible link. Descriptive and instruction text grows independently of the art frame.

**Empty, error and expired states.** Missing approved download destination blocks publication. If a destination is withdrawn, show an honest unavailable state. Version and platform labels must not be fabricated or automatically inferred from artwork.

**Publication rules.** Use an approved destination, not arbitrary executable uploads to the media library. The qr variant requires show_qr=true; the editor enables it when selecting that variant, and publication rejects a conflicting false value. QR content, when enabled, must encode exactly the resolved public download link. Require platform label and licensed artwork.

**Accessibility.** A QR code is never the only path. Give the primary action a clear name and expose platform/version information as text. Instructions use structured headings and lists.

**Actions and dependencies.** Resolved brand theme, media references and approved destinations where used.

**Acceptance cases — all NOT RUN:**

- AT-M19-01: The qr variant rejects show_qr=false, and its QR and direct link resolve to the same published destination.
- AT-M19-02: The module works fully without camera access.
- AT-M19-03: A withdrawn download does not display a successful installation message.

## M20 Legal and responsible-gaming section

**MOD-020 · `legal` · Core.** Publish approved policy notices, responsible-gaming information and legal destinations.

**Variants:** `compact`, `full`, `links`. Default: `compact`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `title` | `localized_string` | Optional | max chars 100; default unset |
| `body` | `rich_text_doc` | Required | max text chars 10000; default unset |
| `links` | `array` | Required | min items 0; max items 12; default [] (draft) |
| `links[].id` | `string` | Required | max chars 64; pattern ^[A-Za-z0-9_-]+$; default unset |
| `links[].label` | `localized_string` | Required | max chars 80; default unset |
| `links[].action` | `action_ref` | Required | default unset |
| `age_notice` | `localized_string` | Optional | max chars 80; default unset |
| `effective_date_label` | `localized_string` | Optional | max chars 80; default unset |

**Responsive behavior.** Compact variants remain readable and may expand into full content. Full copy uses a comfortable measure; link collections wrap on mobile. Essential notices must not be reduced to unreadably small text.

**Empty, error and expired states.** Missing required legal body blocks publication. Unavailable linked policies show an explicit error rather than a false compliance claim. Expired policy versions are retained for history while current releases use approved versions.

**Publication rules.** Age notices and legal wording are brand/jurisdiction-specific approved content; do not hardcode a universal age. A module is not legal certification. Required notices cannot be hidden by an unreviewed device override.

**Accessibility.** Provide meaningful headings, descriptive policy links and sufficient contrast. Expanded content must be keyboard accessible. Reading order must preserve notice context.

**Actions and dependencies.** Resolved brand theme, media references and approved destinations where used.

**Acceptance cases — all NOT RUN:**

- AT-M20-01: Published policy content matches its reviewed revision.
- AT-M20-02: Required notices remain accessible across configured devices.
- AT-M20-03: Rollback restores the selected prior legal snapshot deliberately.

## M21 Leaderboard

**MOD-021 · `leaderboard` · Advanced.** Present an approved ranking dataset with explicit period and freshness context.

**Variants:** `table`, `podium`, `cards`. Default: `table`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `title` | `localized_string` | Required | max chars 100; default unset |
| `dataset_id` | `dataset_ref` | Optional; required when data_source.mode == 'manual' | default unset |
| `max_rows` | `integer` | Required | min 1; max 100; default 20 |
| `show_score` | `boolean` | Required | default true |
| `score_label` | `localized_string` | Required | max chars 60; default unset |
| `period_starts_at` | `timestamp` | Optional | default unset |
| `period_ends_at` | `timestamp` | Optional | default unset |

**Responsive behavior.** Desktop tables or podiums become labelled rows/cards on mobile. Preserve ranking order in the DOM; long aliases wrap. Updates must not move focus to another competitor.

**Empty, error and expired states.** Loading uses a stable placeholder. Empty datasets say no published rankings. Connector failure uses the configured labelled-stale, hidden or error state; it never fabricates winners.

**Publication rules.** Require an authorized manual dataset or connector with stable row IDs, approved public display names, rank and score. Define deterministic tie handling and period ordering. Respect maximum staleness and row limits.

**Accessibility.** Use table headers or an ordered semantic list. Podium visuals must not change reading order. Scores include their units/labels and updates are announced sparingly.

**Actions and dependencies.** Approved public leaderboard dataset/connector, server-side identity projection and explicit freshness policy.

**Acceptance cases — all NOT RUN:**

- AT-M21-01: Ties follow the configured deterministic rank policy.
- AT-M21-02: Stale source data is labelled with actual observation time.
- AT-M21-03: A refresh does not transfer keyboard focus to a different row.

## M22 Results or winners list

**MOD-022 · `results_feed` · Advanced.** Publish verified result records with appropriate public identity treatment.

**Variants:** `list`, `cards`, `table`. Default: `list`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `title` | `localized_string` | Required | max chars 100; default unset |
| `dataset_id` | `dataset_ref` | Optional; required when data_source.mode == 'manual' | default unset |
| `max_items` | `integer` | Required | min 1; max 100; default 20 |
| `identity_display` | `enum` | Required | one of approved_alias, masked_identifier; default approved_alias |
| `show_amount` | `boolean` | Required | default false |
| `show_event_time` | `boolean` | Required | default true |

**Responsive behavior.** Cards and rows adapt to available width without truncating essential result context. Amount and timestamp labels wrap. Avoid automatic movement that changes the visitor’s reading position.

**Empty, error and expired states.** No verified records produces a factual empty state. Failures never generate simulated winners or current-looking stale records. Expired source retention removes records according to the source policy.

**Publication rules.** Require stable event IDs, actual event times and approved public identities. Amount display additionally requires validated decimal value and currency. Server output must already mask identifiers; private originals must not reach HTML, titles, aria labels or responses.

**Accessibility.** Use descriptive row context and readable dates. Provide a pause control for any optional refresh animation. Do not announce every appended result automatically.

**Actions and dependencies.** Verified results source, server-side public projection, record retention and freshness configuration.

**Acceptance cases — all NOT RUN:**

- AT-M22-01: Inspection of delivered payloads finds only approved public identity fields.
- AT-M22-02: An old event cannot be relabelled as newly observed merely by refetching.
- AT-M22-03: Missing source data displays an honest empty/error state.

## M23 Statistics panel

**MOD-023 · `statistics` · Advanced.** Show traceable editorial or sourced metrics with units and freshness.

**Variants:** `tiles`, `strip`, `large`. Default: `tiles`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `metrics` | `array` | Required | min items 1; max items 8; default [] (draft) |
| `metrics[].key` | `string` | Required | max chars 64; default unset |
| `metrics[].label` | `localized_string` | Required | max chars 80; default unset |
| `metrics[].manual_value` | `decimal_string` | Optional; required when data_source.mode == 'manual' | default unset |
| `metrics[].unit` | `localized_string` | Optional | max chars 40; default unset |
| `metrics[].source_label` | `localized_string` | Required | max chars 100; default unset |
| `metrics[].observed_at` | `timestamp` | Optional; required when data_source.mode == 'manual' | default unset |
| `animate` | `boolean` | Required | default false |
| `show_updated` | `boolean` | Required | default true |

**Responsive behavior.** Tiles reduce columns on mobile; long values wrap or use an approved compact-format rule with the full value available. Units remain beside their corresponding values. No fixed text-box height clips numbers.

**Empty, error and expired states.** Unknown values are unavailable, not zero. A stale source is labelled according to policy. Loading placeholders must not look like real totals; expired metrics are hidden or explicitly dated.

**Publication rules.** Each metric key is unique and maps to an approved source field or manually entered value/time. Manual figures must not be labelled live. Counts cannot change through decorative random animation or browser visits.

**Accessibility.** Expose the complete value and unit as text. Reduced motion displays the final value immediately. Do not repeatedly announce count-up steps.

**Actions and dependencies.** Manual dataset or approved metric connector, typed value mapping and source observation timestamps.

**Acceptance cases — all NOT RUN:**

- AT-M23-01: An unknown metric is distinguishable from a true zero.
- AT-M23-02: Reduced motion shows the complete final value without animation.
- AT-M23-03: Source label and actual observation time survive publication.

## M24 Agent directory

**MOD-024 · `agent_directory` · Advanced.** Present an approved public directory of agents and their permitted contact destinations.

**Variants:** `cards`, `list`, `featured`. Default: `cards`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `title` | `localized_string` | Required | max chars 100; default unset |
| `dataset_id` | `dataset_ref` | Optional; required when data_source.mode == 'manual' | default unset |
| `show_payment_methods` | `boolean` | Required | default true |
| `show_availability` | `boolean` | Required | default false |
| `page_size` | `integer` | Required | min 1; max 50; default 12 |
| `filters` | `string_array` | Required | max items 4; allowed: payment_method, region, availability, name; default payment_method |

**Responsive behavior.** Cards reduce columns; filter controls stack and become comfortably sized on mobile. Pagination retains filter state and shows result count. Contact labels wrap without exposing private fields.

**Empty, error and expired states.** No matches offers reset filters; no published agents explains the empty directory. Unknown or expired availability becomes unknown, never inferred online from working hours. Connector errors use explicit fallback states.

**Publication rules.** Only approved public fields and destinations may be projected. Availability requires a real observation time and expiry rule. Featured ordering is an explicit editorial policy, not a guarantee of service or automatic transaction assignment.

**Accessibility.** Filters have visible labels; results changes receive one concise announcement. Pagination is keyboard accessible and contact controls have descriptive names.

**Actions and dependencies.** Approved directory source, public field projection, destination permissions, pagination and freshness policy.

**Acceptance cases — all NOT RUN:**

- AT-M24-01: Expired availability changes to unknown.
- AT-M24-02: A filter with no results offers a working reset action.
- AT-M24-03: Private agent contact fields never appear in the public response.

## M25 Shop/location directory

**MOD-025 · `location_directory` · Advanced.** List approved physical locations, opening hours and optional map/directions links.

**Variants:** `cards`, `list`, `map_list`. Default: `cards`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `title` | `localized_string` | Required | max chars 100; default unset |
| `locations` | `array` | Required | min items 1; max items 100; default [] (draft) |
| `locations[].id` | `string` | Required | max chars 64; pattern ^[A-Za-z0-9_-]+$; default unset |
| `locations[].name` | `localized_string` | Required | max chars 100; default unset |
| `locations[].address` | `localized_string` | Required | max chars 240; default unset |
| `locations[].hours` | `localized_string` | Optional | max chars 200; default unset |
| `locations[].latitude` | `number` | Optional | min -90; max 90; default unset |
| `locations[].longitude` | `number` | Optional | min -180; max 180; default unset |
| `locations[].directions_action` | `action_ref` | Optional | default unset |
| `map_provider_id` | `string` | Optional; required when variant == 'map_list' | max chars 100; default unset |
| `search_enabled` | `boolean` | Required | default true |

**Responsive behavior.** Map/list desktop split becomes a list with an optional map panel on mobile. Location names and full addresses remain accessible outside the map. Search controls use full-width mobile placement.

**Empty, error and expired states.** No search matches offers reset. Failed map loading leaves the location list functional. Missing coordinate pairs omit map pins; unavailable locations follow an explicit editorial removal policy.

**Publication rules.** Latitude and longitude must be provided together and within bounds. Map-list requires an approved provider configuration, not raw iframe markup. Browser location access is never requested automatically by default.

**Accessibility.** Maps complement an ordinary accessible list. Directions links include the location name. Keyboard visitors can obtain address and hours without manipulating a map.

**Actions and dependencies.** Approved location content and optional allowlisted map/directions provider.

**Acceptance cases — all NOT RUN:**

- AT-M25-01: Map failure leaves all addresses and directions accessible.
- AT-M25-02: One coordinate without the other fails validation.
- AT-M25-03: Opening the page does not request location permission.

## M26 Contact or feedback form

**MOD-026 · `form` · Advanced.** Collect a limited contact or feedback request through an authorized server workflow.

**Variants:** `stacked`, `two_column`, `compact`. Default: `stacked`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `title` | `localized_string` | Required | max chars 100; default unset |
| `fields` | `array` | Required | min items 1; max items 12; default [] (draft) |
| `fields[].key` | `string` | Required | max chars 64; pattern ^[a-z][a-z0-9_]*$; default unset |
| `fields[].input_type` | `enum` | Required | one of text, email, textarea, select, checkbox; default text |
| `fields[].label` | `localized_string` | Required | max chars 100; default unset |
| `fields[].required` | `boolean` | Required | default false |
| `fields[].options` | `localized_string_array` | Required | max items 30; max chars each 100; default [] (draft) |
| `form_definition_id` | `string` | Required | max chars 100; default unset |
| `submit_label` | `localized_string` | Required | max chars 40; default unset |
| `success_message` | `localized_string` | Required | max chars 300; default unset |
| `privacy_action` | `action_ref` | Required | default unset |

**Responsive behavior.** Two-column desktop forms collapse to one mobile column. Labels remain above controls; validation messages grow naturally and the submit control remains reachable above mobile keyboards.

**Empty, error and expired states.** Pending submissions show progress and prevent duplicate accidental sends. Server rejection retains safe entered values and offers retry. Success appears only after actual accepted submission; network failure is not success.

**Publication rules.** Require an approved form definition and privacy destination, unique keys and server-side validation. Select fields require at least two options; other types cannot retain misleading option settings. No password, OTP, card, government-ID or financial-account credential fields.

**Accessibility.** Associate labels, descriptions and errors programmatically. Focus a concise error summary with links to fields; do not identify errors solely by color. Announce success once.

**Actions and dependencies.** Registered server form definition, rate limiting, validated submission API, configured retention and brand-scoped inbox or approved delivery destination.

**Acceptance cases — all NOT RUN:**

- AT-M26-01: Rejected server input never displays the success message.
- AT-M26-02: Retry uses an idempotency key to avoid duplicate accepted submissions.
- AT-M26-03: Keyboard and screen-reader users reach every labelled error.

## M27 Popup or drawer campaign

**MOD-027 · `popup` · Advanced.** Present an optional campaign or guide in a controlled dialog with explicit scope.

**Variants:** `modal`, `bottom_sheet`, `side_drawer`. Default: `modal`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `title` | `localized_string` | Required | max chars 100; default unset |
| `body` | `rich_text_doc` | Required | max text chars 10000; default unset |
| `image` | `media_ref` | Optional | media kind image; default unset |
| `buttons` | `array` | Required | min items 0; max items 2; default [] (draft) |
| `buttons[].id` | `string` | Required | max chars 64; pattern ^[A-Za-z0-9_-]+$; default unset |
| `buttons[].label` | `localized_string` | Required | max chars 40; default unset |
| `buttons[].action` | `action_ref` | Required | default unset |
| `buttons[].treatment` | `enum` | Required | one of primary, secondary, text; default primary |
| `trigger` | `enum` | Required | one of manual, delay, scroll; default manual |
| `delay_seconds` | `integer` | Required | min 5; max 120; default 10 |
| `scroll_percent` | `integer` | Required | min 25; max 90; default 50 |
| `frequency_hours` | `integer` | Required | min 1; max 168; default 24 |
| `scope` | `enum` | Required | one of embed, host; default embed |

**Responsive behavior.** Dialog width follows its container; mobile may use a bottom sheet. Embed scope is confined to the iframe. Whole-host overlays require the approved host adapter and never escape iframe boundaries implicitly.

**Empty, error and expired states.** Expired campaigns never trigger. Blocked storage uses a conservative current-page/session cap. Missing mandatory content blocks publication; adapter failure leaves an ordinary fallback action or no automatic popup.

**Publication rules.** Manual triggers ignore delay/scroll settings. Allow at most one automatic campaign popup per page session. Require a close control and frequency key tied to stable campaign identity. Host scope requires explicit adapter capability; nested popups or use beneath tabs are rejected.

**Accessibility.** Move focus into a labelled dialog, trap it while open, support Escape and restore focus to the trigger. Background content becomes inert as supported; close remains reachable at zoom.

**Actions and dependencies.** Common dialog manager, visibility scheduler and optional approved host overlay adapter.

**Acceptance cases — all NOT RUN:**

- AT-M27-01: Closing by Escape restores the original trigger focus.
- AT-M27-02: An iframe-scoped popup remains inside its frame.
- AT-M27-03: Expired campaigns and blocked adapters do not show a misleading overlay.

## M28 Sticky action bar

**MOD-028 · `sticky_actions` · Advanced.** Keep a small set of approved actions available while preventing content obstruction.

**Variants:** `bottom`, `top`, `floating`. Default: `bottom`.

| Content field | Type | Requirement | Limits and default |
|---|---|---|---|
| `items` | `array` | Required | min items 1; max items 5; default [] (draft) |
| `items[].id` | `string` | Required | max chars 64; pattern ^[A-Za-z0-9_-]+$; default unset |
| `items[].label` | `localized_string` | Required | max chars 40; default unset |
| `items[].icon` | `icon_ref` | Optional | default unset |
| `items[].action` | `action_ref` | Required | default unset |
| `scope` | `enum` | Required | one of embed, host; default embed |
| `mobile_only` | `boolean` | Required | default true |
| `offset_px` | `integer` | Required | min 0; max 160; default 0 |
| `reserve_space` | `boolean` | Required | default true |

**Responsive behavior.** Mobile controls respect safe-area insets and orientation changes; labels remain readable. Embed scope sticks within the iframe’s own scroll/layout behavior and does not imply a phone-viewport fixed bar.

**Empty, error and expired states.** No valid action blocks publication. Hidden/expired bars release reserved space. Host-adapter failure removes host behavior or uses the documented embed fallback, without duplicate controls.

**Publication rules.** Host scope requires an approved adapter and collision policy for existing host navigation. reserve_space defaults true; exceptions require an accessibility review. Reject sticky descendants inside tabs and conflicting duplicate placements.

**Accessibility.** Keep focusable content unobscured, preserve touch targets and avoid stealing focus. Every icon action has a visible or explicit accessible name. Offer ordinary in-content access to essential actions.

**Actions and dependencies.** Approved destinations, collision/layout policy and optional host adapter with clean mount/unmount lifecycle.

**Acceptance cases — all NOT RUN:**

- AT-M28-01: Focused content remains visible above the bar at every test width.
- AT-M28-02: Orientation changes preserve safe-area spacing.
- AT-M28-03: Host SPA remount creates one bar and destruction removes its listeners.

## Cross-module implementation acceptance

MOD-C06. A module is complete only when its fields can be edited, saved, reloaded, localized, previewed and published through its actual renderer, with the stated variants, states and acceptance cases. Merely placing its name in a library does not complete it. Every module must obey brand permissions, shared-reference publication rules, media usage tracking, the 100-module/depth-three graph limits and applicable accessibility requirements.

MOD-C07. Published content records the schema and renderer version. Upgrades must provide explicit validation/migration steps and preserve previous immutable publications for rollback. Preview and published output use matching renderer behavior. A deployment must not silently reinterpret historical content using whichever renderer happens to be newest.

The machine-readable companion is `contracts/module_catalogue.json`; presentation tokens are in `contracts/design_tokens.json`. The canonical page schema and API contract own serialization and endpoint behavior. These descriptions define product requirements and proposed limits; actual performance, source availability and legal approval require separate evidence.
