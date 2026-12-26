import { Laptop } from "lucide-react";
import { accountUrl } from "../account-context";
import { api, type Data } from "../model";
import { ago } from "../zone";
import { zones } from "./brands";
import { useStudio } from "./context";
import { useAction, useQuery } from "./hooks";
import { Button, Card, Loading, Pill, Problem, Toggle } from "./ui";

const notices = [
    ["publication", "Publishing", "Finished and planned publishing"],
    ["review", "Waiting changes", "Pages with changes that are not live"],
    ["failure", "Problems", "Files that did not finish"],
    ["inbox", "Messages", "New answers from your forms"],
] as const;

export function Account() {
    const { session, refreshSession, say } = useStudio();
    const profile = useQuery("/profile");
    const { busy, error, run } = useAction();
    const user = profile.data;
    if (!user) return profile.error ? <Problem>{profile.error}</Problem> : <Loading />;
    const preferences: Data = user.preferences || {};
    const save = (form: FormData) =>
        run(async () => {
            profile.setData(
                await api("/profile", "PATCH", {
                    name: form.get("name"),
                    timezone: form.get("timezone"),
                    reduce_motion: form.has("reduce_motion"),
                    compact: form.has("compact"),
                    notifications: Object.fromEntries(
                        notices.map(([key]) => [key, form.has(key)]),
                    ),
                }),
            );
            await refreshSession();
            say("Saved.");
        });
    return (
        <>
            <Card title="My account" text={session.user.email}>
                <form
                    className="k-form"
                    onSubmit={(event) => {
                        event.preventDefault();
                        void save(new FormData(event.currentTarget));
                    }}
                >
                    <label>
                        Name
                        <input name="name" required maxLength={120} defaultValue={user.name} />
                    </label>
                    <label>
                        Time zone
                        <select name="timezone" defaultValue={preferences.timezone}>
                            {zones(preferences.timezone).map((zone) => (
                                <option key={zone} value={zone}>
                                    {zone.replace(/_/g, " ")}
                                </option>
                            ))}
                        </select>
                    </label>
                    <Toggle name="reduce_motion" defaultChecked={preferences.reduce_motion}>
                        Less motion in the Studio
                    </Toggle>
                    <Toggle name="compact" defaultChecked={preferences.compact}>
                        Smaller lists and buttons
                    </Toggle>
                    <fieldset>
                        <legend>Show in Updates</legend>
                        {notices.map(([key, name, note]) => (
                            <Toggle
                                key={key}
                                name={key}
                                note={note}
                                defaultChecked={preferences.notifications?.[key] !== false}
                            >
                                {name}
                            </Toggle>
                        ))}
                    </fieldset>
                    <Problem>{error}</Problem>
                    <Button type="submit" kind="primary" busy={busy}>
                        Save
                    </Button>
                </form>
            </Card>
            <Card title="Sign in">
                <p>
                    {user.paused
                        ? "You sign in with your email and password."
                        : user.enrolled
                          ? "You sign in with an authenticator code. " +
                            user.remaining +
                            " recovery codes are left."
                          : "Add an authenticator to protect your account."}
                </p>
                <div className="k-inline">
                    {!user.paused && (
                        <a
                            className="k-btn"
                            href={accountUrl(
                                user.enrolled
                                    ? "/admin/replace-authenticator"
                                    : "/admin/enroll",
                            )}
                        >
                            {user.enrolled ? "Replace authenticator" : "Set up authenticator"}
                        </a>
                    )}
                    <a className="k-btn" href={accountUrl("/admin/login?recover=1")}>
                        Change password by email
                    </a>
                </div>
            </Card>
            <Card title="Signed-in devices">
                {user.sessions.map((device: Data) => (
                    <div className="k-row" key={device.id}>
                        <Laptop size={16} />
                        <span>
                            <strong>{device.current ? "This device" : "Another device"}</strong>
                            <small>
                                Active {ago(device.last_activity, preferences.timezone)}
                            </small>
                        </span>
                        {device.current ? (
                            <Pill tone="live">Now</Pill>
                        ) : (
                            <Button
                                disabled={busy}
                                onClick={() =>
                                    run(async () => {
                                        await api("/sessions/" + device.id, "DELETE");
                                        say("That device is signed out.");
                                        profile.reload();
                                    })
                                }
                            >
                                Sign out
                            </Button>
                        )}
                    </div>
                ))}
            </Card>
        </>
    );
}
