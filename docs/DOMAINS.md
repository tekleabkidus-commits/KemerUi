# When a domain changes

**The rule:** nothing in Kemer UI may depend on the domain of the betting website. Every page, link, pop-up, widget and script has to work on a new domain without a change in Kemer UI, and without a code that is pasted again. This holds for everything that is built from now on.

## For whoever builds something

- A link to the website itself is stored as what comes after the domain, such as `/en/promotions`. Use `AddressField` in the Studio, `App\SiteLink` on the server and `fullAddress` where it is drawn. See [Links that follow the website](STUDIO_UI.md#links-that-follow-the-website).
- Code that runs on the website uses the page's own `location`, paths and elements. It never names a domain.
- Sample content, designs and ready settings hold only short links. `tests/Feature/WebsitesTest.php` fails when the domain of a betting website is written anywhere in the product.
- What a player has done is kept on the server by player ID. What a browser keeps (`localStorage`, `sessionStorage`) belongs to one domain and is gone on the next, so it may only hold what can be lost.
- The allowed websites stay a list. Nothing is shown to every website to make a move easier.
- `tests/studio-move.mjs` moves a made-up website to another domain: signed in and signed out, on a phone and on a computer. Add to it what a player can see or press.

## The day of a move

1. **Before it:** in Kemer UI, open **Settings › Websites**, add the new domain with **Allow website**, and the one with `www.` too if players can use it. The old one stays in the list, and both work.
2. Press **Make main** beside the new domain.
3. If **Links that stay on one domain** is on that page, press **Make links short**. It lists every link first.
4. The codes that are pasted on the website (the website script, the widgets and the page scripts) have to be on the new domain as well. They are the same codes. When the provider moves the website with its settings, they are there already.
5. Open the new domain on a phone: a page, the widgets, the pop-up after the first tap, and one code with a small amount.
6. Remove the old domain from the list when players no longer use it.

When step 1 was forgotten, players on the new domain see nothing of Kemer UI. The Studio then says at the top of every place that the domain is not allowed yet, and **Allow** is one press. It notices the domain at the first visit of a player, and it says so for a week. Other people can copy the code onto a website of their own, so allow only your own domains. **Not mine** hides the warning.

## What players notice

- A pop-up that opens once for each code or announcement can open once more on the new domain, because the browser remembers it for one domain.
- A player who isn't signed in can see a code again that they redeemed on the old domain. For a signed-in player the server knows it.
- In **Results**, a browser can count once more as having seen a code or pressed Redeem. Received bonuses count once for a player.

## Named places

A named place (**Settings › Websites › Named places**) belongs to one exact domain, on purpose. For another domain press **Change** and choose it, or make a second place. Pages and sections with a normal script or frame need nothing.

## What only the provider of the website controls

- The domain itself, its certificate, and a redirect from the old domain to the new one.
- The paths of the website, such as `/en/promotions`. A short link opens the same path on the new domain, so that page has to exist there.
- The language part of a path. A short link has the one that was typed.
- The website's promo code form and its words. The Redeem button fills in that form. Its path, box and button are under **Promo codes › Settings** and don't name a domain.
- The website's own list of winners, which the Winners widget reads from the same domain. When a new version of the website moves it, the widget hides until the script knows the new place.
- Where the website keeps the ID of a signed-in player. A new version of the website can change that. Then personal codes stay hidden until the script knows the new place.
- The sign-in. Players are usually signed out on a new domain, and nothing in Kemer UI changes that.

## The address of Kemer UI itself

Every pasted code holds the address of Kemer UI. Today this is the free address of Laravel Cloud. Laravel Cloud makes it from the names of the application and the environment, so **don't rename either of them**: every pasted code would stop.

A domain of its own makes this safe. Laravel Cloud serves the same application at both addresses, so the codes that are pasted now go on working. New codes are copied from the Studio at the new address, and after they are pasted once, the hosting can change without touching the website. The Growth plan and the ones above it include a custom domain, and one registration is free for its first year. Nothing has been bought or changed.
