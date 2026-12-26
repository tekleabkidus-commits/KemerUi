import { useEffect, useRef, useState } from "react";
import { ChevronDown, LogOut, Plus, UserRoundCheck, Users } from "lucide-react";
import {
    accountSlot,
    addAccount,
    navigateAccount,
    savedAccounts,
    type SavedAccount,
} from "./account-context";

export function AccountSwitcher({
    current,
    logout,
    login = false,
}: {
    current?: { id: string | number; name?: string; email?: string };
    logout?: () => void;
    login?: boolean;
}) {
    const [accounts, setAccounts] = useState<SavedAccount[]>(savedAccounts);
    const menu = useRef<HTMLDetailsElement>(null);
    useEffect(() => {
        const refresh = () => setAccounts(savedAccounts());
        window.addEventListener("studio:accounts", refresh);
        window.addEventListener("storage", refresh);
        return () => {
            window.removeEventListener("studio:accounts", refresh);
            window.removeEventListener("storage", refresh);
        };
    }, []);
    useEffect(() => {
        const close = (event: PointerEvent) => {
            if (menu.current && !menu.current.contains(event.target as Node))
                menu.current.open = false;
        };
        document.addEventListener("pointerdown", close);
        return () => document.removeEventListener("pointerdown", close);
    }, []);
    const other = accounts.filter((item) => item.slot !== accountSlot());
    return (
        <details
            ref={menu}
            onKeyDown={(event) => {
                if (event.key !== "Escape" || !menu.current?.open) return;
                event.stopPropagation();
                menu.current.open = false;
                menu.current.querySelector<HTMLElement>("summary")?.focus();
            }}
            className={"studio-account-switcher" + (login ? " on-login" : "")}
        >
            <summary aria-label="Switch account">
                <Users size={16} />
                <span>Switch account</span>
                <ChevronDown size={14} />
            </summary>
            <div className="studio-account-menu">
                <strong className="studio-account-menu-title">
                    Accounts on this browser
                </strong>
                {current && (
                    <div className="studio-account-current" aria-current="true">
                        <UserRoundCheck size={18} />
                        <span>
                            <strong>{current.name || current.email}</strong>
                            <small>{current.email} · This tab</small>
                        </span>
                    </div>
                )}
                {other.map((item) => (
                    <button
                        type="button"
                        key={item.slot || "default"}
                        onClick={() => navigateAccount(item.slot)}
                        aria-label={"Switch to " + (item.email || item.name)}
                    >
                        <span
                            className="studio-account-initial"
                            aria-hidden="true"
                        >
                            {(item.name || item.email || "S")
                                .slice(0, 1)
                                .toUpperCase()}
                        </span>
                        <span>
                            <strong>{item.name || item.email}</strong>
                            <small>{item.email}</small>
                        </span>
                    </button>
                ))}
                {!other.length && (
                    <p>No other accounts saved on this browser.</p>
                )}
                <button type="button" onClick={addAccount}>
                    <Plus size={17} />
                    <span>Add another account</span>
                </button>
                {logout && (
                    <button type="button" onClick={logout}>
                        <LogOut size={17} />
                        <span>Sign out of this account</span>
                    </button>
                )}
                <small className="studio-account-menu-note">
                    Each tab keeps its own account. Other accounts stay signed
                    in.
                </small>
            </div>
        </details>
    );
}
