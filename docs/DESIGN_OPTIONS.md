# Visual module library and numbered design options

## Create a page with samples

In Kemer Studio, open a page and use the module library in the editor. Each module has an illustrated thumbnail. Choose a thumbnail to open a working preview, select its layout, and choose a design and animation where available. The preview supports phone, tablet and desktop widths. **Add this module** inserts editable example copy and artwork with fresh identifiers.

All 28 module families and 86 original layouts are retained. Two later layouts, **Slim bar** and **Tickets**, make 88. Search accepts module names, IDs, layout names, new design names, animation names, and the original promotion references D04, D06, D08 and D09. The Module gallery also exposes the new designs.

The samples are editorial starting points. Configure destinations, uploaded media and provider resources required by a module before publishing. Sample data in picker previews does not create a provider connection or write synthetic records to a brand. Existing saved pages are not rewritten.

## Numbered customization groups

All 28 original module family display names now begin with **1.** (for example, **1. Hero banner** and **1. Support/contact panel**). The prefix is used by the module picker, gallery, editor labels and module selectors. Stable module IDs, type keys and the 86 original layout keys are unchanged. User-created resource names and page titles are not rewritten.

These are presentation presets within existing modules. They do not replace the existing module IDs and layout keys. There are 34 unique design presets and five independent animation choices in each of six groups. The Social Banners collection is also available to M15 Support/contact panel, reusing the same approved five designs and animations.

| Number and name | Existing module | Preferred layout | New designs | Animation choices |
| --- | --- | --- | ---: | ---: |
| 1. Category Navigation | M03 · `icon_navigation` | `rail` | 5 | 5 |
| 2. Payment Banners | M07 · `payment_actions` | `compact_strip` | 5 | 5 |
| 3. Countdowns | M14 · `countdown` | `inline` | 5 | 5 |
| 4. Social Banners | M16 · `social_strip`; also M15 · `support_panel` | `single_strip`; support `large_card` | 5 shared | 5 shared |
| 5. Floating Sticky Banners | M28 · `sticky_actions` | `floating` | 5 | 5 |
| 6. Promotion Cards Carousel | M04 · `promotion_collection` | `cards_carousel` | 9 | 5 |

### Moving background

Every section that paints a panel of its own has **Moving background** in the Motion tab, with the same choices as the promo designs. It is off until one is chosen, stays behind the words and pictures, rests while the section is out of view, and is calm for visitors who asked for less motion.

### Colors and picture of the ready-made banners

The ready-made versions of Payment, Countdown, Social and Floating Sticky Banners keep their own colors until the section chooses a background, text or accent color. The accent color is used for the main button, the small line and the emblem, with black or white ink chosen for contrast. **Banner icon** in the Image tab replaces the drawing in the emblem with a bundled icon or an uploaded picture.

### 1. Category Navigation

| Design option | Original sample | Animation option |
| --- | --- | --- |
| 1. Floating Circles | — | 1. Floating |
| 2. Soft Pulse | — | 2. Soft Pulse |
| 3. 3D Flip Cards | — | 3. 3D Flip |
| 4. Gentle Swing | — | 4. Gentle Swing |
| 5. Light Sweep Tiles | — | 5. Light Sweep |

The two columns are independent choices; an animation can be used with any design in this group.

**The games of every new section.** A new games row and a new games showcase start with the same fifteen games, with the same pictures and names: Sport, Live Sport, Aviator, Fast Keno, JetX, Chicken Road, Zeppelin, Maestro, 777 Coins, Bingo Star, Multi Hot 5, Egyptian Legends, Habesha Fortune 5, 3 Roaring Bells and Fruity Wilds. They are the first fifteen games in `contracts/bundled_icons.json`, so changing that order changes the start of every new section. Each of them has its `link` there, a [short link](STUDIO_UI.md#links-that-follow-the-website) to its own page on the website, and a new section has these links from the start. Sections that were saved before keep their own cards. In a circle, a game whose name would be cut off uses its `round` picture. In the showcase each game has a **Game picture** in the Image tab, and an uploaded image takes its place.

### The quick menu

**Add section > Quick menu** adds one slim row of four buttons: Sport, Live sport, Games and Deposit. It is the layout **Slim bar** of the icon navigation, so its words, icons, links and sizes are edited like those of any section. It starts with English or Amharic words, and with or without animation (**Motion > Animation** changes that later). With animation every drawing has a movement of its own, one after the other, and a phone that asks for less motion keeps only the ring around the live sign.

The links are short, such as `/en/sport/live`, so they follow the domain of the player. They were seen on KemerBet: for another website check them, above all the one of Deposit, which is the number of a page there.

One button stands out. Turn **Highlight** on or off for a button under **More**. The accent color fills it, in Kemer green until one is chosen, and its letters turn black or white. With more buttons than fit, the row can be swiped. The drawings are four files of at most 3 KB in `public/design-presets/quick-menu`, and can be chosen as icons in the other layouts too. `resources/js/quick-menu.ts` holds the words and links, `resources/js/quick-menu.css` the look, and `tests/quick-menu.mjs` and `tests/quick-menu-browser.mjs` check them.

### The quick access

**Add section > Quick access** adds a ticket each for Deposit, Withdraw and Support. It is the layout **Tickets** of the icon navigation. The large part of a ticket leads to the place. The torn end of Deposit and of Withdraw opens the video of how it is done. It starts with English or Amharic words, and with or without animation (**Motion > Animation** changes that later). With animation a note goes into the wallet and then another one comes out.

Choose a ticket to change its name, the **Line under the name**, its icon and its link, and the **Words on the video button** and **Link of the video**. A ticket without those words or that link has no torn end. The ends show in this layout only. The accent color is the color of the video sign, and the tickets keep their three colors in the order they stand.

The links of Deposit and Withdraw are short, so they follow the domain of the player. They were seen on KemerBet, where `#withdraw` opens the part for withdrawing on the page of the agents. The videos and Telegram are other websites, so they have full addresses. Every link opens in the same tab. `resources/js/quick-access.ts` holds the words and links, `resources/js/quick-access.css` the look, and `tests/quick-access.mjs` and `tests/quick-access-browser.mjs` check them.

### 2. Payment Banners

| Design option | Original sample | Animation option |
| --- | --- | --- |
| 1. Wallet Levitation | — | 1. Wallet Levitation |
| 2. Card Fan | — | 2. Card Fan |
| 3. Traveling Outline | — | 3. Traveling Outline |
| 4. Soft Spotlight | — | 4. Soft Spotlight |
| 5. Layered Depth | — | 5. Layered Depth |

The two columns are independent choices; an animation can be used with any design in this group.

### 3. Countdowns

| Design option | Original sample | Animation option |
| --- | --- | --- |
| 1. Split-Flap Clock | — | 1. Split-Flap |
| 2. Rolling Digits | — | 2. Rolling Digits |
| 3. Orbit Marker | — | 3. Orbit Marker |
| 4. Time Ribbon | — | 4. Time Ribbon |
| 5. Prism Glow | — | 5. Prism Glow |

The two columns are independent choices; an animation can be used with any design in this group.

### 4. Social Banners

| Design option | Original sample | Animation option |
| --- | --- | --- |
| 1. Paper-Plane Drift | — | 1. Paper-Plane Drift |
| 2. Signal Ripple | — | 2. Signal Ripple |
| 3. Community Orbit | — | 3. Community Orbit |
| 4. Message Lift | — | 4. Message Lift |
| 5. Aurora Glide | — | 5. Aurora Glide |

The two columns are independent choices; an animation can be used with any design in this group.

Support/contact panels expose these same five choices at the module level and on each channel. Service hours, response notes, approved destinations, text and unconfigured-channel warnings remain visible. Existing support panels keep their original layout until a presentation option is selected.

### 5. Floating Sticky Banners

| Design option | Original sample | Animation option |
| --- | --- | --- |
| 1. Levitating Dock | — | 1. Levitating Dock |
| 2. Soft Landing | — | 2. Soft Landing |
| 3. Comet Outline | — | 3. Comet Outline |
| 4. Blooming Companion | — | 4. Blooming Companion |
| 5. Aurora Halo | — | 5. Aurora Halo |

The two columns are independent choices; an animation can be used with any design in this group.

### 6. Promotion Cards Carousel

| Design option | Original sample | Animation option |
| --- | --- | --- |
| 1. Neon Arena | D04 | 1. Smooth Slide |
| 2. Champions Ticket | D06 | 2. Floating Glide |
| 3. Stacked Depth | D08 | 3. Cascade Reveal |
| 4. Panorama Rail | D09 | 4. Gentle 3D |
| 5. Pocket Tiles | D10 | 5. Light Sweep |
| 6. Paper Cut-out | — | |
| 7. Sunburst | — | |
| 8. Color Blocks | — | |
| 9. Night Lights | — | |

The two columns are independent choices; an animation can be used with any design in this group.

The five approved promotion designs are numbered 1–5, with D04/D06/D08/D09/D10 retained for identification. Pocket Tiles adds the compact tile layout with a rounded artwork window. Stacked Depth and Panorama Rail remain options 3 and 4. Paper Cut-out, option 6, has a lower card on which the person stands taller than the card, with the white edge of cut paper. It uses the cut-out pictures in `public/design-presets/cutouts`, which exist for the three ready pictures with a person (10% Cashback, 2 Goals Ahead and Live Cash Out). Other ready pictures are shown whole on the lower card, and an uploaded picture stays inside it. The small label is left out on a person when it only repeats the large one. Every design works with all five animations and all 14 promotion samples; design and motion can also be chosen independently for each card.

Sunburst, Color Blocks and Night Lights, options 7 to 9, are the **color cards**: a drawn background in bright colors, a person with the white paper edge who stands taller than the card, and a small box in which the bonus is played before its words appear. Each sample artwork brings its own colors, person and animation. With one of these designs a card has three more settings: **Person** in the Image tab (the six pictures made for that bonus come first, 60 in all, or no person), **Animation in the box** in the Motion tab (15, or words only), and, where the animation shows one, its word (WIN, LIVE or HALF) in the Content tab. The numbers in the animations are samples. `contracts/promo_cards.json` holds the choices, `resources/js/promo-cards.ts` the backgrounds, and `resources/js/promo-scenes.ts` the animations, which are drawn in code. The pictures are in `public/design-presets/people`, about 11 KB each as AVIF, with three pixels for each pixel of the card for sharp phones (the small one, for plain computer screens and for saving data, has one and a half), and 19 KB as WebP for the oldest phones. A picture is fetched when its card comes near, the animations when the first card comes into view, and a card out of view rests. For visitors who asked for less motion the words stand still. An uploaded picture takes the place of the background and the person. `tests/promo-cards.mjs` and `tests/studio-cards.mjs` check all this.

Every sample card has a **very short description** under its name. A card without a Summary shows the ready English line of its bonus (`support` in `contracts/promotion_presets.json`) as long as its title and its large value are still those of the sample, so that the line stays true. **Short descriptions on all cards** in the Content tab (Editing: Whole section) changes all ready lines to English or Amharic (`contracts/promotion_lines.json`) with one press; words that somebody wrote stay.

## Module and card settings

In **1. Animated icon navigation**, **Design**, **Image shape** and **Animation** apply to every card, including cards in older drafts with individual overrides. Select a card to edit its own image, label, badge or destination. Other module families that support per-card design and animation retain those overrides.

All 28 module types have a **Background** setting in **Design**. Choose **Transparent** to show the page or host site behind the module. Choose **Solid color** and use **Background color** to pick a fill. **Theme default** or **Reset background** removes just that module’s override. The same choices are available in the module gallery and when adding a module.

This setting applies to the whole module, even while a card is selected. Cards, buttons and images retain their own artwork. For a solid background, text on the module uses black or white unless a text color is set. In Studio, a checkerboard shows transparency in standalone previews. Published modules never display the checkerboard.

In **Animated icon navigation → Motion**, turn on **Auto slide** to switch to Rail and set the interval from 1 to 20 seconds. **How it slides** offers one card at a time, or a steady flow that goes round without an end, where the seconds are the time one card takes to pass. Switching to Grid or Pill turns off Auto slide. Automatic motion pauses when hidden, outside the viewport, hovered or focused. A tap doesn't stop anything for good: a sliding row goes on about two seconds later. Phones and computers that ask for less motion get a calm version, in which one part of each animated card moves a little, and rows don't slide by themselves.

## Size

Every section has a **Size** tab. It changes the whole section at once (**Everything together**, or Small, Normal and Large), the box alone (**Box width**, and the space above, below and at the sides), and the parts that the section has: words, icons, the height of its pictures, the width of its cards and the space between them. Games have exact sizes: picture width, the height when **Keep the shape** is off, the space between the pictures, and the size of the names. One number counts for all pictures. Each change shows on the page at once, also by pulling the green handles there.

Only chosen sizes are saved, in `style.size`, so a section that nobody resized stays as its design has it. A number outside the range becomes the nearest possible one and never stops saving. Phones follow the same sizes until **Same size on both** is turned off. Pictures of games fill their place from edge to edge, without a line around them. `resources/js/size.ts` holds what each section offers, and `tests/size-menu.mjs` tries every control on every layout and design.

A rail with a design is compact on its own: the cards stand close together, in circles as well as full images, the box ends 10 pixels below the names, and featured cards show no star. This also applies to rows made earlier, once their page or section is shown again.

Studio previews retain the navigation controls. Published pages and embeds omit the arrows, counts, dots, playback buttons and horizontal scrollbars. Visitors can swipe or drag horizontally and use the left and right arrow keys on a focused rail or slideshow. Space toggles autoplay on a focused slideshow or sets whether a rail resumes after focus leaves.

Existing module background, text and accent colors still apply. Uploaded images use the existing focal point, crop and alternative-text settings and take precedence over bundled sample artwork.

## Typography by text type

In **Design**, expand **Typography by text type** and select a text type. The choices follow the module. A promotion can have different settings for its heading, card titles, descriptions, badges, amounts and units. A FAQ has separate question and answer controls. These choices apply across every matching item in the selected module, even while a particular card is selected. New items inherit the same settings. Text in other modules, including modules nested inside tabs, keeps its own styling.

Set the font family, size, weight, bold, italic and color independently. **Inherit** keeps the existing design for that property. **Reset text type** clears only the selected type. Optional text appears when that field has content.

## Optional brand logo and corners

Brand appearance now includes the approved Studio controls for a reusable logo and **Square (0), 8, 16 or 24 px** corners. Both settings remain absent until selected. Removing either choice restores the prior defaults; existing records are not backfilled.

Choose a ready image from the current brand's media library for the logo. The brand preview shows it as editorial context. **Use brand logo** in an image inspector copies that normal image reference into the selected field, where its alternative text, fit and focal point can be edited independently. Choosing a brand logo alone does not insert a public header or replace any module's artwork. Nondecorative logos require descriptions in the brand's enabled languages before settings publication.

The logo uses the same private-media, publication, replacement and retained-history protections as other uploaded images. Settings previews and published artifacts capture its renditions. Replacing the logo changes drafts; reviewed publication updates current unpinned consumers while earlier artifacts retain their original logo. A simple brand clone omits the source logo. A reviewed clone copies and remaps it only when its media is selected, preventing references to another brand's files.

Corner radius is an opt-in default for the **page outer surface and ordinary module outer sections**. With the brand option enabled, an explicit page radius takes precedence over the brand default, and explicit module or responsive radius takes precedence for that module. Custom preset sections, popup and sticky surfaces, and the internal shapes of existing cards keep their own design. No global card radius rule is added. Without the new brand radius field, legacy page/module styling and markup remain unchanged.

## Motion for every original module

Every original module now has five opt-in motion choices. The seven families with specialized presentation collections keep their existing motion names and behavior. The remaining 21 families offer:

1. Smooth Slide.
2. Floating Glide.
3. Cascade Reveal.
4. Gentle 3D.
5. Light Sweep.

These choices move or highlight the existing module content; they do not choose a new layout or replace its visual design. **No animation** remains the default. Generic motion uses the same section element and adds no layout wrapper. Motion pauses outside the viewport, when the document is hidden, and during pointer or keyboard interaction. A device that asks for less motion gets a calm version. All listeners and observers are removed when the module unmounts.

## Fourteen promotion samples

New promotion collections start with all 14 cards. Existing collections can append one sample using **Add sample card**, or append the complete set using **Add all 14 samples**, subject to the existing 30-card limit. Existing cards are not replaced.

1. Cashback 10%.
2. 2 Million Birr Daily Gifts / 60 Million Birr monthly.
3. 2 Goals Ahead.
4. Big Odds.
5. Auto Cash Out.
6. Partial Cash Out.
7. 1000% Accumulator Bonus.
8. Sport 1 Game Loss Cashback.
9. Live Cash Out.
10. Big Odds — alternate artwork.
11. Single Boost.
12. Bet Builder — up to 1000 odds in one game.
13. Bet Builder Boost.
14. Edit Your Bet.

Choosing another **Sample artwork** for a card also changes the words that are still those of the earlier sample. Words that were edited stay.

The two Big Odds entries remain separate, matching the requested list. Sample artwork is bundled with the application; editors can replace it with their own media.

## Existing module inventory

| Module | 1. Family | Existing layouts |
| --- | --- | --- |
| M01 | 1. Hero banner | Image Overlay; Image Left; Image Right; Image Only; Text Only |
| M02 | 1. Banner slider | Full Bleed; Rounded; Split |
| M03 | 1. Product and icon navigation | Rail; Grid; Pill; Slim bar; Tickets |
| M04 | 1. Promotion collection | Cards Grid; Cards Carousel; Compact List |
| M05 | 1. Tournament showcase | Prize Hero; Compact Card; Tier List |
| M06 | 1. Game or provider showcase | Art Grid; Horizontal Rail; Provider Logos |
| M07 | 1. Deposit and withdrawal action panel | Two Buttons; Stacked; Compact Strip |
| M08 | 1. Step-by-step guide | Vertical; Cards; Compact |
| M09 | 1. FAQ accordion | Single Open; Multiple Open; Grouped |
| M10 | 1. Text and editorial section | Plain; Callout; Split |
| M11 | 1. Image gallery | Grid; Masonry; Carousel |
| M12 | 1. Video section | Player; Split; Poster |
| M13 | 1. Announcement strip or ticker | Static; Ticker; Dismissible |
| M14 | 1. Countdown campaign | Digits; Inline; Card |
| M15 | 1. Support/contact panel | Large Card; Compact; Channel Grid |
| M16 | 1. Telegram and social strip | Single Strip; Chips; Cards |
| M17 | 1. Tabbed content | Underline; Pills; Vertical |
| M18 | 1. Comparison or benefits table | Table; Cards; Benefits |
| M19 | 1. App/download card | Split; Compact; Qr |
| M20 | 1. Legal and responsible-gaming section | Compact; Full; Links |
| M21 | 1. Leaderboard | Table; Podium; Cards |
| M22 | 1. Results or winners list | List; Cards; Table |
| M23 | 1. Statistics panel | Tiles; Strip; Large |
| M24 | 1. Agent directory | Cards; List; Featured |
| M25 | 1. Shop/location directory | Cards; List; Map List |
| M26 | 1. Contact or feedback form | Stacked; Two Column; Compact |
| M27 | 1. Popup or drawer campaign | Modal; Bottom Sheet; Side Drawer |
| M28 | 1. Sticky action bar | Bottom; Top; Floating |

## Compatibility and verification

Optional settings are allowlisted in the existing draft/publication contracts and all mirrored module schemas. Unconfigured existing modules retain their previous rendering. The deployment contains no database migration, dependency lockfile change or change to application keys.

New tests cover starter drafts for all 86 variants, all 170 unique design/animation combinations, plus all 25 combinations on Support/contact panels, inherited and overridden card choices, the 14 promotion samples, uploaded-image precedence, bundled artwork and publication prerequisites. PHP integration tests exercise draft persistence and rejection of unknown options. See the pull request and its Verify run for the executed results.

This update does not change the global product acceptance or production-readiness registers.
