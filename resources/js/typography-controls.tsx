import { useState } from "react";
import { Bold, Italic, RotateCcw } from "lucide-react";
import type { Data } from "./model";
import { textRoles } from "./typography";

type TextStyle = {
    font_family?: string;
    font_size?: number;
    font_weight?: number;
    font_style?: string;
    text_color?: string;
};

/** Omit inherited properties and remove empty overrides, including the last role. */
export function withModuleTypography(n: Data, role: string, patch?: TextStyle) {
    const style = { ...n.style };
    const typography = { ...style.typography };
    const values = patch ? { ...typography[role], ...patch } : {};
    for (const key of Object.keys(values))
        if (values[key] == null || values[key] === "") delete values[key];
    if (Object.keys(values).length) typography[role] = values;
    else delete typography[role];
    if (Object.keys(typography).length) style.typography = typography;
    else delete style.typography;
    return { ...n, style };
}

function FontSize({
    value,
    set,
}: {
    value?: number;
    set: (size?: number) => void;
}) {
    // A partial number (e.g. the first digit of 24) must never reach autosave.
    const [draft, edit] = useState<string>();
    return (
        <label>
            Font size (px)
            <input
                type="number"
                aria-label="Font size (px)"
                min={10}
                max={96}
                step={1}
                placeholder="Inherit"
                title="10–96 pixels. Clear to inherit."
                value={draft ?? value ?? ""}
                onChange={({ target }) => {
                    if (!target.validity.valid) return edit(target.value);
                    edit(undefined);
                    set(target.value === "" ? undefined : target.valueAsNumber);
                }}
                onBlur={() => edit(undefined)}
            />
            {draft != null && <small>Use 10–96 whole pixels.</small>}
        </label>
    );
}

export function ModuleTypography({
    module: n,
    set,
    open,
}: {
    module: Data;
    set: (next: Data) => void;
    open?: boolean;
}) {
    const roles = textRoles(n);
    const [selection, select] = useState("");
    const role = roles.find(({ key }) => key === selection) ?? roles[0];
    if (!role) return null;
    const styles = n.style?.typography ?? {};
    const value: TextStyle = styles[role.key] ?? {};
    const update = (patch?: TextStyle) =>
        set(withModuleTypography(n, role.key, patch));
    const path = "style.typography." + role.key;
    const count = roles.filter(({ key }) => styles[key]).length;
    const bold = (value.font_weight ?? 0) >= 700;
    const italic = value.font_style === "italic";
    const color = value.text_color || n.style?.text_color;
    return (
        <details
            className="studio-typography"
            data-field="style.typography"
            open={open}
        >
            <summary>
                Typography by text type
                {count > 0 && <span>{count} custom</span>}
            </summary>
            <div className="studio-type-fields" data-field={path}>
                <small>Applies to all text of this type in this module.</small>
                <label>
                    Text type
                    <select
                        value={role.key}
                        onChange={(e) => select(e.target.value)}
                    >
                        {roles.map(({ key, label }) => (
                            <option key={key} value={key}>
                                {label}
                                {styles[key] && " · Custom"}
                            </option>
                        ))}
                    </select>
                </label>
                <label>
                    Font family
                    <select
                        data-field={path + ".font_family"}
                        value={value.font_family ?? ""}
                        onChange={(e) =>
                            update({ font_family: e.target.value })
                        }
                    >
                        <option value="">Inherit</option>
                        <option value="system-ui">System UI</option>
                        <option value="ethiopic">Ethiopic</option>
                        <option value="serif">Serif</option>
                        <option value="sans-serif">Sans serif</option>
                        <option value="monospace">Monospace</option>
                    </select>
                </label>
                <div data-field={path + ".font_size"}>
                    <FontSize
                        key={role.key}
                        value={value.font_size}
                        set={(font_size) => update({ font_size })}
                    />
                </div>
                <label>
                    Font weight
                    <select
                        data-field={path + ".font_weight"}
                        value={value.font_weight ?? ""}
                        onChange={(e) =>
                            update({
                                font_weight:
                                    Number(e.target.value) || undefined,
                            })
                        }
                    >
                        <option value="">Inherit</option>
                        {[400, 500, 600, 700, 800].map((weight) => (
                            <option key={weight} value={weight}>
                                {weight}
                            </option>
                        ))}
                    </select>
                </label>
                <label>
                    Font style
                    <select
                        data-field={path + ".font_style"}
                        value={value.font_style ?? ""}
                        onChange={(e) => update({ font_style: e.target.value })}
                    >
                        <option value="">Inherit</option>
                        <option value="normal">Normal</option>
                        <option value="italic">Italic</option>
                    </select>
                </label>
                <div className="studio-type-color">
                    <label>
                        Text color
                        <span>
                            <input
                                data-field={path + ".text_color"}
                                type="color"
                                aria-label="Text color"
                                value={
                                    color?.startsWith("#")
                                        ? color.slice(0, 7)
                                        : "#182640"
                                }
                                onChange={(e) =>
                                    update({ text_color: e.target.value })
                                }
                            />
                            <span aria-hidden="true">
                                {value.text_color ?? "Inherit"}
                            </span>
                        </span>
                    </label>
                    <button
                        type="button"
                        aria-label="Reset text color"
                        title="Reset text color"
                        disabled={!value.text_color}
                        onClick={() => update({ text_color: undefined })}
                    >
                        <RotateCcw aria-hidden="true" />
                    </button>
                </div>
                <div className="studio-type-toggles">
                    <button
                        type="button"
                        aria-label="Bold"
                        title="Bold"
                        aria-pressed={bold}
                        onClick={() =>
                            update({ font_weight: bold ? 400 : 700 })
                        }
                    >
                        <Bold aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        aria-label="Italic"
                        title="Italic"
                        aria-pressed={italic}
                        onClick={() =>
                            update({ font_style: italic ? "normal" : "italic" })
                        }
                    >
                        <Italic aria-hidden="true" />
                    </button>
                </div>
                <button
                    type="button"
                    className="reset"
                    disabled={!styles[role.key]}
                    onClick={() => update()}
                >
                    Reset text type
                </button>
            </div>
        </details>
    );
}
