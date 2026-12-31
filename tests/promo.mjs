// The times, the schedule and the drawing of the promo codes, without a browser.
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
import { clash, nextFree, plan, problemOf } from "../resources/js/promo/schedule.ts";
import { address, buttonText, notice, popup, widget } from "../resources/js/promo/view.ts";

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
    const rows = [
        {
            id: "x",
            code: "OLD",
            starts_at: new Date(start + HOUR).toISOString(),
            ends_at: new Date(start + 3 * HOUR).toISOString(),
        },
    ];
    assert.equal(clash(slots, rows).code, "OLD");
    assert.equal(clash(slots, rows, "x"), undefined);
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
    assert.equal(buttonText(design.button, 1500), "1,500 ብር ሪደም ያድርጉ");
    assert.equal(buttonText(design.button, null), "ሪደም ያድርጉ");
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
        notice(
            {
                kind: "notice",
                title: bad,
                text: bad,
                image: null,
                footer: bad,
                account: bad,
                button: bad,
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
    assert.ok(
        !/<a class="red"/.test(notice({ ...defaults.notice, kind: "notice" }, 0)),
        "no account, no button",
    );
});
