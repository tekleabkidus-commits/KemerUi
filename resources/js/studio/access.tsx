import { useState, type FormEvent } from "react";
import QRCode from "qrcode";
import { accountUrl } from "../account-context";
import { api, type Data } from "../model";
import { destination, Door, signOut } from "./auth";
import { useAction } from "./hooks";
import { Button, Problem } from "./ui";

export function Invitation() {
    const { busy, error, run } = useAction();
    return (
        <Door
            title="Join the Studio"
            text={
                <>
                    Already have an account?{" "}
                    <a href={accountUrl("/admin")} target="_blank" rel="noopener">
                        Sign in
                    </a>{" "}
                    first, then open your invitation again.
                </>
            }
        >
            <form
                className="k-form"
                onSubmit={(event) => {
                    event.preventDefault();
                    const fields = Object.fromEntries(new FormData(event.currentTarget));
                    void run(async () => {
                        await api("invitations/accept", "POST", {
                            ...fields,
                            token: location.hash.slice(1),
                        });
                        location.replace(accountUrl("/admin"));
                    });
                }}
            >
                <label>
                    Invited email
                    <input name="email" type="email" autoComplete="email" required />
                </label>
                <label>
                    New password
                    <input
                        name="password"
                        type="password"
                        minLength={14}
                        autoComplete="new-password"
                    />
                    <small>At least 14 characters. Leave empty if you are signed in.</small>
                </label>
                <label>
                    Repeat password
                    <input
                        name="password_confirmation"
                        type="password"
                        minLength={14}
                        autoComplete="new-password"
                    />
                </label>
                <Problem>{error}</Problem>
                <Button type="submit" kind="primary" busy={busy}>
                    Accept invitation
                </Button>
            </form>
        </Door>
    );
}

/** Set up, check or replace the authenticator app of an account. */
export function Authenticator({ mode }: { mode: "setup" | "challenge" | "replace" }) {
    const { busy, error, run } = useAction();
    const [setup, setSetup] = useState<Data | null>(null);
    const [codes, setCodes] = useState<string[]>([]);
    const replacing = mode === "replace";
    const show = async (data: Data) =>
        setSetup({ ...data, qr: await QRCode.toDataURL(data.uri) });
    const begin = () => run(async () => show(await api("mfa/enroll", "POST")));
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        void run(async () => {
            if (replacing && !setup) return show(await api("mfa/replacement", "POST", fields));
            const result = replacing
                ? await api("mfa/replacement", "PUT", fields)
                : await api("mfa/verify", "POST", fields);
            if (result.recovery_codes.length) {
                setCodes(result.recovery_codes);
                setSetup(null);
            } else location.replace(destination());
        });
    }
    if (codes.length)
        return (
            <Door
                title="Save your recovery codes"
                text="Keep these single-use codes somewhere safe. They are shown only once."
            >
                <ul className="k-codes">
                    {codes.map((code) => (
                        <li key={code}>
                            <code>{code}</code>
                        </li>
                    ))}
                </ul>
                <a className="k-btn primary" href={destination()}>
                    Continue to the Studio
                </a>
            </Door>
        );
    const starting = mode === "setup" && !setup;
    return (
        <Door
            title={
                replacing
                    ? "Replace your authenticator"
                    : mode === "setup"
                      ? "Set up an authenticator"
                      : "Verify your sign in"
            }
            text={
                starting
                    ? "Use an authenticator app that shows six-digit codes."
                    : replacing && !setup
                      ? "Confirm your password and a fresh code. Your current authenticator keeps working until the new one is verified. A recovery code used here is spent."
                      : replacing
                        ? "Scan the new key and confirm it within ten minutes. This signs out other devices and replaces your old recovery codes."
                        : undefined
            }
        >
            <form className="k-form" onSubmit={submit}>
                {starting ? (
                    <Button kind="primary" busy={busy} onClick={begin}>
                        Set up authenticator
                    </Button>
                ) : (
                    <>
                        {replacing && !setup && (
                            <label>
                                Current password
                                <input
                                    name="password"
                                    type="password"
                                    autoComplete="current-password"
                                    required
                                />
                            </label>
                        )}
                        {setup && (
                            <div className="k-qr">
                                <img width="190" alt="Scan in your authenticator" src={setup.qr} />
                                <p>Or type this key:</p>
                                <code>{setup.secret}</code>
                            </div>
                        )}
                        <label>
                            {setup ? "Authenticator code" : "Authenticator or recovery code"}
                            <input
                                key={setup ? "new" : "current"}
                                name="code"
                                autoComplete="one-time-code"
                                required
                                maxLength={64}
                            />
                        </label>
                        <Button type="submit" kind="primary" busy={busy}>
                            {replacing && !setup ? "Confirm identity" : "Verify"}
                        </Button>
                        {setup && !replacing && <Button onClick={begin}>Restart setup</Button>}
                    </>
                )}
                <Problem>{error}</Problem>
                {replacing || location.pathname === "/admin/enroll" ? (
                    <a className="k-link" href={accountUrl("/admin")}>
                        Back to the Studio
                    </a>
                ) : (
                    <button type="button" className="k-link" onClick={signOut}>
                        Sign out
                    </button>
                )}
            </form>
        </Door>
    );
}
