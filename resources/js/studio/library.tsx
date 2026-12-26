import { useState } from "react";
import { api, type Data } from "../model";
import { ModulePicker } from "../module-picker";
import { useStudio } from "./context";
import { useAction } from "./hooks";
import { Items } from "./items";
import { Head, Problem, Search, Tabs } from "./ui";

const tabs = [
    ["designs", "Section designs"],
    ["sections", "Shared sections"],
    ["templates", "Templates"],
    ["footers", "Footers"],
] as const;

/** Everything that can be reused on more than one page. */
export function Library() {
    const { path, go } = useStudio();
    const at = path.split("/")[1];
    const tab = tabs.some(([key]) => key === at) ? (at as (typeof tabs)[number][0]) : "designs";
    return (
        <>
            <Head title="Library" text="Parts you can use again on any page." />
            <Tabs
                label="Library"
                items={[...tabs]}
                active={tab}
                set={(key) => go("library/" + key)}
            />
            {tab === "designs" ? (
                <Designs />
            ) : (
                <Items
                    key={tab}
                    kind={tab === "sections" ? "modules" : tab}
                    heading={false}
                />
            )}
        </>
    );
}

/** Look at every section and ready design. Adding one here makes a shared section. */
function Designs() {
    const { base, can, ask, open } = useStudio();
    const [term, setTerm] = useState("");
    const [view, setView] = useState<"sections" | "designs">("sections");
    const { error, run } = useAction();
    return (
        <>
            <div className="k-toolbar">
                <Tabs
                    label="Show"
                    items={[
                        ["sections", "All sections"],
                        ["designs", "Ready designs"],
                    ]}
                    active={view}
                    set={setView}
                />
                <Search value={term} set={setTerm} label="Search by name, code or motion" />
            </div>
            <Problem>{error}</Problem>
            <ModulePicker
                filter={term}
                view={view}
                readOnly={!can.edit}
                onAdd={async (section: Data) => {
                    const answer = await ask({
                        title: "Save as a shared section",
                        text: "You can then add it to any page and edit it in one place.",
                        action: "Save section",
                        input: { label: "Name" },
                    });
                    if (answer)
                        await run(async () =>
                            open(
                                await api(base + "modules", "POST", {
                                    name: answer.text,
                                    document: section,
                                }),
                            ),
                        );
                }}
            />
        </>
    );
}
