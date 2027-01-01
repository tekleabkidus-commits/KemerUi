import {
    Building2,
    CircleUserRound,
    Globe,
    History,
    Link2,
    Palette,
    PlugZap,
    Trash2,
    Users,
} from "lucide-react";
import { Account } from "./account";
import { BrandsPlace } from "./brands";
import { Connections } from "./connections";
import { allowed, useStudio } from "./context";
import { HistoryPlace, Trash } from "./history";
import { BrandDraft } from "./look";
import { Team } from "./team";
import { Head, type Icon } from "./ui";
import { WebsitesPlace } from "./websites";

const screens: [string, string, Icon][] = [
    ["look", "Look", Palette],
    ["links", "Links", Link2],
    ["websites", "Websites", Globe],
    ["team", "Team", Users],
    ["history", "History", History],
    ["trash", "Trash", Trash2],
    ["brands", "Brands", Building2],
    ["connections", "Connections", PlugZap],
    ["account", "My account", CircleUserRound],
];

export function Settings({ newBrand }: { newBrand: () => void }) {
    const { path, go, brand } = useStudio();
    const at = path.split("/")[1] || "look";
    return (
        <>
            <Head title="Settings" />
            <div className="k-settings">
                <nav aria-label="Settings">
                    {screens
                        .filter(([key]) => allowed("settings/" + key, brand))
                        .map(([key, name, Glyph]) => (
                            <button
                                key={key}
                                aria-current={key === at ? "page" : undefined}
                                onClick={() => go("settings/" + key)}
                            >
                                <Glyph size={16} />
                                <span>{name}</span>
                            </button>
                        ))}
                </nav>
                <div key={at}>
                    {at === "look" && <BrandDraft kind="settings" />}
                    {at === "links" && <BrandDraft kind="destinations" />}
                    {at === "websites" && <WebsitesPlace />}
                    {at === "team" && <Team />}
                    {at === "history" && <HistoryPlace />}
                    {at === "trash" && <Trash />}
                    {at === "brands" && <BrandsPlace create={newBrand} />}
                    {at === "connections" && <Connections />}
                    {at === "account" && <Account />}
                </div>
            </div>
        </>
    );
}
