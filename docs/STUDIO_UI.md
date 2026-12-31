# Studio

The Studio at `/admin` makes pages and shows them on other websites. It is in English only. It has five places: **Pages**, **Library**, **Images**, **Data** and **Settings**. The code is in `resources/js/studio`, and it draws pages with the same renderer as the public site.

## From idea to a page on your website

| Step | What you do | What happens |
| --- | --- | --- |
| Create | **New page**, a name and a starting layout | A private draft is made and the editor opens |
| Edit | Click a text, or a section and its settings | The draft is saved while you work |
| View | The eye | The finished page opens on phone, tablet or desktop width. Visitors see nothing |
| Publish | One press | The page goes live before the button is ready again, together with the parts it needs |
| Share | Allow the website once, copy the script | The page appears where the script is pasted, with the right height |

The script of a page never changes. Later versions appear without touching the website again. A shared section has a one-line script of its own, which places itself in the same way.

Two **Page settings** fit a page into the website around it. **Full width of the website** lets it reach both sides of the window, past the container that holds the script, unless that container hides what sticks out. **Page background → Transparent** shows the website behind the page. Text then turns light on a dark website and dark on a light one, unless the page has its own text color. Both need the script; the plain frame keeps the width it gets.

## The editor

- **Left**: the sections of the page. Drag them, or use the menu beside each one to move, duplicate, hide, group or remove it. **Add section** offers all 28 kinds with their 86 layouts and the ready designs, with a search.
- **Middle**: the page. Click a text to write in it. The selected section has buttons for up, down, duplicate and remove.
- **Right**: the settings of the selected section under **Content**, **Design**, **Motion**, **Image** and **More**. Long text has buttons for bold, italic, headings, lists and links.
- **Top**: undo, redo, page width, **View**, **Share** and **Publish**. The arrow beside Publish has **Publish later**. The menu has versions, offline, duplicate, copy to another brand, save as template and trash.

Saving waits for a short pause in typing. **Ctrl/⌘ S** saves at once. When two people change the same page, the second one chooses between both versions or keeps their own as a copy. Leaving with unsaved work asks first. The work can stay in the browser tab and is offered again later.

A button without a link is shown, but cannot be pressed. Publish says how many there are and offers to fill them in.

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
| Library | Section designs, shared sections, templates, footers |
| Images | Upload, search, name, folder, tags, description, replace everywhere, where used |
| Data | Tables for rankings and results, forms, messages with CSV export |
| Settings | Look, links, websites and named places, team, history and activity, trash, brands and workspace, connections and system, my account |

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

Drafts, media and versions are described in [API](API.md), and accounts in [sign-in](SIGN_IN.md).

## Checks

`npm test` covers the editor's rules without a browser. `tests/studio-pages.mjs`, `studio-publish.mjs`, `studio-places.mjs`, `studio-settings.mjs`, `studio-brands.mjs` and `studio-accounts.mjs` work through the real application in Chromium, including a second website that shows a page by its script. [CI](../.github/workflows/check.yml) runs all of them.
