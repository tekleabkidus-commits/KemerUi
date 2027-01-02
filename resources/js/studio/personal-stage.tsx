import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Data } from "../model";
import { deck, goTo, goToNext, slides } from "../promo/deck";
import sheet from "../promo/promo.css?inline";
import stage from "../promo/stage.css?inline";
import { ownPopup, ownWidget, type Own } from "../promo/premium";
import { esc } from "../promo/art";
import { popup, resultBox, tick, widget, type Result, type View } from "../promo/view";
import { example, lookOf, ServerTime, show } from "./promo-view";
import { Button, Card, Tabs, Toggle } from "./ui";

let styles: CSSStyleSheet[] | undefined;
const both = () =>
    (styles ??= [sheet, stage].map((text) => {
        const style = new CSSStyleSheet();
        style.replaceSync(text);
        return style;
    }));

/**
 * What players see, with buttons and slides that work. `act` hears what is
 * pressed: the name of the button, and which slide it is on.
 */
export function Screen({
    html,
    width,
    label,
    act,
}: {
    html: string;
    width?: number;
    label: string;
    act: (name: string, slide: number, root: ShadowRoot) => void;
}) {
    const outer = useRef<HTMLDivElement>(null);
    const inner = useRef<HTMLDivElement>(null);
    const at = useRef(0);
    const heard = useRef(act);
    heard.current = act;
    useLayoutEffect(() => {
        const host = inner.current!;
        let root = host.shadowRoot;
        if (!root) {
            root = host.attachShadow({ mode: "open" });
            root.adoptedStyleSheets = both();
            const made = root;
            slides(made, (i) => (at.current = i));
            made.addEventListener("click", (event) => {
                const target = event.target as HTMLElement;
                const slide = target.closest(".sl");
                const place = slide ? [...slide.parentElement!.children].indexOf(slide) : 0;
                const name = target.closest("[data-redeem]")
                    ? "redeem"
                    : target.closest("[data-close]")
                      ? "close"
                      : target.classList.contains("over")
                        ? "close"
                        : target.closest<HTMLElement>("[data-act]")?.dataset.act;
                if (!name) return;
                event.preventDefault();
                heard.current(name, place, made);
            });
            made.addEventListener("keydown", (event) => {
                if ((event as KeyboardEvent).key !== "Enter") return;
                if ((event.target as HTMLElement).matches("input"))
                    heard.current("activate", 0, made);
            });
        }
        root.innerHTML = html;
        const rail = root.querySelector<HTMLElement>(".pane .rail, .rail");
        if (rail && at.current)
            goTo(rail, (at.current = Math.min(at.current, rail.children.length - 1)), true);
        const timer = setInterval(() => tick(root, ServerTime.now()), 1000);
        return () => clearInterval(timer);
    }, [html]);
    useLayoutEffect(() => {
        const fit = () => {
            if (!outer.current || !inner.current) return;
            const scale = width ? Math.min(1, outer.current.clientWidth / width) || 1 : 1;
            inner.current.style.transform = scale < 1 ? `scale(${scale})` : "";
            outer.current.style.height = inner.current.offsetHeight * scale + "px";
        };
        fit();
        const observer = new ResizeObserver(fit);
        observer.observe(outer.current!);
        observer.observe(inner.current!);
        return () => observer.disconnect();
    }, [width]);
    return (
        <div ref={outer} className="k-drawing" role="group" aria-label={label}>
            <div ref={inner} style={{ width: width || "100%" }} />
        </div>
    );
}

const x = '<button type="button" class="x" data-act="close" aria-label="Close pop-up">×</button>';
type Live = Extract<View, { kind: "live" }>;

/** The codes for everyone that are live now, as players see them. */
export function liveNow(promo: Data, images: Data[]): Live[] {
    const now = ServerTime.now();
    const { document: doc, codes } = promo;
    if (!doc.enabled) return [];
    return codes
        .filter(
            (row: Data) =>
                row.enabled && Date.parse(row.starts_at) <= now && now < Date.parse(row.ends_at),
        )
        .sort((a: Data, b: Data) => Date.parse(a.ends_at) - Date.parse(b.ends_at))
        .slice(0, 2)
        .map((row: Data) => ({
            kind: "live",
            id: row.id,
            code: row.code,
            amount: row.amount,
            rule: row.own_rule || doc.rules.find((one: Data) => one.id === row.rule)?.text || null,
            ends_at: row.ends_at,
            design: lookOf(
                doc.designs.find((one: Data) => one.id === row.design) || doc.designs[0],
                images,
            ),
        }));
}

export const ownOf = (row: Data, words: Data): Own => ({
    kind: "own",
    id: row.id,
    player: row.player,
    code: row.code,
    amount: row.amount,
    design: row.design,
    words: words[row.design],
    message: row.message,
    rule: row.rule,
    ends_at: row.ends_at,
});

export const statuses: Record<string, [string, string]> = {
    wait: ["Waiting", "wait"],
    ok: ["Redeemed", "live"],
    fail: ["Not accepted", "wait"],
    deposit: ["Needs a deposit", "wait"],
    used: ["Already used", ""],
    end: ["Ended", ""],
    soon: ["Not started", ""],
};
export const endings: Record<string, [string, string]> = {
    wait: [
        "Opens after login, as often as your settings say, until the code is redeemed or its time ends.",
        "Under the bonus the player sees their own ID, so they know it is theirs.",
    ],
    two: [
        "The player swipes, or uses the arrows, in the pop-up and the widget.",
        "The slides of the widget also move by themselves, and rest while the player touches them. The personal code comes first.",
    ],
    ok: [
        "The pop-up says thank you once and never opens for this code again. The widget keeps the card for some hours.",
        "If a promo for everyone is live too, the button opens it next.",
    ],
    fail: [
        "Your site gives the same answer for a used code and a wrong code, so we don’t say which it was.",
        "The pop-up stops for this player. The widget keeps the code until its days end, so they can try once more.",
    ],
    deposit: [
        "Your site asks for a deposit first. The player sees that this bonus is for regular customers, in the pop-up and the widget.",
        "The code stays for them, and the pop-up opens again as often as your settings say.",
    ],
    expired: [
        "The time ran out while the pop-up was open.",
        "At the next visit it is gone, and the player sees only the normal promo.",
    ],
};

type Answer = "ok" | "fail" | "deposit";
interface Sheet {
    /** The player types a code on the website's own page. */
    typed: boolean;
    value: string;
    state: "" | "load" | Answer;
}
const sheetHtml = (sheet: Sheet) => {
    const said = {
        load: ["load", "Activating…"],
        ok: ["ok", "Sample: bonus added"],
        fail: ["fail", "The promo code does not exist"],
        deposit: ["fail", "Deposit 500 ETB to activate the Promo Code."],
    }[sheet.state || "load"];
    const box = sheet.state
        ? resultBox(said[0] as Result).replace(/<span>.*<\/span>/s, `<span>${esc(said[1])}</span>`)
        : "";
    return `<div class="over"><div class="sheet">${sheet.typed ? x : ""}<h3>Promo code</h3><small>${sheet.typed ? "Your site’s own page. The player types the code here, without our button." : "Your site’s own window. The script does this part for the player."}</small><input aria-label="Promo code" placeholder="Enter your promo code" value="${esc(sheet.value)}" ${sheet.typed ? 'autocomplete="off" autocapitalize="characters" spellcheck="false"' : "readonly"}>${box}<button type="button" class="red${sheet.state === "load" ? " prs" : ""}" ${sheet.typed ? 'data-act="activate"' : "disabled"}>Activate</button></div></div>`;
};

/** A made-up website that shows what one player sees. Nothing here touches a real code. */
export function PlayerStage({
    list,
    promo,
    images,
    first,
}: {
    /** The answer about personal codes. */
    list: Data;
    promo: Data;
    images: Data[];
    first: string;
}) {
    const rows: Data[] = list.rows;
    const [who, setWho] = useState(first || rows[0]?.player || "10000099");
    const [signed, sign] = useState(true);
    const [everyone, setEveryone] = useState(true);
    const [answer, setAnswer] = useState<Answer>("ok");
    const [device, setDevice] = useState<"phone" | "desk">("phone");
    const [open, setOpen] = useState(true);
    const [sheet, setSheet] = useState<Sheet | null>(null);
    /** What became of a code in this visit, and the codes that are gone for a player. */
    const [now_, setNow] = useState<Record<string, Answer>>({});
    const [gone, setGone] = useState<Record<string, Answer>>({});
    const [note, say] = useState("");
    const timers = useRef<number[]>([]);
    const stop = () => {
        timers.current.forEach(clearTimeout);
        timers.current = [];
    };
    useEffect(() => stop, []);

    const doc = promo.document;
    const key = (id: string, player = who) => player + " " + id;
    /** One code belongs to one player. A code for everyone goes away for each player alone. */
    const mine = signed && list.enabled ? rows.filter((row) => row.player === who) : [];
    /** A code that the site refused stays in the widget, and the pop-up leaves it out. */
    const stands = (what: string, where: "p" | "w") =>
        what === "wait" || what === "deposit" || (what === "fail" && where === "w");
    const became = (row: Data): string => gone[row.id] || row.status;
    const slidesOf = (where: "p" | "w"): (Own | Live)[] => [
        ...mine.filter((row) => stands(became(row), where)).map((row) => ownOf(row, list.words)),
        ...(everyone ? liveNow(promo, images) : []).filter((one) =>
            stands(gone[key(one.id)] || "wait", where),
        ),
    ];
    const state = (id: string) => {
        // The player's browser keeps in mind that a deposit comes first.
        const result = now_[id] || [gone[id], gone[key(id)]].find((what) => what === "deposit");
        return {
            ...show(doc),
            copy: false,
            ...(result && { result: result as Result, deposit: { amount: 500, go: true } }),
        };
    };
    const inside = { p: slidesOf("p"), w: slidesOf("w") };
    const own = inside.p.filter((one) => one.kind === "own");
    const live = inside.w.filter((one) => one.kind === "live");
    const parts = (where: "p" | "w") =>
        inside[where].map((one, _, all) => {
            if (one.kind === "live") return (where === "p" ? popup : widget)(one, state(one.id));
            const more = all.some((other) => other !== one && !now_[other.id]);
            return (where === "p" ? ownPopup : ownWidget)(one, state(one.id), more);
        });

    const visit = () => {
        stop();
        setGone((old) => ({
            ...old,
            ...Object.fromEntries(
                Object.entries(now_).map(([id, what]) => [
                    rows.some((row) => row.id === id) ? id : key(id),
                    what,
                ]),
            ),
        }));
        setNow({});
        setSheet(null);
        setOpen(true);
        say("");
    };
    const later = (steps: [number, () => void][]) => {
        let at = 0;
        for (const [wait, step] of steps)
            timers.current.push(window.setTimeout(step, (at += wait)));
    };
    const redeem = (one: Own | Live) => {
        stop();
        const window_ = (value: string, state: Sheet["state"]) =>
            setSheet({ typed: false, value, state });
        window_("", "");
        later([
            [600, () => window_(one.code, "")],
            [700, () => window_(one.code, "load")],
            [1000, () => window_(one.code, answer)],
            [
                1100,
                () => {
                    setNow((old) => ({ ...old, [one.id]: answer }));
                    setSheet(null);
                    setOpen(true);
                },
            ],
        ]);
    };
    const typed = (value: string) => {
        if (!value) return;
        stop();
        setSheet({ typed: true, value, state: "load" });
        const same = (code: string) => code.toLowerCase() === value.toLowerCase();
        const row = rows.find((one) => same(one.code));
        const code = liveNow(promo, images).find((one) => same(one.code));
        let what: Sheet["state"] = "fail";
        let text = "";
        if (row) {
            const left = stands(became(row), "w") && now_[row.id] !== "ok";
            what = left ? "ok" : "fail";
            if (left)
                text =
                    row.player === who
                        ? `Our script saw it. ${row.code} is gone from the pop-up and the widget.`
                        : `Our script saw it. ${row.code} was for player ${row.player}, so it is gone for them.`;
        } else if (code) {
            what = gone[key(code.id)] === "ok" || now_[code.id] === "ok" ? "fail" : "ok";
            if (what === "ok")
                text = `Our script saw it. ${code.code} is gone for this player. Other players still see it.`;
        }
        later([
            [
                900,
                () => {
                    setSheet({ typed: true, value, state: what });
                    say(text);
                    const id = row ? row.id : code && key(code.id);
                    if (what !== "ok" || !id) return;
                    setGone((old) => ({ ...old, [id]: "ok" }));
                    setNow(({ [row ? row.id : code!.id]: _, ...old }) => old);
                },
            ],
        ]);
    };

    const desk = device === "desk";
    const bar = signed
        ? `<button type="button" class="pcb" data-act="page">PromoCode</button><span class="pid">ID ${esc(who)}</span>`
        : '<button type="button" class="log" data-act="login">Log in</button>';
    const over = sheet
        ? sheetHtml(sheet)
        : open && inside.p.length
          ? `<div class="over"><div class="${own.length ? "gpop" : "pop"}${desk && own.length ? " land" : ""}">${x}<div class="pane${desk && own.length ? " land" : ""}">${deck("p", parts("p"))}</div></div></div>`
          : "";
    const inline = inside.w.length
        ? deck("w", parts("w"))
        : widget(
              example(
                  "empty",
                  lookOf(
                      doc.designs.find((one: Data) => one.id === doc.messages.design),
                      images,
                  ),
                  doc,
              ),
              state(""),
          );
    const html = `<div class="stage ${device}"><div class="site"><div class="sbar"><strong>KemerBet</strong>${desk ? "<u></u><u></u><u></u>" : ""}${bar}</div><div class="sin"><div class="hero" aria-hidden="true"><u></u><u></u></div>${inline}<div class="gm" aria-hidden="true">${"<u></u>".repeat(12)}</div></div>${over}</div></div>`;

    const act = (name: string, slide: number, root: ShadowRoot) => {
        // The pop-up lies over the widget, so only the one in front can be pressed.
        const front = inside[open && inside.p.length ? "p" : "w"];
        if (name === "redeem" && front[slide]) redeem(front[slide]);
        else if (name === "close") {
            stop();
            if (sheet) setSheet(null);
            else setOpen(false);
        } else if (name === "login") {
            visit();
            sign(true);
        } else if (name === "page") {
            stop();
            setOpen(false);
            setSheet({ typed: true, value: "", state: "" });
        } else if (name === "activate" && sheet?.typed)
            typed(root.querySelector("input")!.value.trim());
    };

    const found = mine[0];
    // A code that is still in the widget says more than one that is gone.
    const past = found && became(mine.find((row) => became(row) === "fail") || found);
    const kept = Object.values(now_).at(-1);
    const text = !signed
        ? live.length
            ? "Not logged in, so the site doesn’t know the player. They see only the promo for everyone."
            : "Not logged in, and no promo for everyone is live. No pop-up opens."
        : !list.enabled
          ? "Personal codes are off, so this player sees only the promo for everyone."
          : !found
            ? "This ID is not in your Excel list, so nothing changes for this player."
            : kept
              ? endings[kept][0]
              : own.length
                ? `${own.length > 1 ? own.length + " personal bonuses are" : "A personal bonus is"} waiting${live.length ? `, and ${live.length > 1 ? "two codes for everyone are" : "the code for everyone is"} in the slides too` : ""}. The pop-up opens as often as your settings say, until ${own.length > 1 ? "each code" : "the code"} is redeemed or its time ends.`
                : {
                      ok: "Already redeemed. The personal pop-up no longer opens, and the promo for everyone is back.",
                      fail: "Your site did not accept this code. The personal pop-up no longer opens, but the widget keeps the code until its days end.",
                      used: "This code was used. The personal pop-up no longer opens.",
                      soon: "This bonus has not started yet. Until then the player sees only the promo for everyone.",
                  }[past as string] ||
                  "This bonus was not redeemed in time, so it has disappeared. The player sees only the promo for everyone.";
    const players = [...new Set([...rows.map((row) => row.player as string), who, "10000099"])];
    const kindOf = (player: string) => {
        const has = rows.filter((row) => row.player === player);
        const waiting = has.filter((row) => row.status === "wait" && !gone[row.id]).length;
        return !has.length
            ? "not in the list"
            : has.length > 1
              ? `${has.length} codes, ${waiting} waiting`
              : gone[has[0].id] === "ok"
                ? "redeemed here"
                : statuses[became(has[0])][0].toLowerCase();
    };
    return (
        <div className="k-player">
            <div className="k-form">
                <Card title="What this player sees" text={text}>
                    <div className="k-inline">
                        <Button kind="go" onClick={visit}>
                            Visit the site again
                        </Button>
                        <Button
                            onClick={() => {
                                visit();
                                sign(!signed);
                            }}
                        >
                            {signed ? "Log out" : "Log in"}
                        </Button>
                    </div>
                    {note && <p role="status">{note}</p>}
                </Card>
                <Card title="Player">
                    <label>
                        Player ID
                        <select
                            value={who}
                            onChange={(event) => {
                                visit();
                                setWho(event.target.value);
                            }}
                        >
                            {players.map((player) => (
                                <option key={player} value={player}>
                                    {player} · {kindOf(player)}
                                </option>
                            ))}
                        </select>
                    </label>
                    <Toggle
                        checked={everyone}
                        onChange={(event) => setEveryone(event.target.checked)}
                        note={
                            liveNow(promo, images)
                                .map((one) => one.code)
                                .join(" and ") || "No code for everyone is live now"
                        }
                    >
                        Codes for everyone too
                    </Toggle>
                </Card>
                <Card
                    title="When the player presses Redeem"
                    text="A sample answer from your site. Nothing is redeemed here."
                >
                    <Tabs
                        label="Answer of the site"
                        items={[
                            ["ok", "It worked"],
                            ["fail", "Not accepted"],
                            ["deposit", "Deposit first"],
                        ]}
                        active={answer}
                        set={setAnswer}
                    />
                </Card>
                <Card
                    title="When the player doesn’t use our button"
                    text="They open PromoCode on your site, type a code and press Activate. Our script on the page sees the code and your site’s answer, and the code goes away here too."
                >
                    <div className="k-inline">
                        <Button
                            disabled={!signed}
                            onClick={() => {
                                stop();
                                setOpen(false);
                                setSheet({
                                    typed: true,
                                    value: inside.w.find((one) => !now_[one.id])?.code || "",
                                    state: "",
                                });
                            }}
                        >
                            Try it with a code filled in
                        </Button>
                        <Button
                            onClick={() => {
                                visit();
                                setGone({});
                            }}
                        >
                            Start all players again
                        </Button>
                    </div>
                </Card>
            </div>
            <div className="k-promo-stage">
                <Tabs
                    label="Device"
                    items={[
                        ["phone", "Phone"],
                        ["desk", "Computer"],
                    ]}
                    active={device}
                    set={setDevice}
                />
                <Screen
                    key={device}
                    html={html}
                    width={desk ? 1162 : 392}
                    label="The website as this player sees it"
                    act={act}
                />
                <p>
                    Here the pop-up opens at once. On your site it waits for the first tap or
                    scroll, like the promo for everyone.
                </p>
            </div>
        </div>
    );
}
