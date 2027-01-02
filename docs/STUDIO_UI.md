# Studio

The Studio at `/admin` makes pages and shows them on other websites. It is in English only. It has seven places: **Pages**, **Promo codes**, **Personal codes**, **Library**, **Images**, **Data** and **Settings**. The code is in `resources/js/studio`, and it draws pages with the same renderer as the public site.

## From idea to a page on your website

| Step | What you do | What happens |
| --- | --- | --- |
| Create | **New page**, a name and a starting layout | A private draft is made and the editor opens |
| Edit | Click a text, or a section and its settings | The draft is saved while you work |
| View | The eye | The finished page opens on phone, tablet or desktop width. Visitors see nothing |
| Publish | One press | The page goes live before the button is ready again, together with the parts it needs |
| Share | Allow the website once, copy the script | The page appears where the script is pasted, with the right height |

The script of a page never changes. Later versions appear without touching the website again. A shared section has a ready frame code, because some website builders never run a script inside a block. Its height is measured from the published section at phone and desktop widths, so copy it again after a change that makes the section taller. The one-line script and the two-part script of a section are under **Other ways to share**.

Cards arrange themselves: every grid and slideshow of cards shows as many beside each other as the space really has. There is no setting for a number of cards per screen, and numbers that older sections still hold have no effect. An item width in **Appearance & spacing** sets how narrow a card may be.

On another website a page or a shared section fills the space it gets, and the website shows behind it. The brand's widest size and background apply at its own link and in the Studio. **Keep the brand's width and background on websites**, in the page settings and under **Design** of a shared section, brings them back. A background color or a widest size chosen for the page itself always stays. With the script, text on the website turns light or dark with it. A plain frame cannot see the website, so its text gets a middle tone that is readable on both, unless the section has its own text color.

## The editor

- **Left**: the sections of the page. Drag them, or use the menu beside each one to move, duplicate, hide, group or remove it. **Add section** offers all 28 kinds with their 88 layouts and the ready designs, with a search.
- **Middle**: the page. Click a text to write in it. The selected section has buttons for up, down, duplicate and remove.
- **Right**: the settings of the selected section under **Content**, **Design**, **Motion**, **Image** and **More**. Long text has buttons for bold, italic, headings, lists and links.
- **Top**: undo, redo, page width, **View**, **Share** and **Publish**. The arrow beside Publish has **Publish later**. The menu has versions, offline, duplicate, copy to another brand, save as template and trash.

Saving waits for a short pause in typing. **Ctrl/⌘ S** saves at once. When two people change the same page, the second one chooses between both versions or keeps their own as a copy. Leaving with unsaved work asks first. The work can stay in the browser tab and is offered again later.

A button, card, picture or slide without a link looks the same, but it is no link: a press does nothing, and the page stays where it is. The same holds for an empty address and for `#`. Publish says how many there are and offers to fill them in.

## Links that follow the website

For a page of the website itself, every link field takes only what comes after the domain, such as `/en/promotions`. A link to any other website is a full address that starts with `https://`. An address of an allowed website that is pasted or typed there loses its domain by itself, and keeps the rest, also the language. A full link that was saved before stays until somebody writes in its field. The line under the field says where the link goes, and what is wrong with an address that is not accepted.

Every link opens in the same tab, also a full one, a video and the page for Redeem. What older pages saved about a new tab no longer counts, so they need no publishing. In the Studio a link opens beside it.

A short link opens on the website that the player is on. When the same page shows on two websites, each of them gets links to itself, and a new domain needs no changed link. It has to be added once under **Allowed websites**, as nothing shows on a website that is not there. Full links stay exactly as they were typed, with one exception: a card with the picture or the name of one of our games that was saved with only the front page opens the page of that game (`link` in `contracts/bundled_icons.json`).

The first allowed website is the **main website**. Short links open there only when the browser doesn't say which website shows the page: by the direct link of a page, in a preview, or in an older browser on a website that hides its address. **Make main** chooses another one. It counts at once, without publishing again.

How it works (`resources/js/site-links.ts`, `App\SiteLink`): the link is stored and published as it was typed. The browser of the player completes it. It takes the tab around the frame from the browser, then the website that the loader names, then the address that the website sends, and accepts only the allowed websites of the brand. A short link has one slash and then only plain characters of an address. Two slashes, backslashes, spaces and control characters are refused by the field, by the contracts and by the server, because a browser could read them as another website. `python3 scripts/sync-links.py` writes the same pattern into all contracts.

What happens when the domain changes, and the rule for everything that is built, is in [DOMAINS.md](DOMAINS.md).

- A website that is not in the list and asks for a page or a promo code shows as a warning at the top of the Studio, with **Allow** and **Not mine** (`App\Websites`).
- **Settings › Websites › Links that stay on one domain** lists the full links to the allowed websites, in drafts, shared links and promo codes, and makes them short in one go. Items whose draft is the same as what is live are published with it. Others change in the draft only.
- A QR code holds the full address on the website that shows it.
- `GET /public/v1/placements/{id}/actions` gives full addresses on the website of that named place.
- A page with a short link can be published only when the brand has an allowed website.
- A copy for another brand keeps the short link, which then follows the websites of that brand.

## What Publish does

`GET {kind}/{id}/publish` answers what would happen, and `POST {kind}/{id}/publish` does it (`App\GoLive`):

1. It finds shared sections, tables, forms, footers, links and the brand look that the page uses and that were never published.
2. It builds all of them with the page in memory. If something is missing, nothing changes and the answer names the section and the field.
3. It publishes the parts first and then the page, before the request ends. No worker is needed. Repeating a request never publishes twice.

It asks one short question only when it has to: a button has no link, a legal or urgent notice changes, the page was taken offline, or the page was put back to an older version. In the last case the new version has to be looked at first.

A scheduled page goes out with the brand as it is at that time. The schedule stops only when the same page was published or put back in the meantime.

**Versions** shows every published version. **Show this version** puts it back at once, and **Use in draft** copies it into the private draft. **Take offline** and **Put back online** act at once and do not touch the draft.

## The other places

| Place | Contents |
| --- | --- |
| Promo codes | Schedule, results, rules, designs, holidays, announcements, waiting messages, settings, embed codes. See [promo codes](PROMO_CODES.md) |
| Personal codes | Excel upload, premium designs, what one player sees |
| Library | Section designs, shared sections, templates, footers |
| Images | Upload, search, name, folder, tags, description, replace everywhere, where used |
| Data | Tables for rankings and results, forms, messages with CSV export |
| Settings | Look (colors, text, logo, footer and the small words sections add, such as “Days” or “Ends”), links, websites and named places, team, history and activity, trash, brands and workspace, connections and system, my account |

A shared section changes on every page that follows it as soon as it is published. **Named places** are optional: a script for a fixed spot whose page can be changed later. **Ctrl/⌘ K** searches everything, **N** starts a page and **?** opens the help.

Owners, administrators, publishers, editors and viewers see the same places. Buttons they may not use are not shown, and the server checks every request again.

## Designs and motion

Seven families have ready designs: animated icon navigation, payment banners, countdown banners, social banners, floating and sticky banners, promotion cards and support panels. A design and a motion are chosen separately, for the whole section or for one card. Motion stops when the section is out of view or when the visitor prefers less motion. See [design options](DESIGN_OPTIONS.md).

## Requests of the Studio

All of them start with `/api/v1/studio/brands/{brand}/` and check the role of the person.

- `GET/PUT workspace`: preferences. Owner only, with `If-Match`.
- `GET archive`, `POST archive/{kind}/{id}/restore`: the trash.
- `GET previews`: the private previews that this person made.
- `GET operations`: recent publishing, failed images and deliveries, without content.
- `GET integrations/{placements|connectors}`: search and versions.
- `PATCH submissions/{id}`: the state of a message.
- `PUT origins`: allowed websites. `localhost` and `127.0.0.1` with a port are accepted to try a script on your own computer.
- `GET/PUT promo`, `POST promo/codes`, `PUT/DELETE promo/codes/{id}`, `promo/holidays`, `promo/results`, `promo/tests`, `promo/personal`: promo codes. See [promo codes](PROMO_CODES.md).

Drafts, media and versions are described in [API](API.md), and accounts in [sign-in](SIGN_IN.md).

## Checks

`npm test` covers the editor's rules without a browser. `tests/studio-pages.mjs`, `studio-publish.mjs`, `studio-places.mjs`, `studio-settings.mjs`, `studio-brands.mjs`, `studio-promo.mjs`, `studio-personal.mjs`, `studio-promo-site.mjs` and `studio-accounts.mjs` work through the real application in Chromium, including a second website that shows a page by its script and a made-up betting website that shows the promo codes. [CI](../.github/workflows/check.yml) runs all of them.
