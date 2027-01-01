import { useEffect, useId, useRef, useState } from "react";
import { addressProblem, isShort, shortened, tidy } from "../site-links";
import { useStudio } from "./context";

const bare = (address: string) => address.replace(/^https?:\/\//, "");

/** What a link does, in one line under its field. */
function explain(url: string, websites: string[]): string {
    if (isShort(url))
        return websites.length
            ? `Opens ${bare(websites[0])}${url}, or the same page on the website that the player is on. It stays in the same tab.`
            : "This link needs your website. Add it in Settings, under Websites.";
    const own = websites.find((website) => url === website || url.startsWith(website + "/"));
    if (own)
        return `Always opens ${bare(own)}. Type ${url.slice(own.length) || "/"} instead, and it follows the website that the player is on.`;
    return url ? "Opens exactly this address." : "";
}

/** The address of a link: /en/promotions for the website itself, or a full link. */
export function AddressField({
    title,
    value,
    onChange,
    note = "For a page of your own website, type only what comes after the domain, like /en/promotions. Or paste its address, and the domain is taken off. For any other website, paste the full link.",
    required,
    maxLength = 2048,
    field,
}: {
    title: string;
    value: string;
    onChange: (url: string) => void;
    note?: string;
    required?: boolean;
    maxLength?: number;
    field?: string;
}) {
    const { workspace } = useStudio();
    const input = useRef<HTMLInputElement>(null);
    const hint = useId();
    const [typing, type] = useState(false);
    const edited = useRef(false);
    const websites: string[] = workspace.origins || [];
    const problem = addressProblem(value);
    useEffect(() => input.current!.setCustomValidity(problem), [problem]);
    return (
        <label data-field={field}>
            {title}
            <input
                ref={input}
                inputMode="url"
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                placeholder="/en/promotions"
                aria-label={title}
                aria-describedby={hint}
                aria-invalid={(problem && !typing) || undefined}
                required={required}
                maxLength={maxLength}
                value={value}
                onFocus={() => type(true)}
                onBlur={() => {
                    type(false);
                    // A full link from before stays as it is, unless somebody writes in it.
                    const next = (edited.current && shortened(value, websites)) || tidy(value);
                    edited.current = false;
                    if (next !== value) onChange(next);
                }}
                onChange={(event) => {
                    const text = event.target.value;
                    const { isComposing, inputType } = event.nativeEvent as InputEvent;
                    edited.current = true;
                    // Letters that are still being put together stay as they are.
                    onChange(
                        (inputType === "insertFromPaste" && shortened(text, websites)) ||
                            (isComposing ? text.trim() : tidy(text)),
                    );
                }}
            />
            <small id={hint}>
                {(problem && !typing ? problem : explain(problem ? "" : value, websites)) ||
                    note}
            </small>
        </label>
    );
}
