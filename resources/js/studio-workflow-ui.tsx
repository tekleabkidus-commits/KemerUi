import { useEffect, useRef, useState, type ReactNode } from "react";
import {
    X,
    ArrowRight,
    Check,
    Copy,
    ChevronLeft,
    ChevronRight,
} from "lucide-react";
import type { Data } from "./model";

export function WorkflowHeading({
    eyebrow,
    title,
    text,
    children,
}: {
    eyebrow: string;
    title: string;
    text: string;
    children?: ReactNode;
}) {
    return (
        <header className="studio-page-heading">
            <div>
                <span className="studio-eyebrow">{eyebrow}</span>
                <h1>{title}</h1>
                <p>{text}</p>
            </div>
            {children && <div className="sw-actions">{children}</div>}
        </header>
    );
}
export function Panel({
    title,
    children,
    actions,
}: {
    title?: string;
    children: ReactNode;
    actions?: ReactNode;
}) {
    return (
        <section className="sw-panel">
            {title && (
                <header>
                    <h2>{title}</h2>
                    {actions}
                </header>
            )}
            <div className="sw-panel-body">{children}</div>
        </section>
    );
}
export function WorkflowTabs({
    items,
    active,
    set,
}: {
    items: [string, string][];
    active: string;
    set: (id: string) => void;
}) {
    return (
        <nav className="sw-tabs" aria-label="Screen sections">
            {items.map(([id, name]) => (
                <button
                    type="button"
                    key={id}
                    className={id === active ? "active" : ""}
                    aria-pressed={id === active}
                    onClick={() => set(id)}
                >
                    {name}
                </button>
            ))}
        </nav>
    );
}
export function Notice({
    error,
    message,
}: {
    error?: string;
    message?: string;
}) {
    return (
        <>
            {error && (
                <div className="sw-notice error" role="alert">
                    {error}
                </div>
            )}
            {message && (
                <div className="sw-notice success" role="status">
                    <Check size={16} />
                    {message}
                </div>
            )}
        </>
    );
}
export function Loading({
    loading,
    error,
}: {
    loading?: boolean;
    error?: string;
}) {
    return (
        <>
            {loading && (
                <p className="sw-loading" role="status">
                    Loading your workspace…
                </p>
            )}
            <Notice error={error} />
        </>
    );
}
export function Empty({
    title,
    text,
    children,
}: {
    title: string;
    text: string;
    children?: ReactNode;
}) {
    return (
        <div className="sw-empty">
            <h3>{title}</h3>
            <p>{text}</p>
            {children}
        </div>
    );
}
export function Drawer({
    title,
    subtitle,
    close,
    children,
}: {
    title: string;
    subtitle?: string;
    close: () => void;
    children: ReactNode;
}) {
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const dialog = ref.current;
        dialog?.showModal();
        return () => dialog?.close();
    }, []);
    return (
        <dialog
            ref={ref}
            className="sw-dialog"
            aria-label={title}
            onCancel={(event) => {
                event.preventDefault();
                close();
            }}
        >
            <header>
                <div>
                    <h2>{title}</h2>
                    {subtitle && <p>{subtitle}</p>}
                </div>
                <button type="button" aria-label="Close panel" onClick={close}>
                    <X size={18} />
                </button>
            </header>
            <div className="sw-dialog-body">{children}</div>
        </dialog>
    );
}
export function WorkflowPager({
    data,
    set,
}: {
    data: Data | null;
    set: (page: number) => void;
}) {
    if (!data || data.pages < 2) return null;
    return (
        <div className="sw-pager">
            <span>
                {data.total} results · Page {data.page} of {data.pages}
            </span>
            <button
                disabled={data.page <= 1}
                onClick={() => set(data.page - 1)}
            >
                <ChevronLeft size={14} />
                Previous
            </button>
            <button
                disabled={data.page >= data.pages}
                onClick={() => set(data.page + 1)}
            >
                Next
                <ChevronRight size={14} />
            </button>
        </div>
    );
}
export function CopyValue({
    value,
    label = "Copy",
    multiline = false,
}: {
    value: string;
    label?: string;
    multiline?: boolean;
}) {
    const [message, setMessage] = useState("");
    const input = useRef<HTMLTextAreaElement>(null);
    return (
        <div className="sw-copy">
            <textarea
                aria-label={label + " value"}
                ref={input}
                readOnly
                rows={multiline ? 5 : 2}
                value={value}
            />
            <button
                type="button"
                onClick={async () => {
                    try {
                        await navigator.clipboard.writeText(value);
                        setMessage("Copied");
                    } catch {
                        input.current?.select();
                        setMessage("Select and copy the text above.");
                    }
                }}
            >
                <Copy size={14} />
                {label}
            </button>
            <small role="status">{message}</small>
        </div>
    );
}
export function Jump({
    go,
    kind,
    children,
}: {
    go: (kind: string) => void;
    kind: string;
    children: ReactNode;
}) {
    return (
        <button type="button" onClick={() => go(kind)}>
            {children}
            <ArrowRight size={14} />
        </button>
    );
}
