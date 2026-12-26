import { useEffect, useId, useRef, useState } from "react";
import type { Data } from "./model";
export function Contact({ binding, c, l, t, privacy, preview, fonts = {} }: Data) {
    const [progress, set] = useState(""),
        [message, notify] = useState(""),
        key = useRef("");
    const prefix = useId();
    const formRef = useRef<HTMLFormElement>(null);
    const [invalid, mark] = useState<string[]>([]);
    const summary = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (progress === "failed") summary.current?.focus();
    }, [progress]);
    if (!binding)
        return <p {...fonts.message}>{t("Publish and bind a form definition", "ቅጹ አይገኝም")}</p>;
    const definition = binding.document;
    if (progress === "sent") return <p role="status" {...fonts.message}>{l(c.success_message)}</p>;
    return (
        <form
            ref={formRef}
            onChange={(e) => {
                const field = e.target.getAttribute("name");
                mark((current) => current.filter((name) => name !== field));
                key.current = "";
            }}
            onSubmit={async (e) => {
                e.preventDefault();
                if (preview || progress === "pending") return;
                const form = new FormData(e.currentTarget);
                const fields = Object.fromEntries(
                    definition.fields.map((f: Data) => [
                        f.key,
                        f.input_type === "checkbox"
                            ? form.has(f.key)
                            : form.get(f.key),
                    ]),
                );
                mark([]);
                set("pending");
                notify("");
                key.current ||= crypto.randomUUID();
                try {
                    const result = await fetch(
                        "/public/v1/forms/" +
                            c.form_definition_id +
                            "/submissions",
                        {
                            method: "POST",
                            headers: {
                                Accept: "application/json",
                                "Content-Type": "application/json",
                                "Idempotency-Key": key.current,
                            },
                            body: JSON.stringify({
                                submission_id: key.current,
                                form_revision_id: binding.revision,
                                fields,
                                consent: form.has("_consent"),
                            }),
                        },
                    );
                    // Consume the complete API envelope before classifying
                    // a rejection. An incomplete response is uncertain.
                    const response = await result.json();
                    if (result.status === 422) {
                        const failure = response;
                        mark(
                            definition.fields
                                .filter((field: Data) =>
                                    failure.errors?.some(
                                        (item: Data) =>
                                            item.path === "fields." + field.key,
                                    ),
                                )
                                .map((field: Data) => field.key),
                        );
                    }
                    if (result.status !== 202) {
                        set("failed");
                        if (result.status === 409) {
                            notify(
                                t(
                                    "This form or submission has changed. Reload and review the form before sending again.",
                                    "ቅጹ ወይም ያስገቡት መረጃ ተቀይሯል። እንደገና ከመላክዎ በፊት ገጹን እንደገና ይክፈቱና ቅጹን ይከልሱ።",
                                ),
                            );
                        } else if ([403, 404, 410].includes(result.status)) {
                            notify(t("This form is unavailable.", "ቅጹ አይገኝም።"));
                        } else if (result.status === 422) {
                            notify(
                                t(
                                    "Not sent. Review your answers and try again.",
                                    "አልተላከም። መልሶችዎን ይከልሱና እንደገና ይሞክሩ።",
                                ),
                            );
                        } else if (result.status === 429) {
                            notify(
                                t(
                                    "Too many attempts. Wait before trying again.",
                                    "ብዙ ጊዜ ሞክረዋል። ትንሽ ቆይተው እንደገና ይሞክሩ።",
                                ),
                            );
                        } else throw Error();
                        return;
                    }
                    const receipt = response;
                    if (
                        receipt?.status !== "accepted" ||
                        typeof receipt.receipt_id !== "string" ||
                        !receipt.receipt_id ||
                        !Number.isFinite(Date.parse(receipt.received_at))
                    )
                        throw Error();
                    set("sent");
                } catch {
                    set("failed");
                    notify(
                        t(
                            "Receipt unconfirmed. Retry without changing your answers.",
                            "ደረሰኙ አልተረጋገጠም። መልሶችዎን ሳይቀይሩ እንደገና ይሞክሩ።",
                        ),
                    );
                }
            }}
        >
            {invalid.length > 0 && (
                <div
                    ref={summary}
                    tabIndex={-1}
                    role="group"
                    aria-label={t("Review your answers", "መልሶችዎን ይከልሱ")}
                >
                    <strong {...fonts.message}>{t("Review your answers", "መልሶችዎን ይከልሱ")}</strong>
                    <ul>
                        {definition.fields.map(
                            (f: Data, i: number) =>
                                invalid.includes(f.key) && (
                                    <li key={f.key}>
                                        <a
                                            href={"#" + prefix + "-field-" + i}
                                            onClick={(event) => {
                                                event.preventDefault();
                                                (
                                                    formRef.current?.elements.namedItem(
                                                        f.key,
                                                    ) as HTMLElement
                                                )?.focus();
                                            }}
                                        >
                                            {l(c.fields?.[i]?.label || f.label)}
                                        </a>
                                    </li>
                                ),
                        )}
                    </ul>
                </div>
            )}
            {definition.fields.map((f: Data, i: number) => {
                const wrong = invalid.includes(f.key);
                const errorId = prefix + "-invalid-" + i;
                const p = {
                    ...fonts.input,
                    "aria-invalid": wrong || undefined,
                    "aria-describedby": wrong ? errorId : undefined,
                    id: prefix + "-field-" + i,
                    name: f.key,
                    required: f.required,
                    disabled: preview || progress === "pending",
                    maxLength: f.max_length,
                };
                return (
                    <label key={f.key}>
                        {fonts.label ? (
                            <span {...fonts.label}>{l(c.fields?.[i]?.label || f.label)}</span>
                        ) : l(c.fields?.[i]?.label || f.label)}
                        {f.input_type === "textarea" ? (
                            <textarea {...p} />
                        ) : f.input_type === "select" ? (
                            <select {...p}>
                                <option value="" />
                                {f.options.map((x: Data, j: number) => (
                                    <option key={x.key} value={x.key}>
                                        {l(
                                            c.fields?.[i]?.options?.[j] ||
                                                x.label,
                                        )}
                                    </option>
                                ))}
                            </select>
                        ) : (
                            <input {...p} type={f.input_type} />
                        )}
                        {wrong && (
                            <strong {...fonts.message} id={errorId}>
                                {t("Review this answer.", "ይህን መልስ ይመልከቱ።")}
                            </strong>
                        )}
                    </label>
                );
            })}
            {privacy}
            {definition.consent.mode === "required_checkbox" && (
                <label {...fonts.note}>
                    <input
                        type="checkbox"
                        required
                        name="_consent"
                        disabled={preview || progress === "pending"}
                    />
                    {l(definition.consent.label)}
                </label>
            )}
            <button {...fonts.button} disabled={preview || progress === "pending"}>
                {progress === "pending"
                    ? t("Sending…", "በመላክ ላይ…")
                    : l(c.submit_label)}
            </button>
            <p role="alert" {...fonts.message}>{message}</p>
        </form>
    );
}
