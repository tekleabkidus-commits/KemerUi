# 12. Zplay reference analysis and migration guidance

## 12.1 Evidence and limits

The reference is the user's saved homepage from https://zplaybet.xyz/en/. The two uploaded archives, Zplay.bet_files.zip and Zplay.bet1.zip, contain saved pages and related files. The extraction records in references/extracted_homepage/SOURCE_MAP.json identify seven custom HTML blocks. All seven match byte for byte between the two snapshots. Their combined original payload is 788,651 bytes. Twelve embedded WebP images decoded successfully; seven copies of an embedded WOFF2 icon font were identified. Five original UI scripts and the adapted runtime passed JavaScript syntax checks. These are local source checks, not live-platform acceptance tests. [S01-S04]

The original HTML, seven untouched blocks, reusable script, embed wrapper, preview HTML, link inventory and prior validation records are included. A separate earlier observed-code note is included only as superseded historical context. The original uploaded archives remain unchanged and may contain unrelated third-party and browser-save material. Nothing inside those archives is automatically approved as a production dependency.

Live visual/browser interaction testing of the extracted preview was not completed in the earlier extraction: the available browser rejected local file URLs. The new documentation does not reclassify that result as a pass. No account, payment, game session, jackpot integration or provider back-office functionality was created by extracting the homepage.

## 12.2 Reference blocks mapped to the new CMS

| Captured block | What it contains | New CMS mapping |
|---|---|---|
| 01_top_menu.html | Product links and compact icon navigation | M03 icon_navigation; managed destination records; configurable mobile scroll/grid behavior |
| 02_telegram_strip.html | Branded Telegram call to action | M16 social_strip or M13 announcement; uploaded icon and configurable action |
| 03_tournament_hero.html | Tournament artwork, headline, decorative animation and action | M05 tournament_showcase with M01 hero variants; optional countdown only if real dates exist |
| 04_wallet_and_guides.html | Deposit/withdrawal buttons and bilingual help dialogs | M07 payment_actions plus M08 step_guide; approved destination/host adapter for operational actions |
| 05_bonus_slider.html | Ten promotional cards in a horizontal slider | M04 promotion_collection or M02 banner_slider; media library, per-card actions and expiry |
| 06_jetx_strip.html | A game-specific banner and destination | M06 game_showcase or M01 hero; supplied provider destination |
| 07_footer_and_guides.html | Support/social/payment links and help/legal text | Separate footer editor using supported content blocks; M15, M16, M20 and controlled guide references |

The new product should preserve the useful pattern of repeatable sections, strong calls to action, compact navigation and mobile-friendly cards. It must turn hardcoded text, media, colors, spacing, destinations and footer content into validated data edited in the back office. Changing a hostname alone does not create the route or service behind a button.

## 12.3 Details that must not be copied blindly

The captured main Withdraw buttons point to the same depositbetconnect page used by deposit actions. The guide's Get code action uses a separate withdrawal popup route. A migration must review those destinations individually; the new CMS has separate destination records for deposit and withdrawal, and tests must prove each action opens the intended service. [S03-S04]

Responsible gaming, Terms and Privacy in the captured footer are homepage fragment links. The corresponding legal content is not present in the extracted blocks. The new CMS must create real managed pages or use verified external destinations before publication. These text labels are not evidence that the legal documents exist. [S03-S04]

The original fixed IDs and repeated icon font copies suit a captured page but do not define a reusable multi-instance runtime. The production renderer must namespace instance IDs and handle several placements, locale changes, media loading and SPA reappearance. Repeated embedded data assets should move to versioned media delivery. The original CSS palette is a reference, not a fixed product theme.

The extracted reusable runtime waits for a mount, initializes the UI and cleans up when the mount is removed. Its README requires an explicit mount call when the host later recreates that placement. The new loader specification requires automatic remounting through an approved lifecycle strategy. Do not present the earlier reusable script as the completed CMS embed implementation. [S04]

## 12.4 Platform material outside the custom UI

The saved page includes platform bootstrap/application bundles, analytics, Cloudflare material, a live jackpot widget, a remote support widget and browser-save/extension artifacts. Those are separate from the seven custom homepage sections. The remote support integration includes account/session-related behavior; it is not a safe default dependency for a new independent CMS. The extraction intentionally excludes such integrations from the reusable presentation package. [S02-S04]

The CMS must use approved documented adapters for any host-native popup, account-dependent action or provider feed. It must not read host tokens, intercept unrelated application traffic or reproduce private provider behavior. A game card may link to an existing game; it does not supply a game engine. A payment action may open an authorized service; it does not operate a wallet.

## 12.5 Suggested first reference page

Create a new brand-owned page with an icon-navigation row, Telegram/support strip, campaign hero, deposit/withdrawal action panel with guides, promotion carousel, a game feature strip and the standard footer. Use the owner's approved branding and destinations. Seed demonstration content with a visible demonstration status. Do not reuse old prize values, campaign dates or third-party links as live promises.

The design reference includes desktop and mobile arrangements for this pattern. Mobile uses natural text height, readable labels, scroll controls where necessary, and stacked action panels. The page editor lets staff replace each image, set its focal point, change the palette and spacing, choose a module variant, and decide whether to attach the standard footer.

## 12.6 Reference provenance and preservation

| File | SHA-256 |
|---|---|
| Zplay.bet_files.zip | 7c1eb2b718b38b72d9428fc765bb0bbbef0c031052f6030fa9e49bc496ad3b23 |
| Zplay.bet1.zip | 77fa9d7b2ebaab112ba9f3ea425bf399015ddb78246b2760b9be2cd49f5c9912 |
| ZplayBet_Homepage_Code.zip | 1f09dc0918d84d1fca22f02e9ca312c7355b77647532d93c5ee57d5ac531c49c |

The documentation ZIP contains these original archives under references/original_uploads and references/prior_deliverables, plus an expanded extracted_homepage folder for convenient review. references/REFERENCE_MANIFEST.json records the copied paths, byte counts and checksums. These files are reference inputs, not an installation step for the future application. Preserve them separately from new CMS source code so changes to the implementation remain reviewable.
