# Design system and responsive behavior

Version 1.0. This chapter defines the intended interface, not a representation of an implemented product. DES requirements are mandatory unless explicitly described as a proposed default. The configurable public brand theme is separate from the administrative interface.

## Design direction

DES-001. The back office MUST use a calm, light interface with clear hierarchy: navigation, page identity, editing canvas, settings inspector, and publication actions. The public renderer MUST use each brand's selected theme. Zplay navy, green and gold may be offered as one reference preset; they MUST NOT become defaults silently inherited by unrelated brands.

The editor should make ordinary content work easy: select an item, change an image or label, inspect its mobile appearance, and publish deliberately. Controls should use familiar names such as Background, Image position, Button destination, and Mobile columns. Database IDs, storage paths and implementation terms belong in advanced diagnostics, not normal content forms.

The layout of the editor is prescribed. A top bar contains brand, page name, draft status, saved timestamp, undo/redo, preview mode and publication actions. A left panel contains the page outline and searchable module library. The center contains the preview at an explicit container width. A right inspector contains Content, Design, Layout, Mobile, Actions and Visibility settings. Long forms use stable section headings; saving must not move the user's scroll position.

DES-002. The canvas MUST display a visible selected-module outline that is absent from public output. A selected module's outline, inspector title and outline-tree entry MUST identify the same node. Module dragging MUST have Move up, Move down, Move to group and keyboard alternatives. Keyboard users must be able to complete the same authoring operation without dragging.

## Administrative screens and control behavior

At desktop widths, the preferred panel sizes are a 240-280 px outline and 300-360 px inspector, with the canvas taking the remaining width. These are design defaults, not fixed minimum requirements. A smaller browser may collapse either panel into a drawer. The desktop canvas must not shrink below its selected preview width invisibly; the editor must identify any preview scaling and offer an unscaled view.

DES-003. The mobile administrative experience MUST support sign-in, page listing, text/image edits, previews, draft saving and publication according to permission. Full spatial layout editing may use sequential screens on narrow phones. A small phone must not display three compressed desktop panels. The preview, settings and outline become named tabs or drawers, retaining the selected node.

The page list shows title, brand, status, current live revision, modified time and modifier. Draft and Live must be separate labels. Buttons that affect publication must show their scope, especially when a shared footer or module affects more than one page. Search/filter empty states explain how to reset filters; a genuinely empty collection offers a Create action. Loading keeps layout stable. Validation appears beside the relevant field and in a navigable summary. Save conflicts retain the local edits and offer a comparison rather than silently replacing them.

## Token model and inheritance

DES-004. Visual settings MUST follow Brand defaults > Page overrides > Module overrides. An omitted value means inherit; a value explicitly set to zero is a real override. The inspector MUST show whether a value is inherited, identify its source, and provide Reset to inherited. Duplicating a page within a brand preserves its overrides. Copying between brands retains intentional overrides but presents them for review against the destination theme.

The machine-readable token baseline is in design_tokens.json. Its colors are illustrative presets. Tokens include background, surface, text, muted text, primary/accent, success, warning, danger, border, focus, typography, spacing, radius, shadows and motion. Public text and button contrast must be checked against the resolved background, not only a token name.

| Token group | Editor control | Rule |
|---|---|---|
| Color | Palette plus exact color input | Store normalized opaque or alpha color; validate against supported formats |
| Type | Font family, scale, weight | Only registered fonts and supported weights; readable fallback required |
| Spacing | Named scale plus advanced value | Nonnegative padding; constrained gaps; no negative positioning by default |
| Corners | None, small, medium, large, pill | Use tokens with permitted numeric override |
| Shadow | None, subtle, raised | Preserve focus visibility and text contrast |
| Motion | None, gentle, standard | Honor reduced motion; no essential information only in animation |

Font choices MUST be registered per brand and loaded from approved sources. English defaults may use a system sans-serif stack. Amharic content needs an Ethiopic-capable font, such as a bundled and properly licensed Noto Sans Ethiopic family, with local fallbacks. The actual distribution license must be retained. A font preview must include both languages and mixed numerals. The renderer must continue displaying text while an optional font loads.

The common `icon_size` control supports proposed sizes from 16 to 96 CSS px for uploaded or bundled icons. Changing the visible icon size must not shrink an action's required touch area. Icon size, crop ratio, image focal point and module padding are independent controls, so an editor can adjust artwork without distorting the surrounding layout.

## Layout primitives and limits

DES-005. Layout tools are section, row, columns, group, spacer and divider. They are structural tools, not additional module families. A page may contain at most 100 content modules in this baseline and no more than three nesting levels. Publication must reject cycles, duplicate node IDs, orphan references and excessive depth. These limits are adjustable only through a documented schema/configuration change.

Rows use a 12-column desktop grid. Allowed spans are 12, 8, 6, 4 and 3 columns. Tablet defaults reduce narrow columns; mobile defaults to full-width content except deliberately compact grids. A designer may override mobile spans where the module supports them. A group owns order, gap, background and padding; it does not force a fixed height onto descendants.

M17 tabs may contain groups and ordinary content modules. M17 alone may add `children` to its module node; these are the owned child-node definitions. Each `content.tabs[].child_ids` entry references an immediate child, and each immediate child belongs to exactly one tab. These nodes must not also appear in the page's root nodes. Tabs MUST NOT contain another tab module, a popup or a sticky action module anywhere below them. A child belongs to one container only; reusing content requires a shared-module reference or an independent copy. Shared references must not form dependency cycles. Expanded shared content counts toward the same depth and module limits. Spacers are limited to 0-160 px desktop and 0-96 px mobile by default, preventing accidental empty screens.

DES-006. Changing layout MUST preserve content values. Switching a promotion collection from grid to carousel keeps its items, IDs, actions and translations. If a setting is inapplicable to the new variant, the inspector explains that it is inactive; it must not silently delete the original value. Publication uses only active settings.

## Responsive contract

DES-007. Module layout MUST respond to the actual available container width. Named baseline bands are mobile below 768 CSS px, tablet 768-1023 and desktop 1024 or above. The required inspection widths are 320, 360, 390, 430, 768, 1024 and 1440 CSS px. Embedded content must be tested in a narrow container on a wide screen as well as on a narrow device. CSS container queries provide the relevant browser mechanism; see [MDN container queries](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Containment/Container_queries).

The responsive setting object contains mobile, tablet and desktop overrides for columns, item_width, gap, padding, alignment, stacking, image_ratio, crop_position and visible. Unspecified tablet values inherit the base; mobile-specific values do not unexpectedly change desktop. Preview must show the effective values, including inherited settings.

| Setting | Default behavior | Allowed variation |
|---|---|---|
| Width | Fill parent with configured maximum | 100%, grid span, or constrained max width |
| Height | Natural content height | Media ratio or safe minimum height; no text clipping |
| Images | Selected ratio and focal crop | Separate mobile image, contain or cover |
| Cards | Responsive grid | Swipe row with part of next card visible |
| Text | Reflow naturally | Stacked image/text arrangement on small widths |
| Actions | Remain readable and reachable | Stack buttons if a row cannot fit |

DES-008. Public content MUST avoid horizontal page overflow at the test widths. Intentional scroll regions, such as carousels and wide data tables, must be visually identifiable and keyboard reachable. Images keep their proportions; logos normally use contain, photos normally use cover. Media minimum heights may be set from 80 to 720 px desktop and 64 to 480 px mobile; content expansion takes precedence. A fixed-height image area must not impose its height on associated text.

Supported ratio presets are 21:9, 16:9, 3:2, 1:1, 4:5 and 9:16, plus original and auto where appropriate. Desktop and mobile assets may differ. Focal coordinates are normalized values from 0 to 1. The editor shows an uncropped original and the resulting crop at the selected ratio. Upscaling is not performed silently; low-resolution usage generates a warning with a suggested upload size.

DES-009. Card layouts use compact, regular and spacious density presets. Density changes padding and typography within readable limits, not content or action destinations. Mobile icon rails must remain swipeable rather than compressing all icons. Badge labels wrap or truncate only with an accessible full name. Long unbroken URLs or words must wrap without stretching the page.

## Interaction, motion and accessibility

DES-010. WCAG 2.2 AA is the accessibility target for public modules and the back office. Verification must combine automated checks with keyboard, zoom, screen-reader and contrast review; a successful automated scan alone is not acceptance. See [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/). The product's proposed minimum touch target is 44 by 44 CSS px, allowing an explicitly tested dense-layout exception.

Every actionable control needs a clear accessible name. Decorative images have empty alternative text; meaningful images require localized alternatives. Button and link roles must match behavior. Focus must be visible on all controls and must not be hidden behind sticky bars. The keyboard sequence follows the logical content order even when the visual arrangement changes.

DES-011. Carousels MUST support previous/next controls and keyboard access to every item. Autoplay is off by default. When enabled, it pauses on hover/focus and has a persistent pause control; reduced-motion preference disables automatic movement. The minimum interval is 5 seconds. Content must remain usable if animation or IntersectionObserver is unavailable. Tilt effects are cosmetic, disabled for reduced motion and coarse pointers, and never required to reveal text or actions.

Dialogs must have a title, close control, logical focus entry, focus containment, Escape dismissal where appropriate, and focus restoration. Only one campaign dialog is active per placement. A dialog within an iframe must stay inside that iframe unless a separately approved host adapter provides an overlay. Sticky actions must reserve content space and account for phone safe-area insets. No control may obscure the final content or the host platform's navigation.

DES-012. Preview states MUST include normal, keyboard focus, hover, pressed, loading, empty, validation error, disabled, expired and disconnected data, as applicable. A disabled control explains what is missing in the editor. Public output never displays a misleading working action when no destination or integration is configured. The designer chooses an accepted hide or explanatory-message fallback before publishing.

## Design acceptance

DES-013. The release checklist must cover each module variant at its minimum width, with both English and Amharic text, 200% text zoom, keyboard-only interaction and reduced motion. The same saved content should produce consistent preview and published output using the same renderer version. All tests start NOT RUN until evidence exists.

DES-014. A theme change must be previewable across a representative homepage, long guide, footer, card collection and dialog before publication. The review checks contrast, wrapping, icon visibility and spacing. Publishing cannot bypass required field validation merely because a preview looks correct. Any deliberate exception needs a recorded reason and an owner; acceptance is not inferred from a screenshot alone.
