import { useState, type FormEvent } from "react";
import { UserPlus } from "lucide-react";
import { api, type Data } from "../model";
import { showDate } from "../zone";
import { useStudio } from "./context";
import { useAction, useQuery, useWindow } from "./hooks";
import {
    Button,
    Card,
    Dialog,
    Loading,
    Pager,
    Pill,
    Problem,
    Search,
    Toggle,
} from "./ui";

const roles: Record<string, string> = {
    Viewer: "Can look, not change",
    Editor: "Makes and changes pages",
    Publisher: "Puts pages live",
    Administrator: "Everything in this brand, and the team",
};

function RoleField({ value }: { value?: string }) {
    const { can } = useStudio();
    const [role, setRole] = useState(value || "Editor");
    return (
        <>
            <label>
                Role
                <select
                    name="role"
                    value={role}
                    onChange={(event) => setRole(event.target.value)}
                >
                    {Object.keys(roles)
                        .filter((name) => name !== "Administrator" || can.owner)
                        .map((name) => (
                            <option key={name}>{name}</option>
                        ))}
                </select>
            </label>
            <small>{roles[role]}</small>
        </>
    );
}

export function Team() {
    const { base, can, session, zone, ask, say } = useStudio();
    const window = useWindow();
    const people = useQuery(base + "members?" + window.query);
    const [page, turn] = useState(1);
    const invited = useQuery(base + "invitations?page=" + page);
    const offer = useQuery(base + "ownership");
    const [dialog, show] = useState<"invite" | Data | null>(null);
    const { busy, error, run } = useAction();
    const invitation = (row: Data) => base + "invitations/" + row.id;
    return (
        <>
            <Problem>{error || people.error}</Problem>
            {offer.data?.recipient && (
                <Offer offer={offer.data} changed={offer.reload} />
            )}
            <Card
                title="Team"
                text="People who can work on this brand."
                action={
                    <Button kind="primary" icon={UserPlus} onClick={() => show("invite")}>
                        Invite someone
                    </Button>
                }
            >
                {(window.search || people.data?.pages > 1) && (
                    <Search value={window.search} set={window.find} label="Search people" />
                )}
                {!people.data && !people.error && <Loading />}
                {people.data?.items.map((person: Data) => {
                    const mine =
                        person.staff !== session.user.id &&
                        (can.owner || (!person.inbox && person.role !== "Administrator"));
                    return (
                        <div className="k-row" key={person.staff}>
                            <span>
                                <strong>{person.name || person.email}</strong>
                                <small>
                                    {person.email} · {person.role}
                                    {person.also_editor ? " and Editor" : ""}
                                    {person.inbox ? " · reads messages" : ""}
                                </small>
                            </span>
                            {person.suspended && <Pill tone="off">Paused</Pill>}
                            {mine && <Button onClick={() => show(person)}>Change</Button>}
                        </div>
                    );
                })}
                {people.data && !people.data.total && (
                    <p>{window.search ? "Nobody matches." : "Only the owner works here so far."}</p>
                )}
                <Pager data={people.data} turn={window.turn} />
            </Card>
            {invited.data?.total > 0 && (
                <Card title="Invitations">
                    {invited.data?.items.map((row: Data) => (
                        <div className="k-row" key={row.id}>
                            <span>
                                <strong>{row.email}</strong>
                                <small>
                                    {row.role}
                                    {row.status === "pending" &&
                                        " · works until " + showDate(row.expires_at, zone)}
                                </small>
                            </span>
                            <Pill tone={row.status === "pending" ? "wait" : ""}>
                                {{ pending: "Waiting", accepted: "Joined", revoked: "Cancelled" }[
                                    row.status as string
                                ] || "Ended"}
                            </Pill>
                            {row.may_manage && ["pending", "expired"].includes(row.status) && (
                                <Button
                                    disabled={busy}
                                    onClick={async () => {
                                        const yes = await ask({
                                            title: "Send a new invitation?",
                                            text: `${row.email} gets a new link for 48 hours. The earlier link stops working.`,
                                            action: "Send again",
                                        });
                                        if (yes)
                                            await run(async () => {
                                                await api(invitation(row) + "/renew", "POST");
                                                say("The invitation was sent again.");
                                                invited.reload();
                                            });
                                    }}
                                >
                                    Send again
                                </Button>
                            )}
                            {row.may_manage && row.status === "pending" && (
                                <Button
                                    disabled={busy}
                                    onClick={() =>
                                        run(async () => {
                                            await api(invitation(row), "DELETE");
                                            say("The invitation is cancelled.");
                                            invited.reload();
                                        })
                                    }
                                >
                                    Cancel
                                </Button>
                            )}
                        </div>
                    ))}
                    <Pager data={invited.data} turn={turn} />
                </Card>
            )}
            {dialog === "invite" && (
                <Invite close={() => show(null)} changed={invited.reload} />
            )}
            {dialog && dialog !== "invite" && (
                <Person
                    person={dialog as Data}
                    close={() => show(null)}
                    changed={() => {
                        people.reload();
                        offer.reload();
                    }}
                />
            )}
        </>
    );
}

function Invite({ close, changed }: { close: () => void; changed: () => void }) {
    const { base, brand, can, say } = useStudio();
    const { busy, error, run } = useAction();
    return (
        <Dialog
            title="Invite someone"
            text="They get an email with a link that works for 48 hours."
            close={close}
            foot={
                <Button type="submit" form="k-invite" kind="primary" busy={busy}>
                    Send invitation
                </Button>
            }
        >
            <form
                id="k-invite"
                className="k-form"
                onSubmit={(event) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    void run(async () => {
                        await api(base + "invitations", "POST", {
                            email: form.get("email"),
                            role: form.get("role"),
                            brand_ids: [brand!.id],
                            inbox: form.has("inbox"),
                        });
                        say("The invitation is on its way.");
                        changed();
                        close();
                    });
                }}
            >
                <label>
                    Email
                    <input type="email" name="email" required autoFocus />
                </label>
                <RoleField />
                {can.owner && <Toggle name="inbox">Can read form messages</Toggle>}
                <Problem>{error}</Problem>
            </form>
        </Dialog>
    );
}

function Person({
    person,
    close,
    changed,
}: {
    person: Data;
    close: () => void;
    changed: () => void;
}) {
    const { base, can, ask, say } = useStudio();
    const { busy, error, run } = useAction();
    const path = base + "members/" + person.staff;
    const done = (message: string) => {
        say(message);
        changed();
        close();
    };
    return (
        <Dialog
            title={person.name || person.email}
            text={person.email}
            close={close}
            foot={
                <>
                    <Button
                        kind="danger"
                        disabled={busy}
                        onClick={async () => {
                            const yes = await ask({
                                title: "Remove from the team?",
                                text: person.email + " can no longer open this brand.",
                                action: "Remove",
                                danger: true,
                            });
                            if (yes)
                                await run(async () => {
                                    await api(path, "DELETE");
                                    done("Removed from the team.");
                                });
                        }}
                    >
                        Remove
                    </Button>
                    <Button type="submit" form="k-person" kind="primary" busy={busy}>
                        Save
                    </Button>
                </>
            }
        >
            <form
                id="k-person"
                className="k-form"
                onSubmit={(event) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    void run(async () => {
                        await api(
                            path,
                            "PATCH",
                            {
                                role: form.get("role"),
                                also_editor: form.has("also_editor"),
                                integration_access: form.has("integration_access"),
                                inbox: form.has("inbox"),
                                status: form.has("suspended") ? "suspended" : "active",
                            },
                            '"v' + person.version + '"',
                        );
                        done("Access is updated.");
                    });
                }}
            >
                <RoleField value={person.role} />
                <Toggle name="also_editor" defaultChecked={person.also_editor}>
                    A publisher can also edit
                </Toggle>
                {can.owner && (
                    <>
                        <Toggle
                            name="integration_access"
                            defaultChecked={person.integration_access}
                        >
                            An administrator can manage websites and connections
                        </Toggle>
                        <Toggle name="inbox" defaultChecked={person.inbox}>
                            Can read form messages
                        </Toggle>
                    </>
                )}
                <Toggle name="suspended" defaultChecked={person.suspended}>
                    Pause access
                </Toggle>
                <Problem>{error}</Problem>
            </form>
            {can.owner && person.role === "Administrator" && !person.suspended && (
                <details>
                    <summary>Make this person the owner</summary>
                    <p>
                        All brands of this workspace move to {person.name || person.email} if they
                        accept within 24 hours. Your own access then ends.
                    </p>
                    <PasswordForm
                        action="Offer ownership"
                        send={async (password) => {
                            await api(base + "ownership", "PUT", {
                                recipient: person.staff,
                                password,
                            });
                            done("The offer is sent.");
                        }}
                    />
                </details>
            )}
        </Dialog>
    );
}

/** A step that needs the password of the person who does it. */
export function PasswordForm({
    action,
    danger,
    send,
}: {
    action: string;
    danger?: boolean;
    send: (password: string) => Promise<unknown>;
}) {
    const { busy, error, run } = useAction();
    return (
        <form
            className="k-form"
            onSubmit={(event: FormEvent<HTMLFormElement>) => {
                event.preventDefault();
                const password = String(new FormData(event.currentTarget).get("password"));
                event.currentTarget.reset();
                void run(() => send(password));
            }}
        >
            <label>
                Your password
                <input
                    type="password"
                    name="password"
                    required
                    autoComplete="current-password"
                />
            </label>
            <Problem>{error}</Problem>
            <Button type="submit" kind={danger ? "danger" : "primary"} busy={busy}>
                {action}
            </Button>
        </form>
    );
}

function Offer({ offer, changed }: { offer: Data; changed: () => void }) {
    const { base, can, zone, say } = useStudio();
    const { busy, error, run } = useAction();
    return (
        <Card
            title="Change of owner"
            text={`${offer.workspace} · open until ${showDate(offer.expires, zone)}`}
        >
            {can.owner ? (
                <>
                    <Problem>{error}</Problem>
                    <Button
                        busy={busy}
                        onClick={() =>
                            run(async () => {
                                await api(base + "ownership", "DELETE");
                                say("The offer is withdrawn.");
                                changed();
                            })
                        }
                    >
                        Withdraw the offer
                    </Button>
                </>
            ) : (
                <>
                    <p>You were asked to become the owner of every brand in this workspace.</p>
                    <PasswordForm
                        action="Accept ownership"
                        send={async (password) => {
                            await api(base + "ownership", "POST", { password });
                            location.reload();
                        }}
                    />
                </>
            )}
        </Card>
    );
}
