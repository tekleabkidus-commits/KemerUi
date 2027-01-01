/**
 * The feature of the day. When no code is live or planned and there is no
 * holiday, the widget explains one feature of the website in three small
 * pictures: one after the other on a phone, beside each other on a computer.
 */
import { fullAddress, isShort, type Place } from "../site-links";
import { esc } from "./art";
import { pictures, shared, tones, type Picture } from "./feature-art";
import { say } from "./fixed";

export type { Picture };
/** A feature as the widget draws it. */
export interface Feature {
    kind: "feature";
    picture: Picture;
    title: string;
    text: string;
    steps: string[];
    button: string;
    /** Where the button leads. Without it there is no button. */
    url: string;
}

/** What each drawing shows, for the person who chooses one. */
export const pictureNames: Record<Picture, string> = {
    partial: "Money cut in two",
    goals: "Scoreboard and goal",
    edit: "Ticket and pencil",
    cash: "Money comes back",
    auto: "Phone and target",
    boost: "Lightning and higher odds",
    builder: "Picks join in one ticket",
    generator: "Ticket machine",
};

const bulb =
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1a5 5 0 0 0-3 9c.6.5.9 1.1.9 1.8h4.2c0-.7.3-1.3.9-1.8A5 5 0 0 0 8 1ZM6 13h4v1a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1Z" fill="currentColor"/></svg>';

/** `place`: where short links open. Only the frames on a website know it, and the Studio draws them as they are. */
export function feature(
    { picture, title, text, steps, button, url }: Feature,
    place?: Place,
): string {
    const link = place ? fullAddress(url, place.website) : url;
    const target = place && isShort(url) ? place.target : "_blank";
    // A drawing that this browser doesn't know yet, a moment after a new version.
    const known = picture in pictures ? picture : "edit";
    const [base, light, dark] = tones[known];
    const show = steps.map(
        (step, i) =>
            `<li><div class="pic"><svg viewBox="0 0 200 140" aria-hidden="true">${pictures[known][i]}</svg></div><p class="cap">${esc(step)}</p></li>`,
    );
    const bars = steps.map(
        (step, i) =>
            `<button type="button" data-to="${i + 1}" aria-label="${i + 1}. ${esc(step)}"><b></b></button>`,
    );
    return `${shared}<div class="fd" lang="am"><section data-s="1"${text.length > 66 ? ' class="long"' : ""} style="--b:${base};--l:${light};--d:${dark};--a:#ffdb4d"><p class="tag">${bulb}${say("know")}<i>21+</i></p><div><h3>${esc(title)}</h3><p class="say">${esc(text)}</p></div><div class="show"><ol>${show.join("")}</ol><div class="bars">${bars.join("")}</div></div>${link && button ? `<a class="go" href="${esc(link)}" target="${target}" rel="noopener">${esc(button)}</a>` : ""}</section></div>`;
}

/** How long one picture is the one that is spoken of. The bars in the styles take the same time. */
const TURN = 3400;
/**
 * Goes from one picture to the next until the widget is drawn again. It waits
 * while nobody sees it, and a visitor who asked for less motion goes on by hand.
 */
export function play(root: ParentNode, rests: () => boolean = () => false): () => void {
    const section = root.querySelector<HTMLElement>("section[data-s]");
    if (!section) return () => {};
    const calm = matchMedia("(prefers-reduced-motion:reduce)");
    let timer = 0;
    const go = (to: number) => {
        section.dataset.s = String(to);
        clearTimeout(timer);
        timer = window.setTimeout(next, TURN);
    };
    const next = () => {
        const now = Number(section.dataset.s);
        go(calm.matches || rests() ? now : (now % 3) + 1);
    };
    section.addEventListener("click", (event) => {
        const bar = (event.target as Element).closest<HTMLElement>("[data-to]");
        if (bar) go(Number(bar.dataset.to));
    });
    go(1);
    return () => clearTimeout(timer);
}
