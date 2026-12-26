import { useState, useEffect, type FormEvent } from "react";
import { api, type Data } from "./model";
import QRCode from "qrcode";
import { StudioWordmark } from "./studio-shell";
import { accountUrl, forgetAccount } from "./account-context";

export function Access({
    mode,
}: {
    mode: "invite" | "setup" | "challenge" | "profile" | "replace";
}) {
    const [message, say] = useState(""),
        [setup, set] = useState<Data>(),
        [codes, save] = useState<string[]>([]),
        [profile, load] = useState<Data>();
    const invite = mode === "invite",
        replacing = mode === "replace",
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
                location.replace(accountUrl("/admin"));
            } else if (mode === "profile") {
                await api("profile", "PATCH", {
                    ...fields,
                    reduce_motion: !!fields.reduce_motion,
                });
                location.replace(accountUrl("/admin"));
            } else {
                if (replacing && !setup) {
                    const result = await api("mfa/replacement", "POST", fields);
                    set({ ...result, qr: await QRCode.toDataURL(result.uri) });
                    say("");
                    return;
                }
                const result = replacing
                    ? await api("mfa/replacement", "PUT", fields)
                    : await api("mfa/verify", "POST", fields);
                if (result.recovery_codes.length) {
                    save(result.recovery_codes);
                    set(undefined);
                    say("");
                } else
                    location.replace(
                        accountUrl(
                            location.pathname.startsWith("/admin/brands/")
                                ? location.pathname
                                : "/admin",
                        ),
                    );
            }
        } catch (e) {
            say(String(e));
        }
    }
    return (
        <main className="login studio-auth-layout">
            <section className="studio-auth-story" aria-label="Kemer Studio">
                <StudioWordmark />
                <div className="studio-auth-art">
                    <img src="/design-presets/stadium.webp" alt="" />
                    <div>
                        <strong>Your workspace, protected.</strong>
                        <small>Every brand. Every page.</small>
                    </div>
                </div>
                <p className="studio-eyebrow">YOUR CREATIVE WORKSPACE</p>
                <h2>
                    Everything in place.
                    <br />A clear way forward.
                </h2>
                <p>Manage your account and return to creating.</p>
            </section>
            <section className="studio-auth-content">
                <form onSubmit={submit}>
                    <StudioWordmark />
                    <h1>
                        {invite
                            ? "Join Kemer Studio"
                            : mode === "profile"
                              ? "My account"
                              : codes.length
                                ? "Save your recovery codes"
                                : replacing
                                  ? "Replace your authenticator"
                                  : configuring
                                    ? "Set up an authenticator"
                                    : "Verify your sign in"}
                    </h1>
                    {invite ? (
                        <>
                            <p>
                                Already registered?{" "}
                                <a
                                    href={accountUrl("/admin")}
                                    target="_blank"
                                    rel="noopener"
                                >
                                    Sign in
                                </a>{" "}
                                first, then reopen your invitation. New staff
                                should choose a password of at least 14
                                characters.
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
                                {profile.paused ? (
                                    <p>
                                        Authenticator checks are temporarily
                                        paused. Sign in with your password.
                                    </p>
                                ) : profile.enrolled ? (
                                    <p>
                                        Authenticator enabled ·{" "}
                                        {profile.remaining} recovery codes left{" "}
                                        <br />
                                        <a
                                            href={accountUrl(
                                                "/admin/replace-authenticator",
                                            )}
                                        >
                                            Replace authenticator
                                        </a>
                                    </p>
                                ) : (
                                    <a href={accountUrl("/admin/enroll")}>
                                        Add an authenticator
                                    </a>
                                )}
                                <h2>Signed-in sessions</h2>
                                {profile.sessions.map((s: Data) => (
                                    <div key={s.id}>
                                        {new Date(
                                            s.last_activity,
                                        ).toLocaleString()}{" "}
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
                                Store these single-use codes somewhere safe.
                                They will only be shown once.
                            </p>
                            <ul>
                                {codes.map((c) => (
                                    <li key={c}>
                                        <code>{c}</code>
                                    </li>
                                ))}
                            </ul>
                            <a
                                href={accountUrl(
                                    location.pathname.startsWith(
                                        "/admin/brands/",
                                    )
                                        ? location.pathname
                                        : "/admin",
                                )}
                            >
                                Continue to studio
                            </a>
                        </>
                    ) : (
                        <>
                            {configuring && !setup ? (
                                <>
                                    <p>
                                        Staff with management or publishing
                                        access must verify each sign in. Use an
                                        authenticator app that supports
                                        six-digit codes.
                                    </p>
                                    <button type="button" onClick={begin}>
                                        Set up authenticator
                                    </button>
                                </>
                            ) : (
                                <>
                                    {replacing && !setup && (
                                        <>
                                            <p>
                                                Confirm your password and a
                                                fresh code. Your current
                                                authenticator stays active until
                                                you verify the replacement. A
                                                recovery code used here is
                                                consumed immediately.
                                            </p>
                                            <label>
                                                Current password
                                                <input
                                                    name="password"
                                                    type="password"
                                                    autoComplete="current-password"
                                                    required
                                                />
                                            </label>
                                        </>
                                    )}
                                    {replacing && setup && (
                                        <p>
                                            Scan the new key and confirm it
                                            within ten minutes. Verification
                                            signs out other devices and replaces
                                            all old recovery codes.
                                        </p>
                                    )}
                                    {setup && (
                                        <>
                                            <img
                                                width="190"
                                                alt="Scan in your authenticator"
                                                src={setup.qr}
                                            />
                                            <p>Or enter this key manually</p>
                                            <code
                                                style={{
                                                    overflowWrap: "anywhere",
                                                }}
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
                                            key={setup ? "new" : "current"}
                                            name="code"
                                            autoComplete="one-time-code"
                                            required
                                            maxLength={64}
                                        />
                                    </label>
                                    <button>
                                        {replacing && !setup
                                            ? "Confirm identity"
                                            : "Verify"}
                                    </button>
                                    {setup && !replacing && (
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
                        replacing ||
                        location.pathname === "/admin/enroll" ? (
                            <a href={accountUrl("/admin")}>Back to studio</a>
                        ) : (
                            <button
                                type="button"
                                onClick={() =>
                                    api("session", "DELETE").then(() => {
                                        forgetAccount();
                                        location.replace(
                                            accountUrl("/admin/login"),
                                        );
                                    })
                                }
                            >
                                Sign out
                            </button>
                        ))}
                </form>
            </section>
        </main>
    );
}
