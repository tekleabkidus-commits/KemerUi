# Promo codes

A promo code is entered once, with its amount, rule, design, start and end. From its start to its end the **widget** and the **pop-up** show it on the website. Nothing is pasted or published again. The place **Promo codes** in the [Studio](STUDIO_UI.md) holds everything about it, and **Personal codes** holds the codes of single players. Only people who may publish can change them.

## What players see

| Moment | Widget | Pop-up |
| --- | --- | --- |
| A code is live | Amount, code, rule, time left and Redeem | The same, once for each code or on every visit |
| A player has a personal code | That code in its premium design | The same on every visit, until it is redeemed or has ended |
| A code is planned | Countdown to it. The code itself stays secret | Nothing |
| Nothing is planned | A waiting message, or the wish of a holiday | Nothing, or the wish when its holiday asks for one |
| Promos are off | The waiting message | Announcements only |

Two codes for everyone may show at the same time. The server refuses a third one, and the Studio offers the next free time. Times are typed in Ethiopian time (GMT+3), and the Ethiopian clock stands beside them.

What shows together is **slides in one pop-up**: announcements first, then personal codes, then the codes for everyone. The player moves them with the arrows or with a swipe, and nothing moves by itself. Each part keeps its own rule for how often it opens, and "once" counts only when its slide was in view. One part alone has no arrows.

## Designs

The ready designs are in groups: football, holidays and other. Football has five clubs, each with a happy and a sad bonus, a match day and the Champions League. No crest, kit, sponsor or player is drawn. A design has words for a bonus and words for a wish without a code. Its shape, colors, words and picture can be changed, and it can be copied.

`contracts/promo_defaults.json` holds the ready designs. A brand that already has settings gets the designs of a newer round once, listed in `contracts/promo_ready.json`, and keeps every change of its own. The night stadium is a picture in `resources/js/promo/scenes`. The browser loads it only while a design with it shows. Another design in the same stadium needs its own picture, one line in `art-more.ts`, and the shape `ucl`.

## Holidays

Every holiday has its days, its wish, its design and a switch for a wish pop-up. The Studio warns 3, 5, 7, 10 or 14 days before a holiday, and offers to fill in a promo code or a banner for it. Nothing is published by itself. The warning goes away when a code or a banner is planned for those days, or with **Not this time**. The dates to 2030 are in `contracts/holidays.json`. Muslim holidays follow the moon and can move by a day, so the Studio says to check them.

## Announcements

An announcement is a plain pop-up for any message: a picture, a note and a button. Each can be left out. The note has bold, italic, underline, a big line and links. It is stored as plain data and never as HTML, and links are https only. The button is a switch with its words and one full link. An announcement can't be on while it is empty, or while its button is on without a link. A picture of 1080 × 732 fills the width, and it is shown whole in any shape.

## Personal codes

1. An Excel file is uploaded, with the columns of the sample file: player ID, promo code, amount, design, start, end, message and rule. The browser reads it, and marks every row with a mistake. Only good rows are saved, after a press.
2. A code belongs to one row, and every code is different. It shows until it is redeemed or until its end. Without an end of its own it ends after 7 days, which can be changed.
3. A new file adds codes. A code that is already in the list is updated.

The list is visible only to people who may publish. A website gets the codes of one player ID at a time, and never the list. 90 days after its end, a code and its player ID are deleted.

**How a player is known.** The Redeem script reads the ID from the `player` item that the website keeps in the browser, or from the ID that the website shows. It reads nothing else from that item: no name, no email and no sign-in. It asks again when the player signs in or out.

**What this can't prevent.** A browser can claim any player ID. So an answer holds only the bonus itself, one phone may name only a few IDs in an hour, and a mobile network has a wider limit. What really protects a bonus is that the betting website accepts each code once. A report that a code was redeemed counts only for a code that it spells out, so nobody can remove the codes of others without knowing them.

## A redeemed code goes away

When the website's own form gives an answer that is filled in under Settings, the code disappears for that player on every device. This also works when the player types the code into that form without our button. For a personal code it means that the code is over. A code for everyone goes away for that player only. An answer that isn't filled in changes nothing.

## The clock and the secret

Only the clock of the server decides which code is live. The frame asks again a moment after the time at which something changes, and once a minute otherwise. When the server doesn't answer after a code has ended, the frame shows the waiting message rather than the old code.

A code that hasn't started is never in an answer to a visitor. Staff who may not publish see that a code is planned, and not which.

## The three embed codes

| Code | Where | What it does |
| --- | --- | --- |
| Widget | Where the widget must stay | A plain frame, full width, without a script |
| Pop-up | In the pop-up of the website builder | Opens the pop-up on the page, and closes the one of the builder at once |
| Redeem script | Once for the whole website | Fills in the website's own form after Redeem, sees a code that is redeemed there, and names the player to our frames. The pop-up code already holds it |

Codes that were pasted before personal codes existed keep working, with one code at a time. The newer parts need the pop-up code and the Redeem script of today, pasted once.

The website must be in **Settings › Websites**. A page made in Kemer UI gets the widget with **Add section › Promo code**. The page holds only its place, so it can't be edited there, and it follows new codes without being published again.

The pop-up closes with X, with a tap outside and with Esc. It opens only after the visitor's first tap or scroll, for every visitor in the same way. The page behind it stays as it is: nothing is removed, hidden or redirected, and the address doesn't change. The frames themselves are marked `noindex`. When Kemer UI can't be reached, there is nothing to show, or the script fails, nothing opens and the pop-up of the builder still closes.

## Redeem

1. The player taps Redeem once.
2. The script on the website opens the website's own promo form, fills in the code and presses its button, once. It never tries again by itself.
3. The website shows its own answer. The widget shows a result only when the words of the website match one of the **answers** in Settings. Every other answer reads "see the result in the website's window".

The script never reads or sends the sign-in of the player, and never calls the website's own server. It listens only to Kemer UI's address and to frames that are really ours, and it accepts only a code that shows at that moment. When the player isn't signed in, the website shows its sign-in and the widget claims nothing.

When the script is missing, doesn't answer within 1.5 seconds or can't find the form, the code is copied and the redemption page opens. The route, the selectors, the link and the answers are settings, because the website can change them.

## Requests

For staff, under `/api/v1/studio/brands/{brand}/`:

- `GET/PUT promo`: rules, designs, messages, holidays, announcements and settings as one [document](../contracts/promo.schema.json), with `If-Match`.
- `POST promo/codes`: one or many codes, all or none.
- `PUT/DELETE promo/codes/{id}`: one code, with `If-Match`.
- `GET promo/holidays`: the holidays to warn about. `DELETE promo/holidays/{holiday}`: not this time.
- `GET/PUT promo/personal`: the switch, the days, the words of the three designs, and the players that a search finds.
- `POST promo/personal/codes`: the good rows of a file. `PUT/DELETE promo/personal/codes/{id}`: one of them.

For websites, under `/embed/promo/{brand}/`, never stored by a cache:

- `state`: which pop-ups to open and how to redeem. Other websites than the allowed ones can't read it.
- `view`: what the widget shows now, and when that changes.
- `player`: the same for one player ID, sent in the body and never in the address.
- `redeemed`: the website has answered a code.
- `widget`, `popup`, `own`, `notice/{name}`: the frames. Only allowed websites can show them.

## Going live

Migration `000016` added the tables `promos` and `promo_codes`. Migration `000017` adds `promo_personal`, `promo_players` and `promo_redeemed`. Neither changes another table or an existing page. The settings of a brand get the new designs, holidays and announcements when they are read, and are stored that way at the next save. The older notice becomes the first announcement, with its words, its switch and its link.

## Checks

`tests/Feature/PromoTest.php` and `PromoPersonalTest.php` cover roles, times, secrecy, limits and refusals. `tests/promo.mjs` covers the rules of the Studio without a browser. `tests/studio-promo.mjs` and `studio-personal.mjs` work through the Studio. `tests/studio-promo-site.mjs` pastes the three codes into a made-up betting website (`tests/promo-site.mjs`), on phones and computers.
