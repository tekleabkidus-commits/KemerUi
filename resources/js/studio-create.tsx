import { useState } from "react";
import {
    ArrowLeft,
    ArrowRight,
    Check,
    File,
    Gift,
    LayoutTemplate,
    MessageCircle,
    Trophy,
} from "lucide-react";
import { blank, modules, node, type Data } from "./model";
import { Choices } from "./choices";

const starterLayouts = [
    {
        id: "home",
        name: "Homepage",
        note: "Navigation, hero and promotion cards",
        icon: LayoutTemplate,
        modules: [
            "icon_navigation",
            "hero",
            "promotion_collection",
            "payment_actions",
            "faq",
        ],
    },
    {
        id: "promotion",
        name: "Promotions",
        note: "Campaign hero, all promotion samples and a countdown",
        icon: Gift,
        modules: ["hero", "promotion_collection", "countdown", "faq"],
    },
    {
        id: "support",
        name: "Help & contact",
        note: "Support options, steps and frequently asked questions",
        icon: MessageCircle,
        modules: ["hero", "support_panel", "step_guide", "faq"],
    },
    {
        id: "event",
        name: "Event & winners",
        note: "Event showcase, ranking and prize information",
        icon: Trophy,
        modules: ["hero", "tournament_showcase", "leaderboard", "legal"],
    },
    {
        id: "blank",
        name: "Blank canvas",
        note: "Start with an empty page and add your own modules",
        icon: File,
        modules: [],
    },
];

export function StudioCreate({ kind, base, settings, create }: Data) {
    const [step, setStep] = useState(1),
        [name, setName] = useState(""),
        [starter, setStarter] = useState(kind === "footers" ? "blank" : "home"),
        [family, setFamily] = useState(modules[0].type_key),
        [recordType, setRecordType] = useState("leaderboard"),
        [footer, setFooter] = useState("brand_default"),
        [footerId, setFooterId] = useState(""),
        [busy, setBusy] = useState(false),
        [error, setError] = useState("");
    const supported: string[] = settings?.locales || ["en", "am"];
    const [languages, setLanguages] = useState<string[]>([
            settings?.default_locale || supported[0],
        ]),
        [primary, setPrimary] = useState(
            settings?.default_locale || supported[0],
        );
    const pageLike = ["pages", "templates", "footers"].includes(kind);
    const title = kind === "form-definitions" ? "form" : kind.slice(0, -1);
    function next() {
        if (!name.trim()) {
            setError("Give this " + title + " a name.");
            return;
        }
        setError("");
        setStep(step + 1);
    }
    async function submit(event: React.FormEvent) {
        event.preventDefault();
        if (!name.trim()) {
            setError("Give this " + title + " a name.");
            return;
        }
        if (pageLike && step < 3) {
            next();
            return;
        }
        if (kind === "pages" && footer === "selected" && !footerId) {
            setError(
                "Choose a footer, or use the brand standard or no footer.",
            );
            return;
        }
        setError("");
        setBusy(true);
        try {
            const doc = blank(
                kind,
                name.trim(),
                kind === "modules"
                    ? family
                    : kind === "datasets"
                      ? recordType
                      : "",
                primary,
            );
            if (pageLike) {
                doc.locales = languages;
                doc.default_locale = primary;
                doc.settings.title = { [primary]: name.trim() };
                doc.settings.locale_fallback = {
                    enabled: false,
                    fallback_locale: primary,
                };
                doc.nodes = (
                    kind === "footers"
                        ? ["legal", "social_strip"]
                        : starterLayouts.find((l) => l.id === starter)
                              ?.modules || []
                ).map((type) => node(type));
                doc.footer =
                    kind === "pages"
                        ? {
                              mode: footer,
                              ...(footer === "selected"
                                  ? { footer_id: footerId }
                                  : {}),
                          }
                        : { mode: "none" };
            }
            await create(kind, name.trim(), doc);
        } catch (e) {
            setError(String(e));
        } finally {
            setBusy(false);
        }
    }
    return (
        <form className="studio-create-flow" onSubmit={submit} aria-busy={busy}>
            <p className="studio-eyebrow">CREATE / {title.toUpperCase()}</p>
            <h2>Make room for your next idea.</h2>
            {pageLike && (
                <ol className="studio-create-steps" aria-label="Creation steps">
                    {["Details", "Starting layout", "Review"].map((v, i) => (
                        <li
                            key={v}
                            className={
                                step === i + 1
                                    ? "active"
                                    : step > i + 1
                                      ? "complete"
                                      : ""
                            }
                        >
                            <span>{step > i + 1 ? <Check /> : i + 1}</span>
                            {v}
                        </li>
                    ))}
                </ol>
            )}
            {error && <p role="alert">{error}</p>}
            {(!pageLike || step === 1) && (
                <>
                    <label>
                        Name
                        <input
                            required
                            value={name}
                            maxLength={180}
                            onChange={(event) => setName(event.target.value)}
                            placeholder={
                                kind === "pages"
                                    ? "Summer promotions"
                                    : "Give your " + title + " a name"
                            }
                            autoFocus
                        />
                    </label>
                    {pageLike && (
                        <>
                            <fieldset>
                                <legend>Languages</legend>
                                <p className="studio-help-copy">
                                    Choose the content languages for this draft.
                                </p>
                                <div className="studio-language-pills">
                                    {supported.map((code) => (
                                        <label key={code}>
                                            <input
                                                type="checkbox"
                                                checked={languages.includes(
                                                    code,
                                                )}
                                                disabled={
                                                    languages.length === 1 &&
                                                    languages.includes(code)
                                                }
                                                onChange={(event) => {
                                                    const next = event.target
                                                        .checked
                                                        ? [...languages, code]
                                                        : languages.filter(
                                                              (l) => l !== code,
                                                          );
                                                    setLanguages(next);
                                                    if (!next.includes(primary))
                                                        setPrimary(next[0]);
                                                }}
                                            />
                                            {code === "am" ? "አማርኛ" : "English"}
                                        </label>
                                    ))}
                                </div>
                            </fieldset>
                            <label>
                                Default language
                                <select
                                    value={primary}
                                    onChange={(event) =>
                                        setPrimary(event.target.value)
                                    }
                                >
                                    {languages.map((code) => (
                                        <option key={code} value={code}>
                                            {code === "am" ? "አማርኛ" : "English"}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        </>
                    )}
                    {kind === "modules" && (
                        <label>
                            Module family
                            <select
                                value={family}
                                onChange={(event) =>
                                    setFamily(event.target.value)
                                }
                            >
                                {modules.map((m) => (
                                    <option key={m.type_key} value={m.type_key}>
                                        {m.name}
                                    </option>
                                ))}
                            </select>
                        </label>
                    )}
                    {kind === "datasets" && (
                        <label>
                            Record type
                            <select
                                value={recordType}
                                onChange={(event) =>
                                    setRecordType(event.target.value)
                                }
                            >
                                <option value="leaderboard">Leaderboard</option>
                                <option value="results">Results</option>
                                <option value="agents">Agents</option>
                            </select>
                        </label>
                    )}
                    {kind === "form-definitions" && (
                        <p className="studio-help-copy">
                            Add fields, translated labels, a privacy destination
                            and a confirmation message in the editor.
                        </p>
                    )}
                </>
            )}
            {pageLike &&
                step === 2 &&
                (kind === "footers" ? (
                    <div className="studio-footer-starter">
                        <LayoutTemplate />
                        <h3>A reusable footer, ready to edit.</h3>
                        <p>
                            Start with legal information and a social/contact
                            strip. Every page can use the brand standard, a
                            specific footer or no footer.
                        </p>
                    </div>
                ) : (
                    <div className="studio-starter-grid">
                        {starterLayouts.map((layout) => (
                            <button
                                type="button"
                                key={layout.id}
                                className={
                                    starter === layout.id ? "active" : ""
                                }
                                aria-pressed={starter === layout.id}
                                onClick={() => setStarter(layout.id)}
                            >
                                <layout.icon />
                                <strong>{layout.name}</strong>
                                <small>{layout.note}</small>
                                {starter === layout.id && <Check />}
                            </button>
                        ))}
                    </div>
                ))}
            {pageLike && step === 3 && (
                <>
                    <div className="studio-create-review">
                        <div>
                            <small>Name</small>
                            <strong>{name}</strong>
                        </div>
                        <div>
                            <small>Languages</small>
                            <strong>
                                {languages
                                    .map((l) => l.toUpperCase())
                                    .join(" / ")}
                            </strong>
                        </div>
                        <div>
                            <small>Layout</small>
                            <strong>
                                {kind === "footers"
                                    ? "Standard footer"
                                    : starterLayouts.find(
                                          (l) => l.id === starter,
                                      )?.name}
                            </strong>
                        </div>
                    </div>
                    {kind === "pages" && (
                        <>
                            <label>
                                Page footer
                                <select
                                    value={footer}
                                    onChange={(event) =>
                                        setFooter(event.target.value)
                                    }
                                >
                                    <option value="brand_default">
                                        Use the brand standard footer
                                    </option>
                                    <option value="selected">
                                        Choose a specific footer
                                    </option>
                                    <option value="none">No footer</option>
                                </select>
                            </label>
                            {footer === "selected" && (
                                <Choices
                                    path={base + "footers?picker=1"}
                                    title="footers"
                                >
                                    {(items: Data[]) => (
                                        <label>
                                            Footer
                                            <select
                                                value={footerId}
                                                onChange={(event) =>
                                                    setFooterId(
                                                        event.target.value,
                                                    )
                                                }
                                            >
                                                <option value="">
                                                    Choose a footer
                                                </option>
                                                {items.map((item) => (
                                                    <option
                                                        key={item.id}
                                                        value={item.id}
                                                    >
                                                        {item.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>
                                    )}
                                </Choices>
                            )}
                        </>
                    )}
                    <p className="studio-help-copy">
                        This creates a private draft. Review images,
                        destinations, languages and shared content before
                        publishing.
                    </p>
                </>
            )}
            <div className="studio-create-actions">
                {pageLike && step > 1 && (
                    <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                            setError("");
                            setStep(step - 1);
                        }}
                    >
                        <ArrowLeft />
                        Back
                    </button>
                )}
                <button className="primary" disabled={busy}>
                    {busy
                        ? "Creating…"
                        : pageLike && step < 3
                          ? "Continue"
                          : "Create draft"}
                    <ArrowRight />
                </button>
            </div>
        </form>
    );
}
