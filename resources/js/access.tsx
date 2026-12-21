import { useState, useEffect, type FormEvent } from "react";
import { api, type Data } from "./model";
import QRCode from "qrcode";

export function Access({
    mode,
}: {
    mode: "invite" | "setup" | "challenge" | "profile";
}) {
    const [message, say] = useState(""),
        [setup, set] = useState<Data>(),
        [codes, save] = useState<string[]>([]),
        [profile, load] = useState<Data>();
    const invite = mode === "invite",
        configuring = mode === "setup";
    const reload = () =>
        api("profile")
            .then(load)
            .catch((e) => say(String(e)));
    useEffect(() => {
        if (mode === "profile") void reload();
    }, [mode]);
    async function begin() {
        try {
            const data = await api("mfa/enroll", "POST");
            set({ ...data, qr: await QRCode.toDataURL(data.uri) });
            say("");
        } catch (e) {
            say(String(e));
        }
    }
    async function submit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const fields = Object.fromEntries(new FormData(e.currentTarget));
        try {
            if (invite) {
                await api("invitations/accept", "POST", {
                    ...fields,
                    token: location.hash.slice(1),
                });
                location.replace("/admin");
            } else if (mode === "profile") {
                await api("profile", "PATCH", {
                    ...fields,
                    reduce_motion: !!fields.reduce_motion,
                });
                location.replace("/admin");
            } else {
                const result = await api("mfa/verify", "POST", fields);
                if (result.recovery_codes.length) {
                    save(result.recovery_codes);
                    set(undefined);
                    say("");
                } else location.replace("/admin");
            }
        } catch (e) {
            say(String(e));
        }
    }
    return (
        <main className="login">
            <form onSubmit={submit}>
                <h1>
                    {invite
                        ? "Join Kemer Studio"
                        : mode === "profile"
                          ? "My account"
                          : codes.length
                            ? "Save your recovery codes"
                            : configuring
                              ? "Set up an authenticator"
                              : "Verify your sign in"}
                </h1>
                {invite ? (
                    <>
                        <p>
                            Already registered?{" "}
                            <a href="/admin" target="_blank" rel="noopener">
                                Sign in
                            </a>{" "}
                            first, then reopen your invitation. New staff should
                            choose a password of at least 14 characters.
                        </p>
                        <label>
                            Invited email
                            <input
                                name="email"
                                type="email"
                                autoComplete="email"
                                required
                            />
                        </label>
                        <label>
                            New account password
                            <input
                                name="password"
                                type="password"
                                minLength={14}
                                autoComplete="new-password"
                            />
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
                        <button>Accept invitation</button>
                    </>
                ) : mode === "profile" ? (
                    profile && (
                        <>
                            <label>
                                Display name
                                <input
                                    required
                                    name="name"
                                    defaultValue={profile.name}
                                />
                            </label>
                            <label>
                                Content language
                                <select
                                    name="language"
                                    defaultValue={
                                        profile.preferences.language ?? "en"
                                    }
                                >
                                    <option value="en">English</option>
                                    <option value="am">አማርኛ</option>
                                </select>
                            </label>
                            <label>
                                Time zone
                                <input
                                    required
                                    name="timezone"
                                    defaultValue={
                                        profile.preferences.timezone ??
                                        Intl.DateTimeFormat().resolvedOptions()
                                            .timeZone
                                    }
                                />
                            </label>
                            <label>
                                <input
                                    type="checkbox"
                                    name="reduce_motion"
                                    defaultChecked={
                                        profile.preferences.reduce_motion
                                    }
                                />{" "}
                                Reduce motion
                            </label>
                            <button>Save preferences</button>
                            {profile.enrolled ? (
                                <p>
                                    Authenticator enabled · {profile.remaining}{" "}
                                    recovery codes left
                                </p>
                            ) : (
                                <a href="/admin/enroll">Add an authenticator</a>
                            )}
                            <h2>Signed-in sessions</h2>
                            {profile.sessions.map((s: Data) => (
                                <div key={s.id}>
                                    {new Date(s.last_activity).toLocaleString()}{" "}
                                    {s.current ? (
                                        "This device"
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                api(
                                                    "sessions/" + s.id,
                                                    "DELETE",
                                                )
                                                    .then(reload)
                                                    .catch((e) =>
                                                        say(String(e)),
                                                    )
                                            }
                                        >
                                            End session
                                        </button>
                                    )}
                                </div>
                            ))}
                        </>
                    )
                ) : codes.length ? (
                    <>
                        <p>
                            Store these single-use codes somewhere safe. They
                            will only be shown once.
                        </p>
                        <ul>
                            {codes.map((c) => (
                                <li key={c}>
                                    <code>{c}</code>
                                </li>
                            ))}
                        </ul>
                        <a href="/admin">Continue to studio</a>
                    </>
                ) : (
                    <>
                        {configuring && !setup ? (
                            <>
                                <p>
                                    Staff with management or publishing access
                                    must verify each sign in. Use an
                                    authenticator app that supports six-digit
                                    codes.
                                </p>
                                <button type="button" onClick={begin}>
                                    Set up authenticator
                                </button>
                            </>
                        ) : (
                            <>
                                {setup && (
                                    <>
                                        <img
                                            width="190"
                                            alt="Scan in your authenticator"
                                            src={setup.qr}
                                        />
                                        <p>Or enter this key manually</p>
                                        <code
                                            style={{ overflowWrap: "anywhere" }}
                                        >
                                            {setup.secret}
                                        </code>
                                    </>
                                )}
                                <label>
                                    {setup
                                        ? "Authenticator code"
                                        : "Authenticator or recovery code"}
                                    <input
                                        name="code"
                                        autoComplete="one-time-code"
                                        required
                                        maxLength={64}
                                    />
                                </label>
                                <button>Verify</button>
                                {setup && (
                                    <button type="button" onClick={begin}>
                                        Restart setup
                                    </button>
                                )}
                            </>
                        )}
                    </>
                )}
                {message && <p role="alert">{message}</p>}
                {!invite &&
                    !codes.length &&
                    (mode === "profile" ||
                    location.pathname === "/admin/enroll" ? (
                        <a href="/admin">Back to studio</a>
                    ) : (
                        <button
                            type="button"
                            onClick={() =>
                                api("session", "DELETE").then(() =>
                                    location.replace("/admin"),
                                )
                            }
                        >
                            Sign out
                        </button>
                    ))}
            </form>
        </main>
    );
}
