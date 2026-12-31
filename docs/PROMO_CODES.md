# Promo codes

A promo code is entered once, with its amount, rule, design, start and end. From its start to its end the **widget** and the **pop-up** show it on the website. Nothing is pasted or published again. The place **Promo codes** in the [Studio](STUDIO_UI.md) holds everything about it. Only people who may publish can change it.

## What players see

| Moment | Widget | Pop-up |
| --- | --- | --- |
| A code is live | Amount, code, rule, time left and Redeem | The same, once for each code or on every visit |
| A code is planned | Countdown to it. The code itself stays secret | Nothing |
| Nothing is planned | A waiting message, or the wish of a holiday | Nothing |
| Promos are off | The waiting message | Nothing |

Two codes can't show at the same time. A new code never starts before the last one ends, and the server refuses an overlap. Times are typed in Ethiopian time (GMT+3), and the Ethiopian clock stands beside them.

## The clock and the secret

Only the clock of the server decides which code is live. The frame asks again a moment after the time at which something changes, and once a minute otherwise. When the server doesn't answer after a code has ended, the frame shows the waiting message rather than the old code.

A code that hasn't started is never in an answer to a visitor. Staff who may not publish see that a code is planned, and not which.

## The three embed codes

| Code | Where | What it does |
| --- | --- | --- |
| Widget | Where the widget must stay | A plain frame, full width, without a script |
| Pop-up | In the pop-up of the website builder | Opens the pop-up on the page, and closes the one of the builder at once |
| Redeem script | Once for the whole website | Lets the Redeem button of the widget fill in the website's own form. The pop-up code already holds it |

The website must be in **Settings › Websites**. A page made in Kemer UI gets the widget with **Add section › Promo code**. The page holds only its place, so it can't be edited there, and it follows new codes without being published again.

The pop-up closes with X, with a tap outside and with Esc. It opens only after the visitor's first tap or scroll, for every visitor in the same way. The page behind it stays as it is: nothing is removed, hidden or redirected, and the address doesn't change. The frames themselves are marked `noindex`. When Kemer UI can't be reached, there is no code, or the script fails, nothing opens and the pop-up of the builder still closes.

## Redeem

1. The player taps Redeem once.
2. The script on the website opens the website's own promo form, fills in the code and presses its button, once. It never tries again by itself.
3. The website shows its own answer. The widget shows a result only when the words of the website match one of the **answers** in Settings. Every other answer reads "see the result in the website's window".

The script never reads or sends the sign-in of the player, and never calls the website's own server. It listens only to Kemer UI's address and to frames that are really ours, and it accepts only the code that is live at that moment. When the player isn't signed in, the website shows its sign-in and the widget claims nothing.

When the script is missing, doesn't answer within 1.5 seconds or can't find the form, the code is copied and the redemption page opens. The route, the selectors, the link and the answers are settings, because the website can change them.

## The notice

A second pop-up says that the old Telegram support account is lost, and sends players to the new one. It can't be switched on before the new account is filled in and saved. It opens before a promo and doesn't depend on the promos.

## Requests

For staff, under `/api/v1/studio/brands/{brand}/`:

- `GET/PUT promo`: rules, designs, messages, holidays, notice and settings as one [document](../contracts/promo.schema.json), with `If-Match`.
- `POST promo/codes`: one or many codes, all or none.
- `PUT/DELETE promo/codes/{id}`: one code, with `If-Match`.

For websites, under `/embed/promo/{brand}/`, never stored by a cache:

- `state`: which pop-ups to open and how to redeem. Other websites than the allowed ones can't read it.
- `view`: what the widget shows now, and when that changes.
- `widget`, `popup`, `notice`: the frames. Only allowed websites can show them.

## Going live

Migration `000016` adds the tables `promos` and `promo_codes`. It changes no other table and no existing page. A brand without promos shows the waiting message and no pop-up.

## Checks

`tests/Feature/PromoTest.php` covers roles, times, secrecy and refusals. `tests/promo.mjs` covers the rules of the Studio without a browser. `tests/studio-promo.mjs` works through the Studio. `tests/studio-promo-site.mjs` pastes the three codes into a made-up betting website (`tests/promo-site.mjs`), on phones and computers.
