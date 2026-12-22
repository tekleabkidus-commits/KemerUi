import type { Data } from "./model";
export function TranslationReview({ document, locate }: Data) {
    if (!document?.locales || !document.settings) return null;
    const fallback = document.settings.locale_fallback?.enabled
        ? document.default_locale
        : null;
    const messages: string[] = [];
    function visit(value: any, path: string) {
        if (!value || typeof value !== "object") return;
        if (Object.hasOwn(value, "en") || Object.hasOwn(value, "am")) {
            for (const code of document.locales) {
                if (Object.hasOwn(value, code)) continue;
                messages.push(
                    path +
                        " · " +
                        (fallback && value[fallback] != null
                            ? code + " uses " + fallback
                            : "missing " + code),
                );
            }
            return;
        }
        for (const [k, v] of Object.entries(value))
            visit(v, path ? path + "." + k : k);
    }
    visit(document, "");
    return messages.length ? (
        <details className="translation-check">
            <summary>Language review ({messages.length})</summary>
            <p>
                Check these fields in this draft. The server also checks
                published dependencies.
            </p>
            <ul>
                {messages.map((m) => (
                    <li key={m}>
                        <button onClick={() => locate(m)}>{m}</button>
                    </li>
                ))}
            </ul>
        </details>
    ) : null;
}
