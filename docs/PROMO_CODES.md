# Promo codes

A promo code is entered once, with its amount, rule, design, start and end. From its start to its end the **widget** and the **pop-up** show it on the website. Nothing is pasted or published again. The place **Promo codes** in the [Studio](STUDIO_UI.md) holds everything about it, and **Personal codes** holds the codes of single players. Only people who may publish can change them.

## What players see

| Moment | Widget | Pop-up |
| --- | --- | --- |
| A code is live | Amount, code, rule, time left and Redeem | The same, twice for each player and twice again after 12 hours. Both numbers are settings |
| A player has a personal code | That code in its premium design | The same, as often as a code for everyone, until it is redeemed or has ended |
| A player has redeemed a code | The same card, without a button, for 24 hours | Nothing |
| A code for everyone is over | The same card with “Bonus finished”, for 24 hours | Nothing |
| A code is planned | Countdown to it. The code itself stays secret | Nothing |
| A holiday | Its wish, with the countdown when a code is planned too | Nothing, or the wish when its holiday asks for one |
| None of these | A feature of the website | Nothing |
| The pop-up is off, under Settings › Pop-up and countdown | Everything as above | Announcements and holiday wishes only |
| Promos are off | The wish of a holiday or a feature | Announcements only |
| Everything is stopped | The time of the next code, the wish of a holiday or a feature | Nothing |
| The features are off | The waiting message | Nothing |

Two codes for everyone may show at the same time. The server refuses a third one, and the Studio offers the next free time. Times are typed in Ethiopian time (GMT+3), and the Ethiopian clock stands beside them.

What shows together is **slides in one pop-up**: announcements first, then personal codes, then the codes for everyone. The player moves them with the arrows or with a swipe, and in the pop-up nothing moves by itself. Each part keeps its own rule for how often it opens, and "once" counts only when its slide was in view. One part alone has no arrows. The **widget** has slides too: what can still be redeemed first, the newest code before the others, then the countdown or a wish when nothing can be redeemed, and then what was redeemed or is over. These move by themselves, and rest while somebody touches them, out of view, and for a visitor who asked for less motion.

**How often** the pop-up opens is counted for each player account and each code, in the player's own browser (`promo/opens.ts`). A new code starts a new count, and so does another account on the same phone. The website script opens the pop-up by itself, on every page, so the builder's own rule for its pop-up isn't needed.

**A code ends by itself** when the website refuses it for 1,000 different players one after the other. That number is a setting. Only presses on our own button count, and only for codes for everyone: the frame tells each press at once (`tried`), and the answer comes from the Website script (`redeemed`), because the betting website often closes the frame before it answers. The Studio then warns in red for a day, also in Updates. One player who gets the bonus, or is asked for a deposit first, starts the count again. Ten players with one network address count at most, and the address is kept as a keyed hash until the code is over. The list then says so, and switching the code on starts it anew. **For how many players** a code is starts with 20,000, a setting. The finished card says that number only when the code is used up: the website refused it for so many players, or a person ended it. Who switches a live code off is asked **Hide this code from the site?** With Yes it disappears from the widget too, at once and without a finished card, as for a test. It also has to have worked for at least one player. Nothing is counted for it, because codes are also used without our button.

## Designs

The ready designs are in groups: football, holidays and other. Football has five clubs, each with a happy and a sad bonus, a match day and five nights of the Champions League. No crest, kit, sponsor or player is drawn. A design has words for a bonus and words for a wish without a code. Its shape, colors, words and picture can be changed, and it can be copied.

Every design has a **moving background** that fits its event: fireworks for New Year, lanterns for Muslim holidays, snow, water, candles, flowers, hearts, confetti for a win, soft rain for a loss, coins for everyday codes, and money raining for Big money. Another one, or none, can be chosen with the design. In the football designs the ball also flies into a goal. In the club designs the fans swing the name of their club: when the club won, the fan lowers the scarf to see the ball go in and then jumps, and when it lost, the ball comes back from the corner of the goal. All of it is HTML, SVG and CSS that comes with the frame: `resources/js/backdrop.ts` and `promo/moving.ts` for the backgrounds, `promo/acts.ts` for football. Only `transform` and `opacity` move. It rests while it is out of view or while the pop-up is closed, and a visitor who asked for less motion gets a calm version without flying parts.

Every card with a code has a **gift box** that says ቦነስ. It keeps opening, and what comes out fits the event: the star for Genna, a firework for New Year, a ball for a win, a heart for a loss, a crown for VIP. It stands beside the words and never on the picture: in the pop-up and in the wide widget beside the amount, and in the narrow widget beside the code. It stays while a bonus can still be had and after it was won. It is not there after a refusal, and not on announcements, wishes, waiting messages and countdowns. A design without a moving background, and a visitor who asked for less motion, get the box standing open. The word is under Settings › Small lines on every card. `promo/gift.ts` holds the boxes, by the artwork of a design, so a copy of a design keeps its box.

`contracts/promo_defaults.json` holds the ready designs. A brand that already has settings gets the designs of a newer round once, listed in `contracts/promo_ready.json`, and keeps every change of its own. In round 2 the redeem button of the ready designs changed to “{amount} ብር ስጠኝ”; words that somebody wrote stayed. The nights of the Champions League are pictures in `resources/js/promo/scenes`. The browser loads those of a design only while that design shows. Another night needs its own pictures, one line in `art-more.ts`, its colors in `promo.css`, and the shape `ucl`.

## The features

One feature of the website is explained in three small pictures: one after the other on a phone, beside each other on a computer. Each time the page opens, the next one of the list shows, and it stays while the page is open. Two widgets follow the same list:

- **The widget of the features** stands on a page by itself (**Add section › Features**, or its own code for another website). It shows while the promo widget has a code, a countdown or the wish of a holiday, and on a page without a promo widget. It hides, without a gap, while a promo widget on the same page explains a feature itself.
- **The promo widget** explains a feature without a code, a date or a holiday. A switch turns this off, and the waiting message shows again.

Only people who may publish change the features, in the place **Features**: the order, a switch for each one, the words, the drawing and where the button leads. The ready buttons have [short links](STUDIO_UI.md#links-that-follow-the-website), so they follow the website to a new domain. A feature that counts only in some competitions has them in a list (`only`, one on each line): the card says how many there are, and a tap opens all of them. A feature can be on only when all its words are there. Players rely on these words, so nothing goes in that the brand has not confirmed.

The browser of the visitor chooses (`promo/visit.ts`). It remembers which ones it has shown, so nobody sees one again before all the others, and never the same one twice in a row. Somebody new starts anywhere in the list, so that the first ones are not seen more often. A feature has had its turn only when it was really drawn, and both widgets of one page agree on the same one. The server sends everybody the same list, so this costs no request and no kept answer. A browser that keeps nothing for a frame of another website gets any of them. The settings still hold `first` and `from` from the time of one feature a day: only an older version reads them.

The drawings are code, in `promo/feature-art.ts`: no photo, no logo and no kit of a club. A new drawing needs three pictures and a color there, a name in `promo/feature.ts` and its key in the contract. Both widgets are frames of ours, so they find each other in the tab and tell each other (`promo/together.ts`), also when they stand in different places of the website. That follows what this player sees: after a player has redeemed the live code, the promo widget explains the feature and the other one hides. A page of Kemer UI closes the place of the hidden widget (`feature-section.tsx`), and its loader makes the page shorter. The code for other websites does it with a few words of script. In the editor the widget always shows.

The promo widget loads the drawings, their styles and their movement (`feature-day.ts`) only when it shows a feature. The widget of the features (`feature-frame.ts`) is a small page without the code of the promos. It gets all the features with it and never asks the server again. The movement rests while the widget is out of view. A visitor who asked for less motion moves from picture to picture by hand.

## The winners of the Fast Games

**Add section › Winners**, or its own code under **Embed codes**, shows the daily winners in green and the monthly winners in yellow below them, as one widget that passes by. Each player stands once, with the best win. Wins are never added together, and a sum is rounded down. The label is the day or the month of the wins in the list, never "today", because the website's daily list starts a new day a little after midnight.

The list is the public one that the website shows to everybody under Fast Games: `GET /siteapi/Statistics/GetTopWinners`, with `dateType` 1 for the day and 2 for the month. The player numbers are hidden there already. A frame of ours may not read it, and our server never asks for it. The **Website script** reads it on the website's own page, at an address without a domain, so it follows the website to a new one. It reads nothing before a widget on the page asks, and it passes on the game, the hidden number, the sum and the time. The browser keeps an answer for ten minutes, as the website says.

Everything else is decided in the frame (`promo/winners-frame.ts`), so it can change without pasting the script again:

| Moment | What shows |
| --- | --- |
| The list is on its way, or a short gap | A loading sign in the same place |
| No list for a minute | That line closes. Without both lists the widget takes no room |
| The list was there, and can't be renewed | The last one, for half an hour |
| The newest win of the daily list is older than two days, or of the monthly list than forty | Nothing, as for no list |
| The list is back | The line opens again. It is asked for each minute, and only while somebody looks |
| No Website script, or one from before the winners | Nothing, and no gap |

A frame can't change its own height. On a page of Kemer UI its section opens and closes (`winners-section.tsx`), and the loader follows. Where the page or the widget stands as a plain frame, the Website script adds the height to it. So the height that **Share** measures for a plain frame leaves this section out. When the widget opens or closes above somebody who reads further down, the script keeps their place. In the Studio an example shows, which says so.

Our own pictures of the games are in `public/design-presets/fast-games`, by name in `promo/winners.ts`. A game without one has its first letters.

## Holidays

Every holiday has its days, its wish, its design and a switch for a wish pop-up. The Studio warns 3, 5, 7, 10 or 14 days before a holiday, and offers to fill in a promo code or a banner for it. Nothing is published by itself. The warning goes away when a code or a banner is planned for those days, or with **Not this time**. The dates to 2030 are in `contracts/holidays.json`. Muslim holidays follow the moon and can move by a day, so the Studio says to check them.

## Announcements

An announcement is a plain pop-up for any message: a picture, a note and a button. Each can be left out. The note has bold, italic, underline, a big line and links. It is stored as plain data and never as HTML, and links are https or short. The button is a switch with its words and one link: a full one, or a short one such as `/en/promotions` that opens on [the website the player is on](STUDIO_UI.md#links-that-follow-the-website). The links in the note and the redemption page take both as well. An announcement can't be on while it is empty, or while its button is on without a link. A picture of 1080 × 732 fills the width, and it is shown whole in any shape.

## Personal codes

1. An Excel file is uploaded, with the columns of the sample file: player ID, promo code, amount, design, start, end, message and rule. The browser reads it, and marks every row with a mistake. Only good rows are saved, after a press.
2. A code belongs to one row, and every code is different. It shows until it is redeemed or until its end. Without an end of its own it ends after 7 days, which can be changed.
3. A new file adds codes. A code that is already in the list is updated.

The list is visible only to people who may publish. A website gets the codes of one player ID at a time, and never the list. 90 days after its end, a code and its player ID are deleted.

**How a player is known.** The Redeem script reads the ID from the `player` item that the website keeps in the browser, or from the ID that the website shows. It reads nothing else from that item: no name, no email and no sign-in. It asks again when the player signs in or out.

**What this can't prevent.** A browser can claim any player ID. So an answer holds only the bonus itself, one network address may name 20,000 IDs in an hour. That leaves room for the players of a mobile network who share an address, and only slows down somebody who goes through the IDs of others. What really protects a bonus is that the betting website accepts each code once. A report about a code counts only for a code that it spells out, so nobody can remove the codes of others without knowing them.

## A redeemed code goes away

The website answers in three ways, as it was seen with real codes on December 31, 2026 and January 1, 2027:

- **It worked:** a window over its form, with a picture, a line and a button. Its words depend on the bonus and the language, so the script looks at the window and not at the words. It counts only for a player who is signed in, and not when the window asks for something. The switch for it is under Settings.
- **It didn't work:** one line, "The promo code does not exist", for a code that is wrong, over or already taken. Nobody can tell these apart, so no text of ours says which one it was.
- **A deposit first:** one line, "Deposit 500 ETB to activate the Promo Code." The website checks the deposit itself. The sum comes from that line, where `{amount}` stands for it under Settings.

| Answer | A personal code | A code for everyone |
| --- | --- | --- |
| It worked | It is over, on every device | It goes away for that player, on every device |
| It didn't work | It stays in the widget until it ends, and the pop-up doesn't open for it again. The list says **Not accepted** | It stays in the widget, and the pop-up doesn't open for it again |
| A deposit first | It stays everywhere, and the pop-up keeps opening as often as the settings say. The list says **Needs a deposit** | It stays everywhere |

After "a deposit first" the card says that the bonus is for regular customers, without the sum, with a button that presses the website's own way to its deposit page, and the redeem button to try again. The website closes its form and can leave the player on another page, so the script takes the player back to the page with the promo and brings the widget into view. A brand that wants to name the sum writes `{amount}` in that line under Settings › Small words. The browser keeps the sum for that player until another answer comes. The server gets only the word `deposit` and no sum, so that nobody can show a false one to another player. When the page has no link or button to a deposit, only the redeem button shows.

This also works when the player types the code into the website's form without our button. Other words can be filled in under Settings, and an answer that isn't known changes nothing.

## Results, and a code that fails

**Results** shows for each code of the last 90 days how many saw it, pressed Redeem, got the bonus, were told to deposit first and were refused. A player counts once, with the last answer. The personal codes are one line. Each browser says "seen" and "pressed" once for each code, a little later than it happens, and the server only adds one to a number. "Got the bonus" and "didn't work" come from the website's answers to players who are signed in. A redeem where the script isn't running is not in it, and a browser can send false numbers, so it is not a report about money.

When the website refuses a live code for five different players one after the other, and nobody has got the bonus since, Promo codes warns and offers to stop it. A deposit first is no refusal: it shows that the website knows the code. It never stops a code by itself.

## A test on the real website

**A new code is nobody's yet.** One code starts a test at once when a test player is saved, and codes that are added in a row stay off. All players see a code only after **Show to all players**, which asks once and says whether the code has worked for anybody. Until then it waits at the top of the Schedule. A code with another text is a new code and waits again. The server holds to this too: a code that is added without `enabled: true` is off (`confirmed_at` says when it was first shown).

**Test** beside a code or an announcement shows it for an hour on the real website to the player IDs under **Settings › Test players**, whatever its schedule says. Nobody else sees it. Redeem uses the real code. A test isn't in the results and changes nothing for other players. It ends when the website says that the code worked, after the hour, or with **Stop test**. Switching the code on shows it to everybody, as always.

A code is either a test or on for all players, never both. **Test** on a code that is on asks first and takes it off for everybody. Switching a code on asks too, because all players see it then, and ends its test.

**Stop everything**, on Promo codes and Personal codes, takes every code, personal code, test and announcement off the websites together, after one question. New visits see it within seconds, and open pages within about a minute. The widget stays. **Start again** brings everything back as it was: only `promo_personal.stopped_at` changes, so nothing that somebody else saves at that moment holds it up. No test starts while everything is stopped.

## The clock and the secret

Only the clock of the server decides which code is live. The frame asks again a moment after the time at which something changes, and once a minute otherwise. A page that nobody looks at asks nothing until somebody comes back to it. When the server doesn't answer after a code has ended, the frame shows the waiting message rather than the old code.

A code that hasn't started is never in an answer to a visitor. Staff who may not publish see that a code is planned, and not which.

## The embed codes

| Code | Where | What it does |
| --- | --- | --- |
| Widget | Where the widget must stay | A plain frame, full width, without a script |
| Features | Where the widget of the features must stay. It is in the place Features | The same kind of frame |
| Website script | Once, where the website runs a script on every page | Opens the pop-up when something is live. Fills in the website's own form after Redeem, sees a code that is redeemed there, and names the player to our frames |
| Pop-up | Only when a website can't run a script on every page: in the pop-up of the website builder | The same, and it closes the pop-up of the builder at once |

With the website script the builder's own pop-up stays switched off. When nothing is live, a visit then opens nothing, and asks Kemer UI one small question (`state`). An older pop-up code that is still in the builder's pop-up keeps closing that pop-up, and the promo opens once. The older Redeem script, which the website script replaces, keeps working without a pop-up.

Codes that were pasted before personal codes existed keep working, with one code at a time. The newer parts need the code of today, pasted once.

The website must be in **Settings › Websites**. A page made in Kemer UI gets the widget with **Add section › Promo code**. The page holds only its place, so it can't be edited there, and it follows new codes without being published again.

The pop-up closes with X, with a tap outside and with Esc. It opens only after the visitor's first tap or scroll, for every visitor in the same way, and never while a sign-in form is open. The page behind it stays as it is: nothing is removed, hidden or redirected, and the address doesn't change. The frames themselves are marked `noindex`. When Kemer UI can't be reached, there is nothing to show, or the script fails, nothing opens and the pop-up of the builder still closes.

## Redeem

1. The player taps Redeem once.
2. The script on the website opens the website's own promo form, fills in the code and presses its button, once. It never tries again by itself.
3. The website shows its own answer. The widget says that it worked, or that it didn't, only for the answers above. Every other answer reads "see the result in the website's window".

The script never reads or sends the sign-in of the player, and never calls the website's own server. It listens only to Kemer UI's address and to frames that are really ours, and it accepts only a code that shows at that moment. When the player isn't signed in, the website shows its sign-in and the widget claims nothing.

When the script is missing, doesn't answer within 1.5 seconds or can't find the form, the code is copied and the redemption page opens. The route, the selectors, the link and the answers are settings, because the website can change them.

## Requests

For staff, under `/api/v1/studio/brands/{brand}/`:

- `GET/PUT promo`: rules, designs, messages, features, holidays, announcements and settings as one [document](../contracts/promo.schema.json), with `If-Match`.
- `POST promo/codes`: one or many codes, all or none.
- `PUT/DELETE promo/codes/{id}`: one code, with `If-Match`.
- `GET promo/holidays`: the holidays to warn about. `DELETE promo/holidays/{holiday}`: not this time.
- `GET/PUT promo/personal`: the switch, the days, the words of the three designs, and the players that a search finds.
- `GET promo/results`: the numbers of each code.
- `PUT promo/testers`, `POST/DELETE promo/tests/{item}`: who sees a test, and a test of a code or an announcement.
- `POST promo/personal/codes`: the good rows of a file. `PUT/DELETE promo/personal/codes/{id}`: one of them.

For websites, under `/embed/promo/{brand}/`, never stored by a cache:

- `state`: which pop-ups to open and how to redeem. Other websites than the allowed ones can't read it.
- `view`: what the widget shows now, and when that changes.
- `player`: the same for one player ID, sent in the body and never in the address.
- `redeemed`: the website has answered a code.
- `count`: one more browser has seen a code or pressed Redeem.
- `widget`, `feature`, `popup`, `own`, `notice/{name}`: the frames. Only allowed websites can show them.

What every visitor gets (`state`, `view` and the frames) is worked out at most once in three seconds and kept in a file, which `public/index.php` gives to everybody else before the application starts (`app/PromoKept.php`). So a busy website hardly ever asks the application or the database. A change in the Studio shows at once, or within three seconds when more than one server runs. Codes start and end on time. `CMS_PROMO_KEEP` sets the seconds, and 0 keeps nothing. Published pages and their pictures are kept in the same way: see [Operations](OPERATIONS.md#published-pages-are-kept-ready).

Personal codes are never kept, and a browser uses the answer of `player` for five minutes at most, or until `mark` changes. Most players have no personal code and have redeemed nothing, and they all get one and the same answer. That one is kept too, beside a list of marks of the other players. A mark is a short number made from an ID, and the list is renewed every 20 seconds, at once after a change in the Studio, and at once for a player whose answer this server has just heard. A player with a mark is looked up in the database, as before. The limits for phones and addresses hold for both ways. They are counted in a file for each hour, which holds no address and no ID.

`count` adds a line to a file. The numbers go to the database together, about every 10 seconds and when somebody opens Results. A restart of the server can lose the last few seconds of them.

`tests/load.sh` sends made-up visitors to a server on a CI computer that is thrown away: 20,000 a minute for 15 minutes, with no promo, with a live code, and with signed-in players. It never runs against a server that people use. When Kemer UI is slow or down, a browser waits 30 seconds, and then longer each time, before it asks again.

## Going live

Migration `000016` added the tables `promos` and `promo_codes`. Migration `000017` adds `promo_personal`, `promo_players`, `promo_redeemed`, `promo_counts` and `promo_tests`. Neither changes another table or an existing page. Migration `000018` lets three of their columns hold the answer `deposit`. An older version reads such a row as redeemed, so roll that migration back when you go back to one. The settings of a brand get the new designs, holidays and announcements when they are read, and are stored that way at the next save. The older notice becomes the first announcement, with its words, its switch and its link.

The features came without a migration: brands with saved settings get the ready ones when they are read, and they are on. An older version doesn't know them. It refuses to save settings that hold them, and to publish a page with the widget of the features, so go back with a new version rather than with an old one.

## Checks

`tests/Feature/PromoTest.php` and `PromoPersonalTest.php` cover roles, times, secrecy, limits and refusals. `tests/promo.mjs` covers the rules of the Studio without a browser. `tests/studio-promo.mjs` and `studio-personal.mjs` work through the Studio. `tests/studio-promo-site.mjs` pastes the three codes into a made-up betting website (`tests/promo-site.mjs`), on phones and computers.
