import { useRef, useState } from "react";
import type { Data } from "./model";
export function Contact({ binding, c, l, t, privacy, preview }: Data) {
    const [progress, set] = useState(""),
        [message, notify] = useState(""),
        key = useRef("");
    if (!binding)
        return <p>{t("Publish and bind a form definition", "ቅጹ አይገኝም")}</p>;
    const definition = binding.document;
    if (progress === "sent") return <p role="status">{l(c.success_message)}</p>;
    return (
        <form
            onChange={() => {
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
                    if (result.status !== 202) throw Error();
                    const receipt = await result.json();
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
                            "Not sent. Review your answers and try again.",
                            "አልተላከም። እንደገና ይሞክሩ።",
                        ),
                    );
                }
            }}
        >
            {definition.fields.map((f: Data, i: number) => {
                const p = {
                    name: f.key,
                    required: f.required,
                    disabled: preview || progress === "pending",
                    maxLength: f.max_length,
                };
                return (
                    <label key={f.key}>
                        {l(c.fields?.[i]?.label || f.label)}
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
                    </label>
                );
            })}
            {privacy}
            {definition.consent.mode === "required_checkbox" && (
                <label>
                    <input
                        type="checkbox"
                        required
                        name="_consent"
                        disabled={preview || progress === "pending"}
                    />
                    {l(definition.consent.label)}
                </label>
            )}
            <button disabled={preview || progress === "pending"}>
                {progress === "pending"
                    ? t("Sending…", "በመላክ ላይ…")
                    : l(c.submit_label)}
            </button>
            <p role="alert">{message}</p>
        </form>
    );
}
