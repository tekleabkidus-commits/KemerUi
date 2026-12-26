import assert from "node:assert/strict";
import test from "node:test";

const slot = "a1111111-1111-4111-8111-111111111111";
const other = "b2222222-2222-4222-8222-222222222222";
const origin = "https://studio.example.test";
const storage = new Map();
const navigations = [];
let allowNavigation = true;
globalThis.localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
};
globalThis.window = {
    location: {
        href: origin + "/admin?_account=" + slot,
        assign: (url) => navigations.push(url),
    },
    dispatchEvent: (event) =>
        event.type === "studio:before-navigate" ? allowNavigation : true,
};
const accounts = await import("../resources/js/account-context.ts");

test("protected links carry only the selected cookie context, retaining query and fragment", () => {
    for (const path of [
        "/admin",
        "/admin/profile",
        "/media/asset/0",
        "/preview/grant",
        "/api/v1/studio/session",
    ])
        assert.equal(
            accounts.contextualUrl(path, slot, origin),
            path + "?_account=" + slot,
        );
    const url = new URL(
        accounts.contextualUrl(
            "/api/v1/studio/brands/x/pages?page=2#result",
            slot,
            origin,
        ),
        origin,
    );
    assert.equal(url.searchParams.get("page"), "2");
    assert.equal(url.searchParams.get("_account"), slot);
    assert.equal(url.hash, "#result");
    assert.equal(
        accounts.contextualUrl(
            origin + "/preview/grant?locale=am",
            slot,
            origin,
        ),
        origin + "/preview/grant?locale=am&_account=" + slot,
    );
});

test("public, external, fragment and default-context links remain unchanged", () => {
    const urls = [
        "/p/page?locale=am",
        "/embed/pages/page",
        "/public/v1/forms/form/submissions",
        "/design-presets/stadium.webp",
        "https://other.example/media/a/0",
        "//other.example/admin",
        "mailto:support@example.test",
        "#section",
        "data:image/png;base64,abc",
    ];
    for (const url of urls)
        assert.equal(accounts.contextualUrl(url, slot, origin), url);
    assert.equal(
        accounts.contextualUrl("/media/asset/0", "", origin),
        "/media/asset/0",
    );
});

test("one document keeps its account headers when another tab changes shared metadata", () => {
    accounts.rememberAccount({
        id: 1,
        name: "Owner",
        email: "owner@example.test",
    });
    const stored = JSON.parse(storage.get("kemer:accounts:v1"));
    stored.push({
        slot: other,
        id: "2",
        name: "Editor",
        email: "editor@example.test",
    });
    storage.set("kemer:accounts:v1", JSON.stringify(stored));
    window.location.href = origin + "/admin?_account=" + other;
    assert.equal(accounts.accountSlot(), slot);
    assert.deepEqual(accounts.accountHeaders(), { "X-Studio-Account": slot });
    assert.equal(
        accounts.accountUrl("/api/v1/profile"),
        "/api/v1/profile?_account=" + slot,
    );
    assert.equal(accounts.savedAccounts().length, 2);
    assert.deepEqual(Object.keys(accounts.savedAccounts()[0]).sort(), [
        "email",
        "id",
        "name",
        "slot",
    ]);
});

test("sign-out metadata removes only this slot and corrupt or unavailable storage never authenticates", () => {
    accounts.forgetAccount();
    assert.deepEqual(
        accounts.savedAccounts().map((entry) => entry.slot),
        [other],
    );
    storage.set("kemer:accounts:v1", "not-json");
    assert.deepEqual(accounts.savedAccounts(), []);
    localStorage.getItem = () => {
        throw new Error("Storage denied");
    };
    assert.deepEqual(accounts.savedAccounts(), []);
    assert.equal(accounts.accountSlot(), slot);
    assert.deepEqual(accounts.accountHeaders(), { "X-Studio-Account": slot });
    localStorage.getItem = (key) => storage.get(key) ?? null;
});

test("switching and adding accounts obey the dirty guard and use full tab navigation", () => {
    navigations.length = 0;
    allowNavigation = false;
    accounts.navigateAccount(other);
    assert.deepEqual(navigations, []);
    allowNavigation = true;
    accounts.navigateAccount(other);
    accounts.navigateAccount("");
    accounts.addAccount();
    assert.equal(navigations[0], "/admin?_account=" + other);
    assert.equal(navigations[1], "/admin");
    const fresh = new URL(navigations[2], origin);
    assert.equal(fresh.pathname, "/admin/login");
    assert.match(fresh.searchParams.get("_account"), /^[a-f0-9-]{36}$/i);
    assert.notEqual(fresh.searchParams.get("_account"), slot);
    assert.notEqual(fresh.searchParams.get("_account"), other);
    accounts.navigateAccount("not-a-slot");
    assert.equal(navigations.length, 3);
    assert.equal(accounts.accountSlot(), slot);
});
