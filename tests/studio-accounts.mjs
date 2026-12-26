// Two people signed in to one browser: each tab keeps its own account.
import assert from "node:assert/strict";
import {
    browser,
    button,
    canvas,
    dialog,
    fixture,
    headline,
    newPage,
    origin,
    pick,
    place,
    read,
    ready,
    request,
    run,
    saved,
    signIn,
    watch,
} from "./studio-browser.mjs";

const slotOf = (page) => new URL(page.url()).searchParams.get("_account") || "";
const identity = async (page, id) =>
    assert.equal((await read(page, "/api/v1/studio/session")).user.id, id);

await run("accounts", async (passed, shot) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 960 } });
    const a = await context.newPage();
    watch(a);
    await a.goto(origin + "/admin/brands/" + fixture.brand + "/pages");
    await signIn(a, fixture.credentials.owner);
    await identity(a, fixture.credentials.owner.id);
    const policy = await read(a, "/api/v1/mfa");
    assert.deepEqual(
        [policy.required, policy.verified, policy.enrolled, policy.paused],
        [false, false, true, true],
    );
    assert.equal(await a.getByLabel("Authenticator code", { exact: true }).count(), 0);

    // Add B from another tab; A and its cookie must stay intact.
    const b = await context.newPage();
    watch(b);
    await b.goto(a.url());
    await ready(b);
    await pick(b, "Account", "Add another account");
    await b.getByLabel("Email address", { exact: true }).waitFor();
    const slotB = slotOf(b);
    assert.match(slotB, /^[0-9a-f-]{36}$/i);
    await b.getByLabel("Email address", { exact: true }).fill(fixture.credentials.foreign.email);
    await b.getByLabel("Password", { exact: true }).fill("intentionally-wrong-fixture-password");
    const invalid = b.waitForResponse(
        (response) =>
            new URL(response.url()).pathname === "/api/v1/session" &&
            response.request().method() === "POST",
    );
    await button(b, "Sign in").click();
    assert.equal((await invalid).status(), 422);
    await identity(a, fixture.credentials.owner.id);
    await signIn(b, fixture.credentials.foreign);
    assert.equal(slotOf(b), slotB);
    await Promise.all([
        identity(a, fixture.credentials.owner.id),
        identity(b, fixture.credentials.foreign.id),
    ]);
    passed(
        "failed and successful additional-account sign-ins preserve the first account in its original tab",
    );

    const workspaceA = "/api/v1/studio/brands/" + fixture.brand + "/workspace";
    const workspaceB = "/api/v1/studio/brands/" + fixture.foreign_brand + "/workspace";
    for (const [page, endpoint, name] of [
        [a, workspaceA, "Account A workspace"],
        [b, workspaceB, "Account B workspace"],
    ]) {
        const current = await read(page, endpoint);
        const update = await request(
            page,
            endpoint,
            "PUT",
            { name, preferences: current.preferences },
            current.etag,
        );
        assert.equal(update.status, 200);
        assert.equal(update.data.name, name);
    }
    assert.equal((await request(a, workspaceB)).status, 404);
    assert.equal((await request(b, workspaceA)).status, 404);
    await Promise.all([a.reload(), b.reload()]);
    await Promise.all([ready(a), ready(b)]);
    await Promise.all([
        identity(a, fixture.credentials.owner.id),
        identity(b, fixture.credentials.foreign.id),
    ]);
    passed("simultaneous account reads and writes remain scoped after reload");

    // Native image requests must select the same account as the editor.
    await place(a, "Images");
    const imageA = a.locator('img[src*="/media/' + fixture.logo + '/"]').first();
    await imageA.waitFor();
    await place(b, "Images");
    const imageB = b.locator('img[src*="/media/' + fixture.foreign_logo + '/"]').first();
    await imageB.waitFor();
    await b.waitForFunction((id) => {
        const img = document.querySelector('img[src*="/media/' + id + '/"]');
        return img && img.complete && img.naturalWidth > 0;
    }, fixture.foreign_logo);
    const urlA = new URL(await imageA.getAttribute("src"), origin);
    const urlB = new URL(await imageB.getAttribute("src"), origin);
    assert.equal(urlB.searchParams.get("_account"), slotB);
    const privateResponse = await b.request.get(urlB.href);
    assert.equal(privateResponse.status(), 200);
    assert.match(privateResponse.headers()["cache-control"], /private.*no-store|no-store.*private/);
    urlA.searchParams.set("_account", slotB);
    urlB.searchParams.delete("_account");
    assert.ok([403, 404].includes((await b.request.get(urlA.href)).status()));
    assert.ok([403, 404].includes((await a.request.get(urlB.href)).status()));
    passed("private images load through the selected account and reject the other account");

    const wrongCsrf = await b.request.put(origin + workspaceB + "?_account=" + slotB, {
        headers: {
            Accept: "application/json",
            "X-CSRF-TOKEN": "wrong-csrf-fixture",
            "X-Studio-Account": slotB,
            "Sec-Fetch-Site": "cross-site",
        },
        data: { name: "Must not save", preferences: (await read(b, workspaceB)).preferences },
    });
    assert.equal(wrongCsrf.status(), 419);

    // Deliberate switching must allow the user to keep unsaved work.
    await place(a, "Pages");
    await newPage(a, "Account page", "Homepage");
    await headline(a).waitFor();
    const unsaved = "Account A unsaved edit stays in account A";
    // Hold the automatic save back, so that the edit is still only in this tab.
    await a.route("**/draft*", (route) =>
        route.request().method() === "PUT" ? route.abort() : route.continue(),
    );
    await headline(a).fill(unsaved);
    await headline(a).press("Enter");
    const before = a.url();
    await a.locator(".k-bar .k-saving:not(.saved)").waitFor();
    await button(a, "Back to Pages").click();
    await dialog(a).getByText("Your last changes are not saved").waitFor();
    assert.equal(a.url(), before);
    await shot(a, "unsaved");
    await a.keyboard.press("Escape");
    assert.equal(await headline(a).innerText(), unsaved);
    await identity(a, fixture.credentials.owner.id);
    await a.unroute("**/draft*");
    await saved(a);
    await button(a, "Back to Pages").click();
    await ready(a);
    passed("account switching respects unsaved changes and CSRF remains enforced");

    await pick(a, "Account", "Switch to " + fixture.credentials.foreign.email);
    await a.waitForURL((url) => url.searchParams.get("_account") === slotB);
    await ready(a);
    await identity(a, fixture.credentials.foreign.id);
    assert.equal(slotOf(a), slotB);
    await pick(a, "Account", "Switch to " + fixture.credentials.owner.email);
    await a.waitForURL((url) => !url.searchParams.has("_account"));
    await ready(a);
    await identity(a, fixture.credentials.owner.id);
    assert.equal(slotOf(a), "");
    await identity(b, fixture.credentials.foreign.id);
    passed("the switcher changes one tab without changing another tab's selected account");

    // Reopen from cookies only; stored account labels cannot authenticate.
    const retainedCookies = await context.cookies(origin);
    assert.ok(
        retainedCookies.filter(
            (cookie) => cookie.httpOnly && cookie.expires > Date.now() / 1000 + 300 * 86400,
        ).length >= 2,
    );
    const restarted = await browser.newContext({
        storageState: { cookies: retainedCookies, origins: [] },
    });
    const resumedA = await restarted.newPage(),
        resumedB = await restarted.newPage();
    watch(resumedA);
    watch(resumedB);
    await resumedA.goto(origin + "/admin");
    await resumedB.goto(origin + "/admin?_account=" + slotB);
    await Promise.all([ready(resumedA), ready(resumedB)]);
    await Promise.all([
        identity(resumedA, fixture.credentials.owner.id),
        identity(resumedB, fixture.credentials.foreign.id),
    ]);
    await restarted.close();
    passed(
        "both accounts resume from persistent HttpOnly cookies without localStorage or authenticator prompts",
    );

    watch(b);
    await pick(b, "Account", "Sign out");
    await b.getByLabel("Email address", { exact: true }).waitFor();
    assert.equal((await request(b, "/api/v1/studio/session")).status, 401);
    await a.reload();
    await ready(a);
    await identity(a, fixture.credentials.owner.id);
    const replay = await browser.newContext({
        storageState: { cookies: retainedCookies, origins: [] },
    });
    const replayPage = await replay.newPage();
    const revoked = await replayPage.request.get(
        origin + "/api/v1/studio/session?_account=" + slotB,
        {
            headers: { Accept: "application/json" },
        },
    );
    assert.equal(revoked.status(), 401);
    await replay.close();
    passed("logging out the second account revokes that session while the first remains signed in");

    await a.locator('summary[aria-label="Account"]').click();
    await shot(a, "menu");
});
