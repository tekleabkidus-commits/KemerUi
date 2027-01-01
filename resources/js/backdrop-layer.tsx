import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { backdrop } from "./backdrop";

/** The part of a section that paints its background. The movement belongs on top of it. */
const painted = [
    ".kb-banner > :is(.pa-strip, .co-strip, .so-strip)",
    ".kb-banner .st-dock",
    ":scope.popup > dialog",
    ":scope > nav",
    ":scope > .banner",
].join(", ");

/** The moving background of the section that it stands in, behind the words and pictures. */
export function BackdropLayer({ name }: { name: string }) {
    const mark = useRef<HTMLSpanElement>(null);
    const [place, put] = useState<HTMLElement | null>(null);
    const [seen, see] = useState(false);
    const [height, measure] = useState(0);
    // The panel changes with the layout and the design, so look after every drawing.
    useLayoutEffect(() => {
        const section = mark.current?.parentElement;
        if (section) put(section.querySelector<HTMLElement>(painted) || section);
    });
    useLayoutEffect(() => {
        if (!place) return;
        place.setAttribute("data-backdrop", "");
        // Several changes can come at once, the oldest first.
        const view = new IntersectionObserver((all) => see(all.at(-1)!.isIntersecting));
        const size = new ResizeObserver(() => measure(place.offsetHeight));
        view.observe(place);
        size.observe(place);
        return () => {
            view.disconnect();
            size.disconnect();
            place.removeAttribute("data-backdrop");
        };
    }, [place]);
    return (
        <>
            <span ref={mark} hidden />
            {place &&
                createPortal(
                    <div
                        className={"fx-place" + (seen ? "" : " fx-rest")}
                        style={{ "--fx-height": (height || 320) + "px" } as CSSProperties}
                        aria-hidden="true"
                        dangerouslySetInnerHTML={{ __html: backdrop(name, height > 420) }}
                    />,
                    place,
                )}
        </>
    );
}
