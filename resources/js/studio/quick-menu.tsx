import { useMemo, useState } from "react";
import type { Data } from "../model";
import { accessWords, quickAccess } from "../quick-access";
import { menuWords, quickMenu } from "../quick-menu";
import { Page } from "../render";
import { Button } from "./ui";

const kinds = {
    menu: {
        make: quickMenu,
        words: menuWords,
        about: `Four buttons that take players straight to Sport, Live sport, Games and Deposit. The
            links are those of KemerBet, and they stay on the domain that the player is on. After
            adding it, choose a button to change its words, icon, link, or whether it stands out.`,
    },
    access: {
        make: quickAccess,
        words: accessWords,
        about: `A ticket each for Deposit, Withdraw and Support. The end of the first two opens the
            video of how it is done, in a new tab. The links are those of KemerBet, and after adding
            it you can choose a ticket to change its words, icon, link or video.`,
    },
};

/** The quick menu or the quick access as it starts, for the window that adds a section to a page. */
export function QuickSection({ kind, add }: { kind: keyof typeof kinds; add: (section: Data) => void }) {
    const { make, words, about } = kinds[kind];
    const [language, choose] = useState("en");
    const [moving, move] = useState(true);
    const section = useMemo(() => make(language, moving), [make, language, moving]);
    return (
        <>
            <p>{about}</p>
            <div className="k-form k-quick-menu-start">
                <label>
                    Words to start with
                    <select value={language} onChange={(event) => choose(event.target.value)}>
                        {Object.entries(words).map(([key, { name }]) => (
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
                    <Page snapshot={{ document: section }} lang="en" select={() => {}} />
                </div>
            ))}
            <Button kind="primary" onClick={() => add(section)}>
                Use it
            </Button>
        </>
    );
}
