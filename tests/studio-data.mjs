import test from "node:test";
import assert from "node:assert/strict";
import {
    localizedFields,
    setLocalizedField,
    csvCell,
    studioDate,
} from "../resources/js/studio-data.ts";

test("Translation edits preserve the other language, sibling cards and retained publication metadata", () => {
    const document = {
        locales: ["am"],
        footer: { mode: "reference", id: "footer-a", pinned_revision: 7 },
        content: [
            {
                id: "card-a",
                title: { en: "Saved English", am: "የቀድሞ" },
                design_preset: "ticket",
                animation_style: "shine",
            },
            {
                id: "card-b",
                title: { en: "Second card" },
                action_id: "deposit",
            },
        ],
    };
    const before = structuredClone(document);
    const fields = localizedFields(document);
    assert.deepEqual(
        fields.map((field) => field.path),
        [
            ["content", "0", "title"],
            ["content", "1", "title"],
        ],
    );
    const changed = setLocalizedField(
        document,
        fields[0].path,
        "am",
        "አዲስ ርዕስ",
    );
    assert.equal(changed.content[0].title.am, "አዲስ ርዕስ");
    assert.equal(changed.content[0].title.en, before.content[0].title.en);
    assert.deepEqual(changed.content[1], before.content[1]);
    assert.deepEqual(changed.footer, before.footer);
    assert.equal(changed.content[0].design_preset, "ticket");
    assert.equal(changed.content[0].animation_style, "shine");
    assert.deepEqual(document, before);
});

test("Translation fields exclude actions and structured rich documents", () => {
    const document = {
        title: { en: "" },
        action: { type: "open_url", url: "https://example.test/en" },
        body: {
            en: {
                type: "doc",
                children: [
                    {
                        type: "paragraph",
                        children: [{ type: "text", text: "Keep formatting" }],
                    },
                ],
            },
        },
    };
    assert.deepEqual(
        localizedFields(document).map((field) => field.path),
        [["title"]],
    );
    const changed = setLocalizedField(document, ["title"], "am", "ርዕስ");
    assert.equal(changed.title.en, "");
    assert.deepEqual(changed.body, document.body);
    assert.deepEqual(changed.action, document.action);
});

test("Inbox CSV cells retain quoted bilingual content and neutralize spreadsheet formulas", () => {
    assert.equal(csvCell('Hello, "Studio"\nአማርኛ'), '"Hello, ""Studio""\nአማርኛ"');
    for (const value of [
        "=1+1",
        "+1",
        "-1",
        "@SUM(A1)",
        "  =1+1",
        "\t=1+1",
        "\r=1+1",
        "\n=1+1",
    ]) {
        assert.equal(csvCell(value), "\"'" + value + '"');
    }
    assert.equal(csvCell(null), '""');
    assert.equal(csvCell("Receipt 123"), '"Receipt 123"');
});

test("Operational dates use the configured time zone without changing the stored value", () => {
    const value = "2026-12-25T21:30:00Z";
    assert.match(studioDate(value), /Dec 26, 2026/);
    assert.match(studioDate(value, "UTC"), /Dec 25, 2026/);
    assert.equal(studioDate("invalid-date"), "invalid-date");
    assert.equal(studioDate(), "—");
});
