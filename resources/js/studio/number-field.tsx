import { useState } from "react";

/** A whole number between two others. What is not one yet stays in the field only, and the last good one stays saved. */
export function NumberField({
    label,
    value,
    least = 1,
    most,
    set,
}: {
    label: string;
    value: number;
    least?: number;
    most: number;
    set: (value: number) => void;
}) {
    /** What is being typed. Null: nobody is in the field. */
    const [text, type] = useState<string | null>(null);
    return (
        <label>
            {label}
            <input
                type="number"
                inputMode="numeric"
                min={least}
                max={most}
                value={text ?? value}
                onChange={(event) => {
                    const next = Number(event.target.value);
                    type(event.target.value);
                    if (
                        event.target.value &&
                        Number.isInteger(next) &&
                        next >= least &&
                        next <= most
                    )
                        set(next);
                }}
                onBlur={() => type(null)}
            />
        </label>
    );
}
