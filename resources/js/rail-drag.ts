import { useRef, type HTMLAttributes } from "react";

/** A section can be shown larger or smaller. Places on the screen are in
 *  pixels of the screen, but a row scrolls in its own. Older browsers give
 *  both in the same pixels. */
export const zoomOf = (el: Element): number =>
    (el as Element & { currentCSSZoom?: number }).currentCSSZoom || 1;

// Touch uses the browser's native scrolling or the carousel's swipe handler.
// Capture only once a mouse drag starts, so links still get normal clicks.
export function useRailDrag(
    enabled: boolean,
    advance?: (step: number) => void,
): HTMLAttributes<HTMLDivElement> {
    const start = useRef<{
        id: number;
        x: number;
        y: number;
        left: number;
    } | null>(null);
    const dragged = useRef(false);
    if (!enabled) return {};
    return {
        onPointerDown(e) {
            dragged.current = false;
            start.current = null;
            if (!e.isPrimary || e.button !== 0 || e.pointerType !== "mouse")
                return;
            const el = e.currentTarget;
            if (!advance && el.scrollWidth <= el.clientWidth) return;
            start.current = {
                id: e.pointerId,
                x: e.clientX,
                y: e.clientY,
                left: el.scrollLeft,
            };
        },
        onDragStart(e) {
            if (start.current) e.preventDefault();
        },
        onPointerMove(e) {
            const from = start.current;
            if (!from || from.id !== e.pointerId || !(e.buttons & 1)) return;
            const el = e.currentTarget;
            const dx = from.x - e.clientX;
            if (!dragged.current) {
                if (
                    Math.abs(dx) < 6 ||
                    Math.abs(dx) < Math.abs(from.y - e.clientY)
                )
                    return;
                el.setPointerCapture(e.pointerId);
                el.dataset.dragging = "true";
                dragged.current = true;
            }
            if (!advance) el.scrollLeft = from.left + dx / zoomOf(el);
        },
        onPointerUp(e) {
            const from = start.current;
            if (!from || from.id !== e.pointerId) return;
            start.current = null;
            delete e.currentTarget.dataset.dragging;
            const dx = from.x - e.clientX;
            if (dragged.current && Math.abs(dx) > 40) advance?.(Math.sign(dx));
        },
        onLostPointerCapture(e) {
            start.current = null;
            delete e.currentTarget.dataset.dragging;
        },
        onClickCapture(e) {
            if (dragged.current && e.detail) {
                e.preventDefault();
                e.stopPropagation();
                dragged.current = false;
            }
        },
    };
}
