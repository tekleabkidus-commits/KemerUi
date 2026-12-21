import { useEffect, useRef, useState } from "react";
import type { Data } from "./model";

export function VideoPlayer({
    src,
    poster,
    title,
    lang,
    captions,
    loop,
    dimensions,
}: Data) {
    const player = useRef<HTMLVideoElement>(null);
    const [error, fail] = useState(false);
    const [enabled, show] = useState(false);
    const [trackError, missing] = useState(false);
    const am = lang === "am";
    const current = () =>
        Array.from(player.current?.textTracks || []).find(
            (track) => track.language === lang,
        );
    useEffect(() => {
        const tracks = player.current?.textTracks;
        const changed = () => show(current()?.mode === "showing");
        changed();
        tracks?.addEventListener("change", changed);
        return () => tracks?.removeEventListener("change", changed);
    }, [lang, error]);
    if (error)
        return (
            <div>
                <p role="status">{am ? "ቪዲዮ አይገኝም" : "Video unavailable"}</p>
                <button
                    type="button"
                    onClick={() => {
                        missing(false);
                        fail(false);
                    }}
                >
                    {am ? "እንደገና ይሞክሩ" : "Retry video"}
                </button>
            </div>
        );
    return (
        <div>
            <video
                ref={player}
                aria-label={title}
                controls
                playsInline
                loop={loop}
                preload="metadata"
                poster={poster}
                src={src}
                width={dimensions?.width}
                height={dimensions?.height}
                onError={(e) => {
                    if (e.target === player.current) fail(true);
                }}
            >
                {Object.entries(captions || {}).map(([code, id]) => (
                    <track
                        key={code + "-" + id}
                        srcLang={code}
                        default={code === lang}
                        kind="captions"
                        label={code === "am" ? "አማርኛ" : "English"}
                        src={"/media/" + id + "/0"}
                        onError={() => {
                            if (code === lang) missing(true);
                        }}
                    />
                ))}
            </video>
            {captions?.[lang] &&
                (trackError ? (
                    <p role="status">
                        {am ? "የቪዲዮ ጽሑፍ አይገኝም" : "Captions unavailable"}
                    </p>
                ) : (
                    <button
                        type="button"
                        aria-pressed={enabled}
                        onClick={() => {
                            const track = current();
                            if (!track) {
                                missing(true);
                                return;
                            }
                            const next = track.mode !== "showing";
                            for (const item of Array.from(
                                player.current!.textTracks,
                            ))
                                item.mode =
                                    next && item === track
                                        ? "showing"
                                        : "disabled";
                            show(next);
                        }}
                    >
                        {am ? "የቪዲዮ ጽሑፍ" : "Captions"}
                    </button>
                ))}
        </div>
    );
}
