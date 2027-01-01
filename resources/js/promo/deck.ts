/**
 * Two or more bonuses beside each other. The player moves them, by a swipe,
 * the arrows or a drag with the mouse. They never move by themselves.
 */
const arrow = (path: string) =>
    `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;

/**
 * `where`: "p" for the pop-up and "w" for the widget. One slide needs no arrows.
 * `mixed`: there is an announcement among the bonuses.
 */
export function deck(where: "p" | "w", slides: string[], at = 0, mixed = false): string {
    const n = slides.length;
    if (n < 2) return slides[0] || "";
    const i = Math.min(at, n - 1);
    const place =
        where === "p"
            ? `${mixed ? `<em class="at">${i + 1}/${n}</em>` : `<em>${n} ቦነሶች አሉዎት</em>`}<i class="dots">${slides.map((_, j) => `<u class="${j === i ? "cur" : ""}"></u>`).join("")}</i>`
            : `<b>${i + 1}/${n}</b>`;
    return `<div class="dkc"><div class="deck deck-${where}"><div class="rail" tabindex="0" role="group" aria-label="${n} ${mixed ? "parts" : "bonuses"}, slide to see each one">${slides.map((slide) => `<div class="sl">${slide}</div>`).join("")}</div><div class="dnav"><button type="button" data-go="-1" aria-label="Previous bonus" ${i ? "" : "disabled"}>${arrow("M15 5l-7 7 7 7")}</button><span lang="am">${place}</span><button type="button" data-go="1" aria-label="Next bonus" ${i < n - 1 ? "" : "disabled"}>${arrow("M9 5l7 7-7 7")}</button></div></div></div>`;
}

const step = (rail: HTMLElement) => {
    const [first, second] = rail.children as unknown as HTMLElement[];
    return second ? second.offsetLeft - first.offsetLeft : rail.clientWidth;
};
const current = (rail: HTMLElement) => Math.round(rail.scrollLeft / (step(rail) || 1));

/** Go to one slide. Without `jump` the player sees it move. */
export function goTo(rail: HTMLElement, i: number, jump = false) {
    const to = Math.max(0, Math.min(rail.children.length - 1, i));
    const calm = jump || matchMedia("(prefers-reduced-motion:reduce)").matches;
    rail.scrollTo({ left: to * step(rail), behavior: calm ? "instant" : "smooth" });
}

/** The slide that holds another bonus to redeem, after the one that is done. */
export function goToNext(rail: HTMLElement) {
    const i = current(rail);
    const j = [...rail.children].findIndex(
        (one, k) => k !== i && one.querySelector("[data-redeem]"),
    );
    goTo(rail, j < 0 ? i + 1 : j);
}

/**
 * Make the slides in `root` work, whatever is drawn there later. `moved` hears
 * which slide the player looks at.
 */
export function slides(root: HTMLElement | ShadowRoot, moved: (i: number) => void) {
    const host = root as unknown as HTMLElement;
    host.addEventListener(
        "scroll",
        (event) => {
            const rail = event.target as HTMLElement;
            if (!rail.classList?.contains("rail")) return;
            const i = current(rail);
            const n = rail.children.length;
            const nav = rail.nextElementSibling!;
            const [back, next] = nav.querySelectorAll("button");
            back.disabled = !i;
            next.disabled = i >= n - 1;
            nav.querySelectorAll("u").forEach((dot, j) => dot.classList.toggle("cur", j === i));
            const count = nav.querySelector("b, .at");
            if (count) count.textContent = `${i + 1}/${n}`;
            moved(i);
        },
        true,
    );
    host.addEventListener("click", (event) => {
        const button = (event.target as HTMLElement).closest<HTMLElement>("[data-go],[data-next]");
        const rail = button?.closest(".deck")?.querySelector<HTMLElement>(".rail");
        if (!button || !rail) return;
        if (button.dataset.go) goTo(rail, current(rail) + Number(button.dataset.go));
        else goToNext(rail);
    });
    // A finger scrolls by itself. A mouse drags.
    let drag: { rail: HTMLElement; x: number; from: number; zoom: number } | null = null;
    host.addEventListener("pointerdown", (event) => {
        const target = event.target as HTMLElement;
        const rail = target.closest<HTMLElement>(".rail");
        if (!rail || event.pointerType !== "mouse" || event.button) return;
        if (target.closest("button,a,.gco,.code,.wcode")) return;
        drag = {
            rail,
            x: event.clientX,
            from: rail.scrollLeft,
            zoom: rail.getBoundingClientRect().width / rail.offsetWidth || 1,
        };
        rail.style.scrollSnapType = "none";
        rail.style.cursor = "grabbing";
        event.preventDefault();
    });
    addEventListener("pointermove", (event) => {
        if (drag) drag.rail.scrollLeft = drag.from - (event.clientX - drag.x) / drag.zoom;
    });
    const drop = (event: PointerEvent) => {
        if (!drag) return;
        const { rail, x, from, zoom } = drag;
        const way = (event.clientX - x) / zoom;
        drag = null;
        rail.style.cursor = "";
        goTo(rail, Math.round(from / step(rail)) + (way < -50 ? 1 : way > 50 ? -1 : 0));
        setTimeout(() => (rail.style.scrollSnapType = ""), 450);
    };
    addEventListener("pointerup", drop);
    addEventListener("pointercancel", drop);
}

/** The arrow keys of a keyboard. */
export function arrowKey(root: ParentNode, event: KeyboardEvent) {
    const way = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    const rail = way && root.querySelector<HTMLElement>(".rail");
    if (!rail) return;
    event.preventDefault();
    goTo(rail, current(rail) + way!);
}
