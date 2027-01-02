import { PHONE, WIDE } from "./height";

/** A place that is lower than the widget needs shows it smaller, never cut off. */
export function fit(root: HTMLElement) {
    root.style.zoom = "1";
    const need = innerWidth >= 700 ? WIDE : PHONE;
    if (innerHeight > 100 && innerHeight < need) root.style.zoom = String(innerHeight / need);
}
