import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Data } from "../model";
import {
    gameShape,
    readSizes,
    sizesOf,
    withPhone,
    withSizes,
    writeSize,
    type Part,
    type Reading,
} from "../size";
import { Button } from "./ui";

type Change = (next: Data) => void;

const find = (id: string) =>
    document.querySelector<HTMLElement>('.k-canvas section[id="' + CSS.escape(id) + '"]');

/** The sizes of the section as it stands on the page, read again after every change. */
function useReading(n: Data, ctx: Data): Reading | undefined {
    const [reading, keep] = useState<Reading>();
    const media = useMemo(
        () => Object.fromEntries((ctx.media || []).map((item: Data) => [item.id, item.variants])),
        [ctx.media],
    );
    // Before the next picture is drawn, so that the numbers never lag behind.
    useLayoutEffect(() => {
        const section = find(n.id);
        if (!section) return keep(undefined);
        const read = () => {
            const next = readSizes(section, n, media, ctx.lang);
            keep((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
        };
        read();
        const observer = new ResizeObserver(read);
        observer.observe(section);
        const attributes = new MutationObserver(read);
        attributes.observe(section, { attributes: true, attributeFilter: ["data-band"] });
        return () => {
            observer.disconnect();
            attributes.disconnect();
        };
    }, [n, media, ctx.lang]);
    return reading;
}

/** Say on the page itself what a control changes. */
const light = (id: string, part = "") => {
    const section = find(id);
    if (part) section?.setAttribute("data-sizing", part);
    else section?.removeAttribute("data-sizing");
};

function Slider({
    id,
    part,
    title,
    unit = "px",
    step = 1,
    note,
    changed,
    set,
    reset,
}: {
    id: string;
    part: Part;
    title: string;
    unit?: "px" | "%";
    step?: number;
    note?: string;
    changed: boolean;
    set: (value: number) => void;
    reset: () => void;
}) {
    // A half-typed number waits here. It is never an error and never saved.
    const [typing, type] = useState<string | null>(null);
    const { key, now, low, high } = part;
    const put = (value: number) => {
        const next = Math.min(high, Math.max(low, Math.round(value)));
        if (next !== now) set(next);
    };
    const field = "size." + key;
    return (
        <div
            className="k-size"
            data-field={field}
            onPointerEnter={() => light(id, key)}
            onPointerLeave={() => light(id)}
            onFocus={() => light(id, key)}
            onBlur={() => light(id)}
        >
            <div>
                <label htmlFor={field}>{title}</label>
                {changed && (
                    <button
                        type="button"
                        className="k-link"
                        aria-label={"Reset " + title.toLowerCase()}
                        onClick={reset}
                    >
                        Reset
                    </button>
                )}
                <span>
                    <input
                        id={field}
                        inputMode="numeric"
                        autoComplete="off"
                        value={typing ?? now}
                        onFocus={(event) => event.target.select()}
                        onChange={(event) => {
                            type(event.target.value);
                            const value = parseFloat(event.target.value);
                            if (value >= low && value <= high) put(value);
                        }}
                        onBlur={() => {
                            const value = parseFloat(typing ?? "");
                            if (!Number.isNaN(value)) put(value);
                            type(null);
                        }}
                        onKeyDown={(event) => {
                            if (event.key === "Enter") event.currentTarget.blur();
                            if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                            event.preventDefault();
                            type(null);
                            put(now + (event.key === "ArrowUp" ? step : -step));
                        }}
                    />
                    {unit}
                </span>
            </div>
            <div>
                <button
                    type="button"
                    aria-label={"Smaller: " + title.toLowerCase()}
                    disabled={now <= low}
                    onClick={() => put(now - step)}
                >
                    −
                </button>
                <input
                    type="range"
                    aria-label={title}
                    aria-valuetext={now + " " + unit}
                    min={low}
                    max={high}
                    value={now}
                    // Safari leaves the focus elsewhere. One pull is one step to undo.
                    onPointerDown={(event) => event.currentTarget.focus()}
                    onChange={(event) => put(+event.target.value)}
                />
                <button
                    type="button"
                    aria-label={"Larger: " + title.toLowerCase()}
                    disabled={now >= high}
                    onClick={() => put(now + step)}
                >
                    +
                </button>
            </div>
            {note && <small>{note}</small>}
        </div>
    );
}

/** Every size of a section in one place. Each change shows on the page at once. */
export function SizeMenu({ n, ctx, set }: { n: Data; ctx: Data; set: Change }) {
    const reading = useReading(n, ctx);
    const popup = n.type_key === "popup";
    useEffect(() => {
        // Nothing moves while somebody measures.
        const root = document.getElementById("root");
        const frame = find(n.id)?.closest(".k-frame");
        root?.setAttribute("data-paused", "");
        frame?.setAttribute("data-size-menu", "");
        // A pop-up opens on the page, or there would be nothing to see.
        const dialog = popup ? find(n.id)?.querySelector<HTMLDialogElement>(":scope > dialog") : null;
        const focused = document.activeElement as HTMLElement | null;
        if (dialog && !dialog.open) {
            dialog.show();
            focused?.focus();
        }
        return () => {
            root?.removeAttribute("data-paused");
            frame?.removeAttribute("data-size-menu");
            light(n.id);
            if (dialog?.open) dialog.close();
        };
    }, [n.id, popup]);
    if (!reading) return <p>Show this section on the page to change its size.</p>;
    const { band, nav, parts } = reading;
    const size = sizesOf(n, band);
    const phone = band === "mobile";
    // On a phone the editor shows only the phone.
    const handheld = matchMedia("(max-width: 860px)").matches;
    const apart = !!n.style?.size?.phone;
    const write = (key: string, value: number) => set(writeSize(n, reading, key, value));
    const slider = (
        key: string,
        title: string,
        note?: string,
        extra: { unit?: "px" | "%"; step?: number; keys?: string[] } = {},
    ) => {
        const { keys = [key], ...rest } = extra;
        return (
            parts[key] && (
                <Slider
                    key={key}
                    id={n.id}
                    part={parts[key]}
                    title={title}
                    note={note}
                    {...rest}
                    changed={keys.some((name) => size[name] != null)}
                    set={(value) => write(key, value)}
                    reset={() => set(withSizes(n, band, Object.fromEntries(keys.map((name) => [name, null]))))}
                />
            )
        );
    };
    const percent = { unit: "%" as const, step: 5 };
    const full = !!parts.picture_height;
    return (
        <>
            <div className="k-size-quick" role="group" aria-label="Quick sizes">
                {(
                    [
                        ["Small", 75],
                        ["Normal", 100],
                        ["Large", 130],
                    ] as const
                ).map(([name, all]) => (
                    <button
                        key={name}
                        type="button"
                        aria-pressed={parts.all.now === all}
                        onClick={() => write("all", all)}
                    >
                        {name}
                    </button>
                ))}
            </div>
            {slider(
                "all",
                "Everything together",
                "Pictures, words and spaces grow or shrink as one. The width has its own control.",
                percent,
            )}
            {nav ? (
                <>
                    <fieldset>
                        <legend>Pictures</legend>
                        {slider("picture_width", "Picture width", "One size for all pictures.", { step: 2 })}
                        {full && (
                            <label>
                                <input
                                    type="checkbox"
                                    checked={size.picture_height == null}
                                    onChange={(event) =>
                                        set(
                                            event.target.checked
                                                ? withSizes(n, band, { picture_height: null })
                                                : writeSize(n, reading, "picture_height", nav.height),
                                        )
                                    }
                                />
                                <span>
                                    Keep the shape
                                    <small>
                                        The box follows the picture, so nothing is cut. Turned off, you choose
                                        the height too and the picture stretches to fill it.
                                    </small>
                                </span>
                            </label>
                        )}
                        {size.picture_height != null && slider("picture_height", "Picture height", undefined, { step: 2 })}
                        {slider("gap", "Space between pictures")}
                    </fieldset>
                    <fieldset>
                        <legend>Names</legend>
                        <label>
                            <input
                                type="checkbox"
                                checked={!size.hide_names}
                                onChange={(event) =>
                                    set(withSizes(n, band, { hide_names: !event.target.checked }))
                                }
                            />
                            Show the names
                        </label>
                        {slider(
                            "name",
                            "Name size",
                            "Names get smaller with the pictures, to stay on one line. Move this to choose your own size.",
                        )}
                    </fieldset>
                </>
            ) : (
                <fieldset>
                    <legend>The parts</legend>
                    {slider("text", "Words", "All texts of this section. Buttons grow with their words.", percent)}
                    {slider("icons", "Icons", "All small pictures of this section.", percent)}
                    {slider("picture_height", "Picture height", "One height for all pictures. They always fill their place.", {
                        step: 4,
                    })}
                    {slider("card_width", "Card width", "One width for all cards.", { step: 4 })}
                    {slider("gap", "Space between the parts")}
                </fieldset>
            )}
            <fieldset>
                <legend>{popup ? "The window" : "Whole box (the background)"}</legend>
                {slider(
                    "box_width",
                    popup ? "Window width" : "Box width",
                    popup ? "A part of the screen." : "100% fills the place on your website.",
                    { unit: "%" },
                )}
                {nav
                    ? slider(
                          "box_height",
                          "Box height",
                          "The space above and below. It stops where the pictures and names just fit.",
                          { step: 2, keys: ["box_space"] },
                      )
                    : slider("box_space", "Space above and below", "Makes the box higher or lower.", { step: 2 })}
                {slider("box_side", "Space at the sides", "Left and right inside the box.", { step: 2 })}
            </fieldset>
            <fieldset>
                <legend>Phone and computer</legend>
                <label>
                    <input
                        type="checkbox"
                        checked={!apart}
                        onChange={(event) => set(withPhone(n, !event.target.checked, band))}
                    />
                    <span>
                        Same size on both
                        <small>
                            {apart
                                ? `You are now changing ${phone ? "the phone" : "the computer"}. ${handheld ? "Open this page on a computer to change the other one." : "Choose the other screen at the top of the page."}`
                                : "Turn off to give phones their own sizes."}
                        </small>
                    </span>
                </label>
            </fieldset>
            {n.style?.size && (
                <>
                    <small className="k-size-note">
                        If this stands on your website with the plain frame code and its height changed, copy
                        the new code from Share after you publish. The script follows by itself.
                    </small>
                    <Button onClick={() => set(withSizes(n, band, Object.fromEntries(Object.keys(size).filter((key) => key !== "phone").map((key) => [key, null]))))}>
                        Back to normal size
                    </Button>
                </>
            )}
        </>
    );
}

/** Green handles on the page itself: pull the box, or one picture for all of them. */
export function SizeHandles({ n, ctx, set }: { n: Data; ctx: Data; set: Change }) {
    const reading = useReading(n, ctx);
    const ref = useRef<HTMLDivElement>(null);
    const [place, put] = useState<Data | null>(null);
    const [pulled, pull] = useState("");
    const latest = useRef({ n, reading });
    latest.current = { n, reading };
    useEffect(() => {
        const frame = ref.current?.closest<HTMLElement>(".k-frame");
        const section = find(n.id);
        if (!frame || !section) return put(null);
        const measure = () => {
            const box =
                section.querySelector<HTMLElement>(":scope > dialog[open]") ||
                (section.dataset.navSize !== undefined && section.dataset.moduleBackground !== "solid"
                    ? section.querySelector<HTMLElement>("nav")
                    : null) ||
                section;
            if (!box.getClientRects().length) return put(null);
            const outer = frame.getBoundingClientRect();
            const at = box.getBoundingClientRect();
            const picture = section.querySelector(".kd-nav-stage")?.getBoundingClientRect();
            const next: Data = {
                right: at.right - outer.left,
                middle: (at.top + at.bottom) / 2 - outer.top,
                bottom: at.bottom - outer.top,
                center: (at.left + at.right) / 2 - outer.left,
                room: section.parentElement!.clientWidth,
                // Out of sight when the row was moved to other pictures.
                picture:
                    picture && picture.right > at.left + 10 && picture.right < at.right
                        ? { x: picture.right - outer.left, y: picture.bottom - outer.top }
                        : null,
            };
            put((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(frame);
        observer.observe(section);
        section.addEventListener("scroll", measure, { capture: true, passive: true });
        return () => {
            observer.disconnect();
            section.removeEventListener("scroll", measure, { capture: true });
        };
    });
    const grip = (key: string, left: number, top: number, more: (dx: number, dy: number) => number) => (
        <button
            key={key}
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            className={"k-pull " + key}
            data-pulling={pulled === key || undefined}
            style={{ left, top }}
            onPointerDown={(event) => {
                event.preventDefault();
                const grip = event.currentTarget;
                const from = latest.current.reading?.parts[key]?.now;
                if (from === undefined) return;
                const { clientX, clientY, pointerId } = event;
                grip.setPointerCapture(pointerId);
                pull(key);
                light(n.id, key);
                const move = (to: PointerEvent) => {
                    const { n, reading } = latest.current;
                    if (!reading) return;
                    const value = from + more(to.clientX - clientX, to.clientY - clientY);
                    const next = writeSize(n, reading, key, value);
                    if (JSON.stringify(next.style) !== JSON.stringify(n.style)) set(next);
                };
                const end = () => {
                    grip.removeEventListener("pointermove", move);
                    grip.removeEventListener("pointerup", end);
                    grip.removeEventListener("pointercancel", end);
                    pull("");
                    light(n.id);
                };
                grip.addEventListener("pointermove", move);
                grip.addEventListener("pointerup", end);
                grip.addEventListener("pointercancel", end);
            }}
        />
    );
    const parts = reading?.parts;
    const nav = reading?.nav;
    const now = pulled && parts?.[pulled];
    return (
        <div ref={ref} className="k-pulls">
            {place && parts && (
                <>
                    {grip("box_width", place.right, place.middle, (dx) => ((dx * 2) / place.room) * 100)}
                    {nav
                        ? grip("box_height", place.center, place.bottom, (_, dy) => dy)
                        : grip("box_space", place.center, place.bottom, (_, dy) => dy / 2)}
                    {nav &&
                        place.picture &&
                        grip(
                            "picture_width",
                            place.picture.x,
                            place.picture.y,
                            (dx, dy) => (dx + dy / (nav.shape || gameShape)) / 2,
                        )}
                    {now && (
                        <output style={{ left: place.center, top: place.bottom }}>
                            {pulled === "picture_width"
                                ? `Picture ${nav!.width} × ${nav!.height} px`
                                : (pulled === "box_width" ? "Width " : "Height ") +
                                  now.now +
                                  (pulled === "box_width" ? "%" : " px")}
                        </output>
                    )}
                </>
            )}
        </div>
    );
}
