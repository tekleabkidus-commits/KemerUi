import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/geist/wght.css";
import "./public.css";
import "./size.css";
import "./studio/studio.css";
import { accountSlot, accountUrl, contextualUrl, rememberAccount } from "./account-context";
import { api, type Data } from "./model";
import { Authenticator, Invitation } from "./studio/access";
import { SignIn, signOut } from "./studio/auth";
import { ArchivedBrands, NewBrand } from "./studio/brands";
import { allowed, kinds, parse, StudioProvider, useStudio } from "./studio/context";
import { DataPlace } from "./studio/data";
import { Editor } from "./studio/editor";
import { Images } from "./studio/images";
import { Items, NewItem } from "./studio/items";
import { Library } from "./studio/library";
import { PersonalPlace } from "./studio/personal";
import { PromoPlace } from "./studio/promo";
import { WebsiteWarnings } from "./studio/moving";
import { HolidayWarnings } from "./studio/promo-holidays";
import { Settings } from "./studio/settings";
import { places, Shell } from "./studio/shell";
import { Button, Dialog, Empty } from "./studio/ui";

/** The kind of item an address such as data/forms/ID edits, if it is one. */
function edited(path: string): [string, string] | null {
    for (const [kind, { home }] of Object.entries(kinds)) {
        const id = path.startsWith(home + "/") ? path.slice(home.length + 1) : "";
        if (/^[0-9a-f-]{36}$/.test(id)) return [kind, id];
    }
    return null;
}

function Studio() {
    const { path, brand, session } = useStudio();
    const [dialog, show] = useState<"" | "page" | "brand">("");
    const editing = edited(path);
    const place = path.split("/")[0];
    useEffect(() => {
        const name = places.find((item) => item.key === place)?.name || "Studio";
        document.title = (brand ? brand.name + " · " : "") + name + " · Kemer Studio";
    }, [place, brand]);
    if (!brand)
        return (
            <main className="k-plain">
                <div>
                    <h1>
                        {session.workspaces.length ? "Create your first brand" : "No brand yet"}
                    </h1>
                    {session.workspaces.length ? (
                        <NewBrand session={session} />
                    ) : (
                        <p>Ask the owner of a brand to invite you.</p>
                    )}
                    {session.archived?.length > 0 && <ArchivedBrands brands={session.archived} />}
                    <Button onClick={signOut}>Sign out</Button>
                </div>
            </main>
        );
    return (
        <Shell bare={!!editing} create={() => show("page")} newBrand={() => show("brand")}>
            <div key={brand.id} className={editing ? undefined : "k-place"}>
                {!editing && <WebsiteWarnings />}
                {!editing && <HolidayWarnings key={path} />}
                {!allowed(path, brand) ? (
                    <Empty title="You cannot open this">
                        Ask the owner of the brand for access.
                    </Empty>
                ) : editing ? (
                    <Editor key={editing[1]} kind={editing[0]} id={editing[1]} />
                ) : place === "library" ? (
                    <Library />
                ) : place === "promo" ? (
                    <PromoPlace />
                ) : place === "features" ? (
                    <PromoPlace features />
                ) : place === "personal" ? (
                    <PersonalPlace />
                ) : place === "images" ? (
                    <Images />
                ) : place === "data" ? (
                    <DataPlace />
                ) : place === "settings" ? (
                    <Settings newBrand={() => show("brand")} />
                ) : (
                    <Items kind="pages" />
                )}
            </div>
            {dialog === "page" && <NewItem kind="pages" close={() => show("")} />}
            {dialog === "brand" && (
                <Dialog title="New brand" close={() => show("")}>
                    <NewBrand session={session} />
                </Dialog>
            )}
        </Shell>
    );
}

const root = createRoot(document.getElementById("root")!);

async function start() {
    const { pathname, search, hash, origin } = location;
    // An invitation opens a new account slot instead of replacing the account
    // that is signed in in another tab. Its token stays in the address only.
    if (pathname === "/admin/invite" && !accountSlot())
        return location.replace(
            contextualUrl(pathname + search + hash, crypto.randomUUID(), origin),
        );
    if (
        pathname.startsWith("/admin/reset/") ||
        (pathname === "/admin/login" && new URLSearchParams(search).get("recover") === "1")
    )
        return root.render(<SignIn />);
    if (pathname === "/admin/invite") return root.render(<Invitation />);
    const status = await api("mfa");
    if (status.required && !status.verified)
        return root.render(<Authenticator mode={status.enrolled ? "challenge" : "setup"} />);
    if (!status.paused && pathname === "/admin/enroll" && !status.enrolled)
        return root.render(<Authenticator mode="setup" />);
    if (!status.paused && pathname === "/admin/replace-authenticator" && status.enrolled)
        return root.render(<Authenticator mode="replace" />);
    const session = await api("session");
    rememberAccount(session.user);
    const { brand } = parse(pathname);
    if (brand && !session.brands.some((item: Data) => item.id === brand))
        return root.render(
            <main className="k-plain">
                <div role="alert">
                    <h1>This brand is not available</h1>
                    <p>Check the address, or ask the owner for access.</p>
                    <a className="k-btn primary" href={accountUrl("/admin")}>
                        Go to the Studio
                    </a>
                </div>
            </main>,
        );
    root.render(
        <StudioProvider session={session}>
            <Studio />
        </StudioProvider>,
    );
}
start().catch(() => root.render(<SignIn />));
