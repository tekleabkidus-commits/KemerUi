import { useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import {
    accountSlot,
    accountUrl,
    forgetAccount,
    navigateAccount,
    savedAccounts,
} from "../account-context";
import { api } from "../model";
import { mayLeave } from "./hooks";
import { Button, Problem } from "./ui";

export function Mark() {
    return (
        <span className="k-mark">
            <i aria-hidden="true" />
            Kemer Studio
        </span>
    );
}

export function signOut() {
    if (!mayLeave(signOut)) return;
    void api("session", "DELETE").finally(() => {
        forgetAccount();
        location.href = accountUrl("/admin/login");
    });
}

/** The frame around every screen that is shown before the Studio opens. */
export function Door({
    title,
    text,
    children,
}: {
    title: string;
    text?: ReactNode;
    children: ReactNode;
}) {
    return (
        <main className="k-door">
            <aside aria-hidden="true">
                <img src="/design-presets/stadium.webp" alt="" />
                <p>
                    Build a page.
                    <br />
                    Press publish.
                    <br />
                    Paste one line.
                </p>
            </aside>
            <section>
                <Mark />
                <div className="k-door-card">
                    <h1>{title}</h1>
                    {text && <p>{text}</p>}
                    {children}
                </div>
            </section>
        </main>
    );
}

/** Where to go after signing in: the brand link that was asked for, or the start. */
export const destination = () =>
    accountUrl(location.pathname.startsWith("/admin/brands/") ? location.pathname : "/admin");

export function SignIn() {
    const token = location.pathname.split("/admin/reset/")[1];
    const query = new URLSearchParams(location.search);
    const [recover, setRecover] = useState(!!token || query.get("recover") === "1");
    const [message, say] = useState("");
    const [sent, setSent] = useState("");
    const [busy, setBusy] = useState(false);
    const others = savedAccounts().filter((item) => item.slot !== accountSlot());
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        setBusy(true);
        say("");
        setSent("");
        try {
            const result = await api(recover ? "recovery" : "session", "POST", {
                ...fields,
                token,
            });
            if (!recover) location.href = destination();
            else if (token) location.href = accountUrl("/admin/login");
            else setSent(result.message);
        } catch (error) {
            say((error as Error).message);
        } finally {
            setBusy(false);
        }
    }
    return (
        <Door
            title={!recover ? "Welcome back" : token ? "Choose a new password" : "Recover access"}
            text={
                !recover
                    ? "Sign in to your Studio."
                    : token
                      ? "Use the email address of your account."
                      : "We will email you a link to choose a new password."
            }
        >
            <form className="k-form" onSubmit={submit} aria-busy={busy}>
                <label>
                    Email address
                    <input
                        required
                        type="email"
                        name="email"
                        autoComplete="email"
                        defaultValue={
                            query.get("email") ||
                            savedAccounts().find((item) => item.slot === accountSlot())?.email ||
                            ""
                        }
                    />
                </label>
                {(!recover || token) && (
                    <label>
                        Password
                        <input
                            required
                            name="password"
                            type="password"
                            autoComplete={token ? "new-password" : "current-password"}
                        />
                    </label>
                )}
                {token && (
                    <label>
                        Repeat password
                        <input
                            required
                            type="password"
                            autoComplete="new-password"
                            name="password_confirmation"
                        />
                    </label>
                )}
                <Problem>{message}</Problem>
                {sent && <p role="status">{sent}</p>}
                <Button type="submit" kind="primary" busy={busy} icon={ArrowRight}>
                    {!recover ? "Sign in" : token ? "Save password" : "Send recovery link"}
                </Button>
                <button
                    type="button"
                    className="k-link"
                    onClick={() => {
                        if (token) location.href = accountUrl("/admin");
                        setRecover(!recover);
                        say("");
                        setSent("");
                    }}
                >
                    {recover ? "Back to sign in" : "Forgot your password?"}
                </button>
            </form>
            {others.length > 0 && (
                <div className="k-others">
                    <h2>Or continue as</h2>
                    {others.map((item) => (
                        <button
                            type="button"
                            className="k-row"
                            key={item.slot}
                            aria-label={"Switch to " + (item.email || item.name)}
                            onClick={() => navigateAccount(item.slot)}
                        >
                            <span>
                                <strong>{item.name || item.email}</strong>
                                <small>{item.email}</small>
                            </span>
                        </button>
                    ))}
                </div>
            )}
        </Door>
    );
}
