// The times, the schedule and the drawing of the promo codes, without a browser.
import { examples, picture as gamePicture, standing, strip, when } from "../resources/js/promo/winners.ts";
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
    ethiopian,
    ethiopianClock,
    ethiopianDay,
    left,
    range,
    soon,
} from "../resources/js/promo/time.ts";
import { arts, picture } from "../resources/js/promo/art.ts";
import { fixed, fixedNames, setFixed } from "../resources/js/promo/fixed.ts";
import { check, columns } from "../resources/js/promo/excel.ts";
import { feature, pictureNames } from "../resources/js/promo/feature.ts";
import { pictures, tones } from "../resources/js/promo/feature-art.ts";
import { featureOfVisit, following } from "../resources/js/promo/visit.ts";
import { may, opened } from "../resources/js/promo/opens.ts";
import { clash, nextFree, nextRoom, plan, problemOf } from "../resources/js/promo/schedule.ts";
import { giftBox } from "../resources/js/promo/gift.ts";
import { backdrops } from "../resources/js/backdrop.ts";
import { suggestion } from "../resources/js/promo/moving.ts";
import { ownPopup, ownWidget, premium } from "../resources/js/promo/premium.ts";
import { address, buttonText, message, notice, popup, widget } from "../resources/js/promo/view.ts";

const HOUR = 3600000;
const at = (value) => Date.parse(value + "+03:00");
const defaults = JSON.parse(fs.readFileSync("contracts/promo_defaults.json", "utf8"));
const design = defaults.designs[0];
const live = (more = {}) => ({
    kind: "live",
    id: "1",
    code: "DEMO1",
    amount: 100,
    rule: null,
    ends_at: "2027-01-01T10:00:00Z",
    design,
    ...more,
});
const show = { now: Date.parse("2027-01-01T09:00:00Z"), show_end: true };

test("Ethiopian days and clock", () => {
    // Genna is Tahsas 29, Timket is Tir 11, and the year starts on Meskerem 1.
    assert.equal(ethiopianDay(at("2027-01-07T12:00:00")), "ታኅሣሥ 29");
    assert.equal(ethiopianDay(at("2027-01-19T00:00:00")), "ጥር 11");
    assert.deepEqual(ethiopian(at("2027-09-12T00:00:00")), { month: 1, day: 1, year: 2020 });
    assert.deepEqual(ethiopian(at("2027-09-11T23:59:59")), { month: 13, day: 6, year: 2019 });
    assert.equal(ethiopianClock(at("2027-01-01T07:00:00")), "ከጠዋቱ 1:00");
    assert.equal(ethiopianClock(at("2027-01-01T12:30:00")), "ከቀኑ 6:30");
    assert.equal(ethiopianClock(at("2027-01-01T00:00:00")), "ከሌሊቱ 6:00");
    assert.equal(ethiopianClock(at("2027-01-01T18:00:00")), "ከምሽቱ 12:00");
    assert.equal(range(at("2027-01-01T22:00:00"), at("2027-01-02T00:00:00")), "22:00 to 24:00");
    assert.equal(soon(at("2027-01-02T07:00:00"), at("2027-01-01T23:00:00")), "ነገ ከጠዋቱ 1:00");
    assert.deepEqual(left(90061000, 0), [1, "01", "01", "01"]);
});

test("the gift box that says bonus", () => {
    const has = (html) => html.includes('class="gx');
    const own = {
        kind: "own",
        id: "1",
        player: "10000001",
        code: "MINE1",
        amount: 500,
        message: null,
        rule: null,
        ends_at: "2027-01-02T10:00:00Z",
    };
    // Every ready design has a box of its own, in the widget and in the pop-up.
    const seen = new Set();
    for (const one of defaults.designs) {
        assert.ok(has(widget(live({ design: one }), show)) && has(popup(live({ design: one }), show)), one.id);
        seen.add(giftBox(one.art).replace(/gx\d+/g, ""));
    }
    for (const one of premium) {
        const view = { ...own, design: one.id, words: one.words };
        assert.ok(has(ownWidget(view, show)) && has(ownPopup(view, show)), one.id);
        assert.ok(!has(ownWidget(view, { ...show, result: "fail" })), one.id);
        seen.add(giftBox(one.id).replace(/gx\d+/g, ""));
    }
    assert.equal(seen.size, defaults.designs.length + premium.length);
    // It stays as long as there is a bonus to have, and after it was won.
    for (const result of ["load", "ok", "login", "site"])
        assert.ok(has(widget(live(), { ...show, result })), result);
    for (const result of ["fail", "used", "expired"])
        assert.ok(!has(widget(live(), { ...show, result })) && !has(popup(live(), { ...show, result })));
    // A wish, a waiting message and a countdown to a secret code promise nothing yet.
    assert.ok(!has(widget({ kind: "empty", title: "a", line: "b", design }, show)));
    assert.ok(!has(widget({ kind: "soon", title: "a", starts_at: own.ends_at, amount: 5, design }, show)));
    assert.ok(!has(message({ title: "a", line: "b", design }, show.now)));
    // Without movement it stands open, and its word can be a brand's own.
    assert.ok(widget(live({ design: { ...design, backdrop: "none" } }), show).includes("gx still"));
    setFixed({ bonus: "<Gift>" });
    assert.ok(giftBox("genna").includes("&#60;Gift&#62;"));
    setFixed();
    assert.ok(giftBox("unknown").includes("ቦነስ"));
});

test("ready holidays are real days", () => {
    const names = Object.fromEntries(defaults.holidays.map((one) => [one.id, one.from]));
    assert.equal(ethiopianDay(at(names["genna-2027"] + "T00:00:00")), "ታኅሣሥ 29");
    assert.equal(ethiopianDay(at(names["timket-2027"] + "T00:00:00")), "ጥር 11");
    assert.equal(ethiopianDay(at(names["new-year-2020"] + "T00:00:00")), "መስከረም 1");
    assert.equal(ethiopianDay(at(names["meskel-2020"] + "T00:00:00")), "መስከረም 17");
});

test("a row of codes, and the next free time", () => {
    const start = at("2027-01-01T10:00:00");
    const slots = plan("A1\n B2 ,C3\n\n", start, 2);
    assert.deepEqual(
        slots.map((slot) => slot.code),
        ["A1", "B2", "C3"],
    );
    assert.equal(slots[2].start, start + 4 * HOUR);
    const row = (id, code, from, to) => ({
        id,
        code,
        starts_at: new Date(start + from * HOUR).toISOString(),
        ends_at: new Date(start + to * HOUR).toISOString(),
    });
    const rows = [row("x", "OLD", 1, 3)];
    // Two codes can show at a time. A third one waits for the first of them to end.
    assert.equal(clash(slots, rows), undefined);
    const both = [...rows, row("y", "OLD2", 2, 5)];
    const one = [{ code: "NEW", start: start + HOUR, end: start + 4 * HOUR }];
    assert.equal(clash(one, both).code, "OLD");
    assert.equal(clash(one, both, "x"), undefined);
    assert.equal(nextRoom(both, one), start + 3 * HOUR);
    // One code never shows beside itself.
    assert.equal(clash([{ ...one[0], code: "old" }], rows).code, "OLD");
    assert.equal(nextRoom(rows, [{ ...one[0], code: "old" }]), start + 3 * HOUR);
    assert.equal(nextFree(rows, start, 2 * HOUR), start + 3 * HOUR);
    assert.equal(nextFree(rows, start, HOUR), start);
    assert.equal(problemOf(slots, start), "");
    for (const [slot, words] of [
        [{ code: "A B" }, /space/],
        [{ code: "A".repeat(25) }, /24/],
        [{ code: "" }, /Type/],
        [{ code: "A", end: start }, /after the start/],
    ])
        assert.match(problemOf([{ start, end: start + HOUR, ...slot }], start), words);
    assert.match(problemOf(slots, start + 9 * HOUR), /passed/);
});

test("the amount is in the button, and an empty one leaves no trace", () => {
    assert.equal(buttonText(design.button, 1500), "1,500 ብር ስጠኝ");
    assert.equal(buttonText(design.button, null), "ቦነሱን ስጠኝ");
    assert.equal(buttonText("", null), "ቦነሱን ስጠኝ");
    assert.equal(buttonText("{amount} ብር ይውሰዱ", null), "ይውሰዱ");
    assert.equal(address("https://x.example/?c={code}", "A&B"), "https://x.example/?c=A%26B");
});

test("words of people never become markup", () => {
    const bad = `"><img src=x onerror=alert(1)>`;
    const nasty = { ...design, title: bad, line: bad, button: bad, image: "/x" + bad };
    for (const html of [
        widget(live({ code: bad, rule: bad, design: nasty }), {
            ...show,
            link: { url: "https://x/?" + bad, open: "same" },
        }),
        widget(live({ design: nasty }), { ...show, result: "fail", said: bad }),
        popup(live({ code: bad, rule: bad, design: nasty }), show),
        widget({ kind: "holiday", title: bad, line: bad, starts_at: null, design: nasty }, show),
        message({ kind: "message", title: bad, line: bad, design: nasty }, 0),
        notice(
            {
                kind: "notice",
                image: "/x" + bad,
                design: null,
                note: [{ big: true, runs: [{ t: bad, b: true, a: "https://x/" + bad }] }],
                background: bad,
                button: { text: bad, url: "https://x/" + bad },
            },
            0,
        ),
    ])
        assert.ok(!html.includes("<img src=x"), html.slice(0, 300));
});

test("every design draws every state, and only a site's word is a success", () => {
    for (const one of defaults.designs) {
        assert.match(widget(live({ design: one }), show), /DEMO1/);
        assert.match(popup(live({ design: one }), show), /DEMO1/);
        assert.match(
            widget(
                {
                    kind: "soon",
                    title: "x",
                    starts_at: "2027-01-02T00:00:00Z",
                    amount: 50,
                    design: one,
                },
                show,
            ),
            /class="til"/,
        );
        assert.match(widget({ kind: "empty", title: "x", line: "", design: one }, show), /solo/);
    }
    assert.ok(!/ተሳክቷል/.test(widget(live(), { ...show, result: "site" })));
});

test("an announcement has a button only when it is on, and only https links", () => {
    const base = { kind: "notice", image: null, design: null, note: [], background: "light" };
    const button = { text: "Open", url: "https://t.me/x" };
    assert.match(
        notice({ ...base, button }, 0),
        /<a href="https:&#47;&#47;t\.me|<a href="https:\/\/t\.me/,
    );
    assert.ok(!/<a|<button/.test(notice({ ...base, button: null }, 0)));
    const note = [{ runs: [{ t: "words", a: "javascript:alert(1)" }] }];
    assert.ok(!/<a/.test(notice({ ...base, note, button: null }, 0)));
});

test("every design has a picture, a category and words without a bonus", () => {
    const now = at("2026-12-31T12:00:00");
    for (const one of defaults.designs) {
        assert.ok(arts.includes(one.art), one.art);
        assert.ok(["football", "holiday", "other"].includes(one.group), one.id);
        assert.ok(one.wish_title && !/undefined|NaN/.test(picture(one, now)), one.id);
    }
    const clubs = defaults.designs.filter((one) => one.club);
    assert.equal(clubs.length, 10);
    // New Year wishes for the year that begins, this year and every year.
    const [newyear] = defaults.designs.filter((one) => one.id === "newyear");
    const wish = (now) =>
        widget(
            {
                kind: "holiday",
                title: newyear.wish_title,
                line: "",
                starts_at: null,
                design: newyear,
            },
            { now, show_end: true },
        );
    for (const [day, year] of [
        ["2026-12-31T12:00:00", 2027],
        ["2027-01-01T00:00:00", 2027],
        ["2028-01-01T10:00:00", 2028],
    ]) {
        assert.match(wish(at(day)), new RegExp(`መልካም ${year}!`));
        assert.match(wish(at(day)), new RegExp(`>${year}</text>`));
    }
});

test("an Excel sheet is checked row by row before anything is saved", () => {
    const now = at("2027-02-01T10:00:00");
    const rows = check(
        [
            ["A title above the table"],
            columns,
            ["10000001", "DEMO1", 5000, "VIP", "", "", "", "Rule"],
            [10000002, "DEMO2", "1,500 ብር", "", 46055.5, "2027-02-10 18:30", "Hello", ""],
            [],
            ["10000002", "DEMO3", 700, "loyal"],
            ["10000003", "demo1", 400],
            ["", "DEMO5", 300],
            ["10000004", "DEMO 6", 0, "Gold", "2027-02-02 10:00", "2027-02-01 10:00"],
            ["10000005", "DEMO7", 100, "", "", "01/01/2027"],
        ],
        now,
    );
    assert.equal(rows.length, 7);
    assert.deepEqual(
        rows.map((row) => row.mistakes.length > 0),
        [false, false, false, true, true, true, true],
    );
    assert.deepEqual(
        [rows[0].design, rows[1].design, rows[2].design, rows[1].amount, rows[1].player],
        ["vip", "gift", "gem", 1500, "10000002"],
    );
    // A date cell of Excel and a typed date are both in Ethiopian time.
    assert.equal(rows[1].start, at("2026-02-02T12:00:00"));
    assert.equal(rows[1].end, at("2027-02-10T18:30:00"));
    assert.match(rows[2].notes[0], /row 4/);
    assert.match(rows[3].mistakes[0], /Same code as row 3/);
    assert.throws(() => check([["Name", "Code"]], now), /Player ID/);
    assert.throws(() => check([columns], now), /no players/);
});

test("every design moves in its own way, or not at all when that is chosen", () => {
    const kinds = backdrops.map(([key]) => key);
    const css = fs.readFileSync("resources/js/promo/promo.css", "utf8");
    for (const one of defaults.designs) {
        assert.ok(kinds.includes(suggestion(one.art)) && suggestion(one.art) !== "none", one.id);
        const football = one.group === "football";
        for (const draw of [widget, popup]) {
            const html = draw(live({ design: one }), show);
            assert.match(html, /class="fx/, one.id);
            // The ball or the fans are a second drawing on top of the picture.
            assert.equal(/<svg[^>]*class="act/.test(html), football, one.id);
            const names = [...html.matchAll(/<g class="([a-z-]+)"/g)].map((x) => x[1]);
            if (football) for (const name of names) assert.ok(css.includes("." + name), name);
            assert.equal((html.match(/<svg/g) || []).length, (html.match(/<\/svg>/g) || []).length);
            assert.doesNotMatch(html, /undefined|NaN/, one.id);
            const still = draw(live({ design: { ...one, backdrop: "none" } }), show);
            assert.doesNotMatch(still, /class="fx|<svg[^>]*class="act/, one.id);
            const other = draw(live({ design: { ...one, backdrop: "hearts" } }), show);
            assert.match(other, /class="heart/, one.id);
        }
        // A goal is only for the club that won. A club that lost sees the ball come back from the bar.
        if (one.club) {
            const html = popup(live({ design: one }), show);
            const won = one.mood === "happy";
            assert.equal(html.includes("ጎል!"), won, one.id);
            assert.equal(html.includes('class="pp-bit"'), won, one.id);
            assert.equal(html.includes('class="bar"'), !won, one.id);
            for (const layer of ["near", "far", "fans"]) assert.equal(html.split(`<g class="${layer}">`).length, 2, one.id);
        }
        // A small picture in the Studio stays still, with everything in its place.
        const small = picture(one, show.now);
        assert.equal((small.match(/<svg/g) || []).length, 1);
    }
    for (const one of premium) {
        const own = { kind: "own", id: "1", player: "1001", code: "A1", amount: 10, design: one.id, words: one.words, message: null, rule: null, ends_at: "2027-01-01T10:00:00Z" };
        for (const draw of [ownWidget, ownPopup]) assert.match(draw(own, show), /class="fx/);
    }
});

test("the moving parts ask for no motion library and move only what is cheap", () => {
    for (const file of ["backdrop.css", "promo/promo.css"]) {
        const css = fs.readFileSync("resources/js/" + file, "utf8");
        for (const [, name, body] of css.matchAll(/@keyframes ((?:fx|act|club|joy|sob)-[\w-]+)\{((?:[^{}]*\{[^{}]*\})*)\}/g))
            for (const [, property] of body.matchAll(/[{;]([a-z-]+):/g))
                assert.ok(["transform", "opacity", "animation-timing-function"].includes(property), name + " " + property);
        assert.match(css, /prefers-reduced-motion:\s*reduce/);
        assert.match(css, /animation-play-state:\s*paused/);
        // The build drops a short form without a name, and its parts stand still for players.
        assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ""), /animation:\s*0s(?![^;}]*var\()/);
    }
});

test("the short lines of every card can be written anew, and never become markup", () => {
    const contract = JSON.parse(fs.readFileSync("contracts/promo.schema.json", "utf8"));
    assert.deepEqual(Object.keys(contract.properties.words.properties), Object.keys(fixed));
    const offered = fixedNames.flatMap(([, lines]) => lines.map(([key]) => key));
    assert.deepEqual([...offered].sort(), Object.keys(fixed).sort());
    const own = { kind: "own", id: "1", player: "1001", code: "A1", amount: 10, design: "vip", message: null, rule: null, ends_at: "2027-01-01T10:00:00Z" };
    const words = { ...premium[0].words, background: "#102030", button_color: "#ff8800", backdrop: "hearts" };
    try {
        assert.match(widget(live(), show), /የሚያበቃው በ/);
        setFixed({ ends: "Ends <b>in</b>", copy: "Copy it", ok: "Done!", player: "ID", hours: " " });
        assert.match(widget(live(), show), /Ends &#60;b&#62;in/);
        assert.match(widget(live(), { ...show, copy: true }), /data-copy>Copy it</);
        assert.match(widget(live(), { ...show, result: "ok" }), /Done!<small>ቦነስዎ ገብቷል/);
        const pop = ownPopup({ ...own, words }, show);
        assert.match(pop, /ID <b>1001/);
        assert.match(pop, /--gb:#102030;--gf:linear-gradient\(#ff8800,#ff8800\)/);
        assert.match(pop, /class="heart/);
    } finally {
        setFixed(null);
    }
    assert.match(ownWidget({ ...own, words: premium[0].words }, show), /style="">/);
});

test("a deposit first leads there only when the website has a way, and names the sum only when the brand wants it", () => {
    const wants = (amount, go) => ({ ...show, result: "deposit", deposit: { amount, go } });
    const own = { kind: "own", id: "1", player: "1001", code: "A1", amount: 750, design: "vip", words: premium[0].words, message: null, rule: null, ends_at: "2027-01-01T10:00:00Z" };
    for (const draw of [(s) => widget(live(), s), (s) => popup(live(), s), (s) => ownWidget(own, s), (s) => ownPopup(own, s)]) {
        const full = draw(wants(1500, true));
        assert.ok(full.includes("<span>ይህ ቦነስ ለቀመር ቋሚ ደንበኞች ብቻ ነው።<small>የቀመር ደንበኛ ይሁኑ። የሚቀጥለው ቦነስ ተካፋይ እንዲሆኑ</small>"));
        // Players shouldn't learn the smallest sum.
        assert.doesNotMatch(full, /1,500/);
        assert.match(full, /data-deposit>ዲፖዚት ያድርጉ</);
        assert.match(full, /data-redeem[^>]*>(100|750) ብር ስጠኝ</);
        const bare = draw(wants(0, false));
        assert.match(bare, /ይህ ቦነስ ለቀመር/);
        assert.doesNotMatch(bare, /data-deposit|\{amount\}/);
        assert.match(bare, /data-redeem/);
        // A brand can still write a line of its own with the sum.
        try {
            setFixed({ deposit: "መጀመሪያ {amount} ብር ዲፖዚት ያድርጉ።" });
            assert.match(draw(wants(1500, true)), /<span>መጀመሪያ 1,500 ብር ዲፖዚት ያድርጉ።<small>/);
            assert.match(draw(wants(0, false)), /<span>መጀመሪያ ዲፖዚት ያድርጉ።<small>/);
        } finally {
            setFixed(null);
        }
    }
});

test("the script reads any sum from the words of the website", () => {
    const code = fs.readFileSync("resources/js/promo/redeem-code.js", "utf8");
    const says = Function(/function says\(one, page\) \{[\s\S]*?\n  \}/.exec(code)[0] + "; return says")();
    const one = defaults.redeem.answers.find((answer) => answer.result === "deposit");
    for (const [sum, amount] of [["500", 500], ["1,500", 1500], ["1,000.00", 1000], ["10 000", 10000], ["50.5", 50]])
        assert.equal(says(one, `x\nDeposit ${sum} ETB to activate the Promo Code.\ny`)?.[2], amount, sum);
    assert.equal(says(one, "Deposit ETB to activate the Promo Code."), null);
    assert.equal(says(one, "Deposit 500 ETB today. The promo code does not exist"), null);
    // Signs in the words of a website are only signs, and a sum can stand at the end.
    assert.equal(says({ text: "ዲፖዚት (ብር) {amount}", result: "deposit" }, "ዲፖዚት (ብር) 2,000")[2], 2000);
    assert.deepEqual(says(defaults.redeem.answers[0], "The promo code does not exist"), ["fail", "The promo code does not exist"]);
});

test("another feature at each visit, and none again before all the others", () => {
    const ids = ["a", "b", "c", "d", "e"];
    const list = ids.map((id) => ({ id }));
    for (let start = 0; start < 5; start++) {
        let seen = [];
        const shown = Array.from({ length: 15 }, () => {
            const [one, next] = following(list, seen, start / 5);
            seen = next;
            return one.id;
        });
        assert.equal(shown[0], ids[start], "somebody new starts anywhere");
        for (let round = 0; round < 15; round += 5) assert.deepEqual(shown.slice(round, round + 5).sort(), ids);
        shown.slice(1).forEach((id, i) => assert.notEqual(id, shown[i]));
    }
    // The list changes between two visits: what is gone doesn't matter, and what is new has its turn.
    assert.deepEqual(following(list, ["a", "gone", "b"]), [{ id: "c" }, ["a", "gone", "b", "c"]]);
    assert.deepEqual(following([{ id: "new" }, ...list], ids)[0], { id: "new" });
    assert.deepEqual(following(list, ["a", "b", "c", "d", "gone"], 0)[0], { id: "e" });
    assert.deepEqual(following([list[0]], ["a"]), [{ id: "a" }, ["a"]]);
    assert.deepEqual(following([], ["a"]), [undefined, []]);
});

test("both widgets of a page show the same feature, and a browser that keeps nothing gets one too", () => {
    const list = ["a", "b", "c"].map((id) => ({ id }));
    const kept = new Map();
    const before = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    const page = (storage) => {
        const origin = "https://cms.example";
        const frames = [0, 1].map(() => ({ location: { origin }, length: 0 }));
        const top = Object.assign({ length: 2, location: {} }, frames);
        Object.defineProperty(globalThis, "localStorage", { configurable: true, get: storage });
        return frames.map((frame) => () => {
            Object.assign(globalThis, { window: frame, location: frame.location });
            frame.top = top;
            return featureOfVisit(list, "/embed/promo/x").id;
        });
    };
    const store = () => ({ getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, value) });
    const shown = Array.from({ length: 6 }, () => {
        const [one, other] = page(store);
        const id = one();
        assert.deepEqual([other(), one()], [id, id]);
        return id;
    });
    assert.deepEqual([shown.slice(0, 3).sort(), shown.slice(3).sort()], [["a", "b", "c"], ["a", "b", "c"]]);
    const [alone, beside] = page(() => { throw Error("blocked"); });
    assert.equal(alone(), beside());
    delete globalThis.window;
    delete globalThis.location;
    if (before) Object.defineProperty(globalThis, "localStorage", before);
    else delete globalThis.localStorage;
});

test("every feature has its words and three drawings, and words never become markup", () => {
    const names = Object.keys(pictures);
    for (const list of [Object.keys(tones), Object.keys(pictureNames), defaults.features.list.map((one) => one.picture)])
        assert.deepEqual([...list].sort(), [...names].sort());
    for (const one of defaults.features.list) {
        const html = feature(one);
        assert.equal((html.match(/<li><div class="pic">/g) || []).length, 3);
        // Nothing depends on a domain: a short link opens on the website that the player is on.
        assert.ok(one.url.startsWith("/en/"), one.id);
        const on = (website) => feature(one, { website, target: "_top" });
        assert.match(on("https://new.example"), /<a class="go" href="https:[^"]*new\.example[^"]*" target="_top"/);
        assert.ok(!/class="go"/.test(on(null)));
        assert.ok(!/undefined|NaN|<img|https?:\/\//.test(html), one.id);
        // Every cut-out and color that a drawing uses is there.
        for (const [, id] of html.matchAll(/url\(#([\w-]+)\)/g)) assert.ok(html.includes(`id="${id}"`), one.id + " " + id);
        assert.ok(html.length < 16000, one.id + " is heavy: " + html.length);
    }
    // The card says that it counts in some competitions only, and holds all of them.
    const goals = defaults.features.list.find((one) => one.id === "goals");
    assert.equal(goals.only.length, 18);
    const limited = feature(goals);
    assert.ok(limited.includes("በ18 ውድድሮች ብቻ") && limited.includes("<li><b>Premier League</b> <i>England</i></li>"));
    assert.ok(limited.includes("<li><b>UEFA Europa League</b></li>") && /<b>Bundesliga<\/b> <i>Germany&#?\w+;s second division<\/i>/.test(limited));
    assert.equal((limited.match(/<li><b>/g) || []).length, 18);
    assert.ok(!/class="(only|sheet)"/.test(feature({ ...goals, only: [] })));
    const bad = `"><img src=x onerror=alert(1)>`;
    const html = feature({ only: [bad, bad + ", " + bad], picture: "x", title: bad, text: bad, steps: [bad, bad, bad], button: bad, url: "https://x/" + bad });
    assert.ok(!html.includes("<img src=x"));
    const [first] = defaults.features.list;
    assert.ok(!/class="go"/.test(feature({ ...first, url: "" })));
    const away = feature({ ...first, url: "https://t.me/x" }, { website: "https://a.example", target: "_top" });
    assert.match(away, /href="https:[^"]*t\.me[^"]*" target="_top"/);
    assert.ok(!/class="go"/.test(feature({ ...first, url: "//evil.example" }, { website: "https://a.example", target: "_top" })));
});

test("the winners: each player once, the sum rounded down, and no old list", () => {
    const now = at("2027-01-02T00:04:00");
    const row = (player, game, sum, time, money = "ETB") => ({ player, game, sum, time, money });
    const rows = [
        row("36****055", "JetX", 128353, "2027-01-01T14:45:00"),
        row("36****836", "JetX", 173627.99, "2027-01-01T05:45:00"),
        row("36****836", "JetX", 176498.93, "2027-01-01T05:47:17.02"),
        row("36123456", "Bingo Star", 90000, "2027-01-01T00:18:00"),
        row("36****099", "JetX", 9e9, "2027-01-01T05:45:00", "USD"),
        row("36****099", "", 500, "2027-01-01T05:45:00"),
        row("36****099", "JetX", "500", "2027-01-01T05:45:00"),
        row("36****099", "JetX", 500, "yesterday"),
        null,
    ];
    const wins = standing(rows, "day", now);
    assert.deepEqual(wins.map((one) => [one.player, one.sum]), [["36****836", 176498.93], ["36****055", 128353], ["36****56", 90000]]);
    const html = strip(wins, "day", "en");
    assert.match(html, /Daily winners<small>January 1</);
    assert.match(html, /176,498 <small>birr</);
    assert.ok(!html.includes("36123456"));
    assert.match(strip(wins, "month", "am"), /የወሩ አሸናፊዎች<small>ጃንዋሪ</);
    assert.equal(when([...wins, { ...wins[0], at: Date.parse("2026-12-30T10:00:00Z") }], "month", "en"), "Dec 30 – Jan 1");
    // The day before yesterday is not a daily list any more, and the month may be older.
    assert.deepEqual(standing(rows, "day", now + 3 * 24 * HOUR), []);
    assert.equal(standing(rows, "month", now + 20 * 24 * HOUR).length, 3);
    for (const none of [null, [], "x", [{}]]) assert.deepEqual(standing(none, "day", now), []);
    const bad = strip([{ ...wins[0], game: "<img src=x>", player: "<b>" }], "day", "en");
    assert.ok(!/<img src=x|<b><b>/.test(bad));
});

test("the pictures of the winners are there, and the example says that it is one", () => {
    for (const name of ["JetX", "Aviator", "Bingo Star", "Chicken Crash", "Cash Show", "Keno Express", "Hi-Lo", "JetX3", "PlinkoX", "Zeppelin", "Fortune Coins 2", "Multi Hot 5", "3 Roaring Bells", "777 Coins", "Fast Keno", "Keno", "Egyptian Legends", "Fruity Wilds", "Habesha Fortune 5"])
        assert.ok(fs.existsSync("public" + gamePicture(name)), name);
    for (const name of ["constructor", "New Game", ""]) assert.equal(gamePicture(name), undefined);
    for (const place of ["day", "month"]) assert.match(strip(examples(place, Date.now()), place, "en", true), /<small>Example</);
});

test("the website script passes on only what the widget shows", () => {
    const code = fs.readFileSync("resources/js/promo/redeem-code.js", "utf8");
    const asks = [...code.matchAll(/fetch\('([^']+)'/g)].map((found) => found[1]);
    assert.deepEqual(asks, ["/siteapi/Statistics/GetTopWinners?dateType="], "an address without a domain");
    assert.ok(!/documentId/.test(code));
    // Some website editors break other letters.
    assert.match(code, /^[\x00-\x7f]*$/);
});

test("a pop-up opens so many times for each account and code, and again after some hours", () => {
    const store = new Map();
    const before = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
        configurable: true,
        value: { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) },
    });
    try {
        const hour = 3600000;
        const rule = { times: 2, hours: 12 };
        const t = 1800000000000;
        const open = (who, what, now) => {
            const free = may(who, what, rule, now);
            if (free) opened(who, what, rule, now);
            return free;
        };
        // Before the login, and then as the player who logs in: two times together.
        assert.ok(open(null, "a", t));
        assert.ok(open("10000001", "a", t + 1));
        assert.ok(!open("10000001", "a", t + 2));
        assert.ok(!open(null, "a", t + 3), "logged out it is still the same person");
        // Another account, and another code, have their own count.
        assert.ok(open("10000002", "a", t + 4));
        assert.ok(open("10000002", "a", t + 5));
        assert.ok(!open("10000002", "a", t + 6));
        assert.ok(!open("10000001", "a", t + 7));
        assert.ok(open("10000001", "b", t + 8));
        // Twelve hours after the first time it is two times again.
        assert.ok(!open("10000001", "a", t + 12 * hour - 1));
        assert.ok(open("10000001", "a", t + 12 * hour));
        assert.ok(open("10000001", "a", t + 13 * hour));
        assert.ok(!open("10000001", "a", t + 14 * hour));
        // Once and never again, and without a limit.
        opened("10000001", "c", { times: 1, hours: null }, t);
        assert.ok(!may("10000001", "c", { times: 1, hours: null }, t + 999 * hour));
        assert.ok(may("10000001", "c", {}, t));
        store.set("kemerPromoOpens", "broken");
        assert.ok(may("10000001", "a", rule, t));
    } finally {
        if (before) Object.defineProperty(globalThis, "localStorage", before);
        else delete globalThis.localStorage;
    }
});

test("a code that is over, or that the player has had, cannot be pressed", () => {
    const view = { kind: "over", id: "1", code: "<b>X", amount: 500, rule: "R", ends_at: new Date().toISOString(), design: defaults.designs[0], taken: 10000 };
    const show = { now: Date.now(), show_end: true };
    const html = widget(view, show);
    assert.match(html, /ቦነሱ አልቋል<small>10,000 ተጫዋቾች ተጠቅመውበታል</);
    assert.ok(!/data-redeem|data-until|<b>X/.test(html));
    assert.ok(!/<small>/.test(widget({ ...view, taken: null }, show)));
    const had = widget({ ...view, kind: "live", had: true }, show);
    assert.match(had, /ይህን ቦነስ ወስደዋል/);
    assert.ok(!/data-redeem/.test(had));
    const own = { kind: "own", id: "2", player: "10000001", code: "VIP-1", amount: 5000, design: "vip", words: premium[0].words, message: null, rule: "R", ends_at: new Date(0).toISOString() };
    const mine = ownWidget(own, { ...show, had: true }, false);
    assert.match(mine, /5,000/);
    assert.match(mine, />VIP-1<\/div><div class="acts"><p class="shut">ይህን ቦነስ ወስደዋል</);
    assert.ok(!/data-redeem|data-next|data-until/.test(mine));
});
