import { useMemo, useState } from "react";
import type { Data } from "../model";
import { menuWords, quickMenu } from "../quick-menu";
import { Page } from "../render";
import { Button } from "./ui";

/** The quick menu as it starts, for the window that adds a section to a page. */
export function QuickMenuSection({ add }: { add: (section: Data) => void }) {
    const [language, choose] = useState("en");
    const [moving, move] = useState(true);
    const menu = useMemo(() => quickMenu(language, moving), [language, moving]);
    return (
        <>
            <p>
                Four buttons that take players straight to Sport, Live sport, Games and Deposit. The
                links are those of KemerBet, and they stay on the domain that the player is on.
                After adding it, choose a button to change its words, icon, link, or whether it
                stands out.
            </p>
            <div className="k-form k-quick-menu-start">
                <label>
                    Words to start with
                    <select value={language} onChange={(event) => choose(event.target.value)}>
                        {Object.entries(menuWords).map(([key, { name }]) => (
                            <option key={key} value={key}>
                                {name}
                            </option>
                        ))}
                    </select>
                </label>
                <label>
                    Animation
                    <select
                        value={moving ? "float" : "none"}
                        onChange={(event) => move(event.target.value !== "none")}
                    >
                        <option value="float">With animation</option>
                        <option value="none">No animation</option>
                    </select>
                </label>
            </div>
            {[390, 900].map((width) => (
                <div key={width} className="k-quick-menu" style={{ maxWidth: width }} inert>
                    <Page snapshot={{ document: menu }} lang="en" select={() => {}} />
                </div>
            ))}
            <Button kind="primary" onClick={() => add(menu)}>
                Use it
            </Button>
        </>
    );
}
