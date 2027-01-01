import { Children, Fragment, type ReactNode } from "react";
import { AnimatedDigit, DesignFrame } from "./design-renderer";
import type { BannerOption } from "./banner-options";
import type { Data } from "./model";
import type { TextStyles } from "./typography";

// The reference supplied these line drawings. Keep them decorative and let
// the module's own labels and configured actions carry the interaction.
function Mark({ children }: { children: ReactNode }) {
    return (
        <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            {children}
        </svg>
    );
}

type Props = {
    option: BannerOption;
    content: Data;
    fonts: TextStyles;
    l: (value: any) => string;
    heading: ReactNode;
    icon: (item: Data) => ReactNode;
};
type Interactive = Props & {
    link: (
        action: string,
        title: ReactNode,
        treatment: string,
        role: null,
    ) => ReactNode;
};

function Copy({
    prefix,
    heading,
    content,
    l,
    fonts,
    children,
}: Props & { prefix: string; children?: ReactNode }) {
    const kicker = l(content.banner_kicker);
    if (!kicker && !heading && !Children.toArray(children).length) return null;
    const social = prefix === "so";
    return (
        <div className={prefix + "-copy"}>
            {kicker && (
                <span
                    className={social ? "so-eyebrow" : prefix + "-kicker"}
                    {...fonts.badge}
                >
                    {kicker}
                </span>
            )}
            {heading}
            {children}
        </div>
    );
}

/** The banner's own picture, or the drawing that belongs to the design. */
function Emblem({ content, icon, children }: Pick<Props, "content" | "icon"> & { children: ReactNode }) {
    return content.banner_icon ? (
        <span className="kb-custom-icon">{icon({ icon: content.banner_icon })}</span>
    ) : (
        children
    );
}

function action(
    props: Interactive,
    item: Data,
    treatment: string,
    glyph?: ReactNode,
) {
    const { icon, fonts, l, link } = props;
    return link(
        item.action,
        <>
            {item.icon ? (
                <span
                    className="kb-custom-icon"
                    data-item={item.id}
                    aria-hidden="true"
                >
                    {icon(item)}
                </span>
            ) : (
                glyph
            )}
            <span data-item={item.id} {...fonts.label}>
                {l(item.label)}
            </span>
        </>,
        "faux-cta " + treatment,
        null,
    );
}

export function PaymentBanner(
    props: Interactive & { guide: (item: Data) => ReactNode },
) {
    const { content: c, option, l, fonts, guide } = props;
    const effects = [option.theme, c.animation_style];
    return (
        <DesignFrame family="payment_actions" content={c} className="kb-banner">
            <div className={"pa-strip pa-" + option.theme}>
                {effects.includes("comet") && (
                    <svg
                        className="pa-trace"
                        viewBox="0 0 1000 140"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                    >
                        <rect
                            x="2"
                            y="2"
                            width="996"
                            height="136"
                            rx="18"
                            vectorEffect="non-scaling-stroke"
                        />
                    </svg>
                )}
                <div className="pa-visual" aria-hidden="true">
                    {(effects.includes("fan") || effects.includes("depth")) && (
                        <>
                            <span className="pa-blade pa-blade-one" />
                            <span className="pa-blade pa-blade-two" />
                        </>
                    )}
                    <span className="pa-wallet">
                        <Emblem {...props}>
                            <Mark>
                                <path d="M5 6.5h13a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a3 3 0 0 1-3-3v-12a2 2 0 0 1 2-2h12v3" />
                                <path d="M20 11h-5a3 3 0 0 0 0 6h5" />
                                <circle cx="15" cy="14" r=".6" />
                            </Mark>
                        </Emblem>
                    </span>
                </div>
                <Copy {...props} prefix="pa">
                    {l(c.supporting_text) && (
                        <p {...fonts.note}>{l(c.supporting_text)}</p>
                    )}
                </Copy>
                <div className="pa-actions">
                    {c.actions_list?.map((x: Data, i: number) => {
                        const primary = x.emphasis
                            ? x.emphasis === "primary"
                            : i === 0;
                        return (
                            <Fragment key={x.id}>
                                {action(
                                    props,
                                    x,
                                    primary ? "pa-deposit" : "pa-withdraw",
                                    <Mark>
                                        {primary ? (
                                            <path d="M12 5v14M5 12h14" />
                                        ) : (
                                            <>
                                                <rect
                                                    x="3"
                                                    y="5"
                                                    width="18"
                                                    height="14"
                                                    rx="3"
                                                />
                                                <path d="M3 10h18M7 15h4" />
                                            </>
                                        )}
                                    </Mark>,
                                )}
                                {guide(x)}
                            </Fragment>
                        );
                    })}
                </div>
            </div>
        </DesignFrame>
    );
}

type CountdownProps = Props & {
    parts: number[];
    units: string[];
    deadline: string;
    summary: string;
    ended: boolean;
    button: ReactNode;
};

export function CountdownBanner(props: CountdownProps) {
    const {
        option,
        content: c,
        l,
        fonts,
        parts,
        units,
        deadline,
        summary,
        ended,
        button,
    } = props;
    const names = ["days", "hours", "minutes", "seconds"].slice(-parts.length);
    return (
        <DesignFrame family="countdown" content={c} className="kb-banner">
            <div className={"co-strip co-" + option.theme}>
                <div className="co-emblem" aria-hidden="true">
                    <Emblem {...props}>
                        <Mark>
                            {option.theme === "prism" ? (
                                <path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z" />
                            ) : (
                                <>
                                    <circle cx="12" cy="12" r="9" />
                                    <path d="M12 6v6l4 2" />
                                </>
                            )}
                        </Mark>
                    </Emblem>
                </div>
                <Copy {...props} prefix="co">
                    {l(c.banner_description) && (
                        <p {...fonts.body}>{l(c.banner_description)}</p>
                    )}
                    {!ended && button}
                </Copy>
                {ended ? (
                    <p className="co-demo-end" role="status" {...fonts.message}>
                        {l(c.ended_text)}
                    </p>
                ) : (
                    <time
                        className="co-clock"
                        role="timer"
                        dateTime={c.ends_at}
                        title={deadline}
                        aria-live="off"
                        aria-label={summary}
                    >
                        {parts.map((part, i) => (
                            <Fragment key={names[i]}>
                                {i > 0 && (
                                    <span
                                        className="co-colon"
                                        aria-hidden="true"
                                    >
                                        :
                                    </span>
                                )}
                                <AnimatedDigit
                                    fonts={fonts}
                                    value={part}
                                    unit={units[i]}
                                    bannerUnit={names[i]}
                                />
                            </Fragment>
                        ))}
                    </time>
                )}
                <span className="co-timeline" aria-hidden="true" />
            </div>
        </DesignFrame>
    );
}

export function SocialBanner(props: Interactive) {
    const { option, content: c, l, fonts } = props;
    const effects = [option.theme, c.animation_style];
    const channels: Data[] = c.channels || [];
    const benefit = (x: Data) =>
        l(x.benefit) && (
            <p className="so-body" data-item={x.id} {...fonts.body}>
                {l(x.benefit)}
            </p>
        );
    return (
        <DesignFrame family="social_strip" content={c} className="kb-banner">
            <div className={"so-strip so-" + option.theme}>
                {effects.includes("aurora") && (
                    <span className="so-aurora-light" aria-hidden="true" />
                )}
                <div className="so-emblem" aria-hidden="true">
                    {effects.includes("drift") && (
                        <span className="so-flight-line" />
                    )}
                    {effects.includes("ripple") && (
                        <>
                            <span className="so-signal so-signal-one" />
                            <span className="so-signal so-signal-two" />
                        </>
                    )}
                    {effects.includes("orbit") && (
                        <>
                            <span className="so-orbit-path" />
                            <span className="so-orbit-satellites">
                                <i />
                                <i />
                                <i />
                            </span>
                        </>
                    )}
                    {effects.includes("messages") && (
                        <>
                            <span className="so-message so-message-back">
                                <i />
                                <i />
                            </span>
                            <span className="so-message so-message-front">
                                <i />
                                <i />
                            </span>
                        </>
                    )}
                    <span className="so-plane-disc">
                        <Emblem {...props}>
                            <svg className="so-plane" viewBox="0 0 32 32">
                                <path
                                    d="m5 15 22-9-5 22-7-8-6 4 1-7Z"
                                    fill="currentColor"
                                    opacity=".2"
                                />
                                <path
                                    d="m5 15 22-9-5 22-7-8-6 4 1-7Zm5 2L27 6M15 20 27 6"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.7"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                />
                            </svg>
                        </Emblem>
                    </span>
                </div>
                <Copy {...props} prefix="so">
                    {channels.length === 1 && benefit(channels[0])}
                </Copy>
                {channels.length === 1 ? (
                    action(props, channels[0], "so-cta")
                ) : (
                    <div className="so-actions">
                        {channels.map((x) => (
                            <div className="so-channel" key={x.id}>
                                {action(props, x, "so-cta")}
                                {benefit(x)}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </DesignFrame>
    );
}

export function FloatingBanner(props: Interactive) {
    const { content: c, option, fonts, l } = props;
    const effects = [option.theme, c.animation_style];
    const dock = (
        <div className="st-dock">
            {(l(c.banner_kicker) || effects.includes("bloom")) && (
                <span className="st-access">
                    <span
                        className="st-kmark"
                        aria-hidden="true"
                        {...fonts.badge}
                    >
                        <Emblem {...props}>K</Emblem>
                    </span>
                    <span {...fonts.heading}>{l(c.banner_kicker)}</span>
                </span>
            )}
            {c.items?.map((x: Data, i: number) => (
                <Fragment key={x.id}>
                    {action(
                        props,
                        x,
                        i ? "st-support" : "st-deposit",
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            {i ? (
                                <path d="M5 12v-1a7 7 0 0 1 14 0v1M7 11H5a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2h2zm10 0h2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-2zm2 7c0 3-3 3-6 3" />
                            ) : (
                                <>
                                    <rect
                                        x="3"
                                        y="5"
                                        width="18"
                                        height="15"
                                        rx="4"
                                    />
                                    <path d="M3 9h18M12 12v5m-2.5-2.5h5" />
                                </>
                            )}
                        </svg>,
                    )}
                </Fragment>
            ))}
        </div>
    );
    return (
        <DesignFrame family="sticky_actions" content={c} className="kb-banner">
            <div className={"st-scene st-" + option.theme}>
                <div className="st-holder">
                    {effects.includes("bloom") && l(c.banner_helper) && (
                        <span className="st-helper-tag" {...fonts.note}>
                            <span aria-hidden="true" />
                            <span>{l(c.banner_helper)}</span>
                        </span>
                    )}
                    {effects.includes("comet") ? (
                        <div className="st-border-wrap">{dock}</div>
                    ) : (
                        dock
                    )}
                </div>
            </div>
        </DesignFrame>
    );
}
