import { Children, useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import {
    Check,
    ChevronLeft,
    ChevronRight,
    Copy,
    LoaderCircle,
    Search as SearchIcon,
    TriangleAlert,
    X,
} from "lucide-react";
import type { Data } from "../model";

export type Icon = React.ComponentType<{ size?: number | string; className?: string }>;

export function Button({
    icon: Glyph,
    kind = "",
    busy,
    children,
    ...rest
}: ComponentProps<"button"> & {
    icon?: Icon;
    kind?: "" | "primary" | "go" | "ghost" | "danger";
    busy?: boolean;
}) {
    return (
        <button
            type="button"
            {...rest}
            disabled={rest.disabled || busy}
            className={["k-btn", kind, rest.className].filter(Boolean).join(" ")}
        >
            {busy ? <LoaderCircle size={16} className="k-spin" /> : Glyph && <Glyph size={16} />}
            {children != null && <span>{children}</span>}
        </button>
    );
}

export function IconButton({
    icon: Glyph,
    label,
    ...rest
}: ComponentProps<"button"> & { icon: Icon; label: string }) {
    return (
        <button
            type="button"
            title={label}
            aria-label={label}
            {...rest}
            className={["k-icon", rest.className].filter(Boolean).join(" ")}
        >
            <Glyph size={17} />
        </button>
    );
}

/** One modal for the whole Studio. Escape and the close button behave the same. */
export function Dialog({
    title,
    text,
    close,
    size = "",
    foot,
    children,
}: {
    title: string;
    text?: ReactNode;
    close: () => void;
    size?: "" | "wide" | "full" | "side";
    foot?: ReactNode;
    children?: ReactNode;
}) {
    const ref = useRef<HTMLDialogElement>(null);
    const id = useId();
    useEffect(() => {
        const opener = document.activeElement as HTMLElement | null;
        const dialog = ref.current!;
        if (!dialog.open) dialog.showModal();
        return () => {
            dialog.close();
            if (opener?.isConnected) opener.focus();
        };
    }, []);
    return (
        <dialog
            ref={ref}
            className={"k-dialog " + size}
            aria-labelledby={id}
            onCancel={(event) => {
                // A file field inside the dialog also sends cancel.
                if (event.target !== ref.current) return;
                event.preventDefault();
                close();
            }}
            onMouseDown={(event) => event.target === ref.current && close()}
        >
            <div className="k-dialog-body">
                <header>
                    <div>
                        <h2 id={id}>{title}</h2>
                        {text && <p>{text}</p>}
                    </div>
                    <IconButton icon={X} label="Close" onClick={close} />
                </header>
                <div className="k-dialog-main">{children}</div>
                {foot && <footer>{foot}</footer>}
            </div>
        </dialog>
    );
}

/** A small menu under a button. It closes on a choice, on Escape and on a click elsewhere. */
export function Menu({
    label,
    trigger,
    className = "",
    children,
}: {
    label: string;
    trigger: ReactNode;
    className?: string;
    children: ReactNode;
}) {
    const ref = useRef<HTMLDetailsElement>(null);
    const [open, setOpen] = useState(false);
    useEffect(() => {
        if (!open) return;
        const outside = (event: Event) => {
            if (!ref.current?.contains(event.target as Node)) setOpen(false);
        };
        document.addEventListener("pointerdown", outside);
        return () => document.removeEventListener("pointerdown", outside);
    }, [open]);
    return (
        <details
            ref={ref}
            open={open}
            className={"k-menu " + className}
            onKeyDown={(event) => {
                if (!open) return;
                if (event.key === "Escape") {
                    event.stopPropagation();
                    setOpen(false);
                    ref.current?.querySelector("summary")?.focus();
                }
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                    const items = [
                        ...ref.current!.querySelectorAll<HTMLElement>(
                            ".k-menu-list button:not(:disabled), .k-menu-list a",
                        ),
                    ];
                    if (!items.length) return;
                    event.preventDefault();
                    const at = items.indexOf(document.activeElement as HTMLElement);
                    const step = event.key === "ArrowDown" ? 1 : -1;
                    items[(at + step + items.length) % items.length].focus();
                }
            }}
        >
            <summary
                aria-label={label}
                title={label}
                onClick={(event) => {
                    event.preventDefault();
                    setOpen(!open);
                }}
            >
                {trigger}
            </summary>
            {open && (
                <div
                    className="k-menu-list"
                    onClick={(event) => {
                        if ((event.target as HTMLElement).closest("button,a")) setOpen(false);
                    }}
                >
                    {children}
                </div>
            )}
        </details>
    );
}

export function MenuItem({
    icon: Glyph,
    danger,
    note,
    children,
    ...rest
}: ComponentProps<"button"> & { icon?: Icon; danger?: boolean; note?: ReactNode }) {
    return (
        <button type="button" {...rest} className={danger ? "danger" : undefined}>
            {Glyph && <Glyph size={16} />}
            <span>
                {children}
                {note && <small>{note}</small>}
            </span>
        </button>
    );
}

export function Tabs<T extends string>({
    items,
    active,
    set,
    label,
}: {
    items: (readonly [T, string, (string | number)?])[];
    active: T;
    set: (key: T) => void;
    label: string;
}) {
    const root = useRef<HTMLDivElement>(null);
    return (
        <div
            ref={root}
            className="k-tabs"
            role="tablist"
            aria-label={label}
            onKeyDown={(event) => {
                const at = items.findIndex(([key]) => key === active);
                const to = {
                    ArrowLeft: at - 1,
                    ArrowRight: at + 1,
                    Home: 0,
                    End: items.length - 1,
                }[event.key];
                if (to === undefined) return;
                event.preventDefault();
                const next = (to + items.length) % items.length;
                set(items[next][0]);
                root.current?.querySelectorAll<HTMLElement>("[role=tab]")[next]?.focus();
            }}
        >
            {items.map(([key, name, count]) => (
                <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={key === active}
                    tabIndex={key === active ? 0 : -1}
                    onClick={() => set(key)}
                >
                    {name}
                    {!!count && <em>{count}</em>}
                </button>
            ))}
        </div>
    );
}

export function Search({
    value,
    set,
    label,
    ...rest
}: Omit<ComponentProps<"input">, "value"> & {
    value: string;
    set: (value: string) => void;
    label: string;
}) {
    return (
        <label className="k-search">
            <SearchIcon size={16} />
            <input
                type="search"
                maxLength={200}
                aria-label={label}
                placeholder={label}
                {...rest}
                value={value}
                onChange={(event) => set(event.target.value)}
            />
        </label>
    );
}

export function Pager({ data, turn }: { data: Data | null; turn: (page: number) => void }) {
    if (!data || data.pages < 2) return null;
    return (
        <nav className="k-pager" aria-label="Pages of results">
            <IconButton
                icon={ChevronLeft}
                label="Previous"
                disabled={data.page <= 1}
                onClick={() => turn(data.page - 1)}
            />
            <span>
                {data.page} of {data.pages}
            </span>
            <IconButton
                icon={ChevronRight}
                label="Next"
                disabled={data.page >= data.pages}
                onClick={() => turn(data.page + 1)}
            />
        </nav>
    );
}

export function Pill({ tone = "", children }: { tone?: string; children: ReactNode }) {
    return <span className={"k-pill " + tone}>{children}</span>;
}

export function Problem({ children }: { children?: ReactNode }) {
    if (!Children.toArray(children).some((child) => child !== "")) return null;
    return (
        <div className="k-problem" role="alert">
            <TriangleAlert size={16} />
            <div>{children}</div>
        </div>
    );
}

export function Loading({ what = "Loading…" }: { what?: string }) {
    return (
        <p className="k-loading" role="status">
            <LoaderCircle size={18} className="k-spin" /> {what}
        </p>
    );
}

export function Empty({
    icon: Glyph,
    title,
    children,
}: {
    icon?: Icon;
    title: string;
    children?: ReactNode;
}) {
    return (
        <div className="k-empty">
            {Glyph && <Glyph size={28} />}
            <h2>{title}</h2>
            <div>{children}</div>
        </div>
    );
}

/** Heading of a place, with its main action on the right. */
export function Head({
    title,
    text,
    children,
}: {
    title: string;
    text?: ReactNode;
    children?: ReactNode;
}) {
    return (
        <header className="k-head">
            <div>
                <h1>{title}</h1>
                {text && <p>{text}</p>}
            </div>
            {children && <div className="k-head-actions">{children}</div>}
        </header>
    );
}

export function Card({
    title,
    text,
    action,
    children,
}: {
    title?: string;
    text?: ReactNode;
    action?: ReactNode;
    children?: ReactNode;
}) {
    return (
        <section className="k-card">
            {(title || action) && (
                <header>
                    <div>
                        {title && <h2>{title}</h2>}
                        {text && <p>{text}</p>}
                    </div>
                    {action}
                </header>
            )}
            {children}
        </section>
    );
}

async function toClipboard(value: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(value);
        return true;
    } catch {
        // Browsers without clipboard access still allow copying a selection.
        const field = document.createElement("textarea");
        field.value = value;
        field.style.cssText = "position:fixed;opacity:0";
        (document.querySelector("dialog[open]") ?? document.body).append(field);
        field.select();
        const copied = document.execCommand("copy");
        field.remove();
        return copied;
    }
}

export function CopyButton({
    value,
    children = "Copy",
    done = "Copied",
    ...rest
}: Omit<ComponentProps<typeof Button>, "value"> & { value: string; done?: string }) {
    const [state, setState] = useState<"" | "done" | "failed">("");
    useEffect(() => {
        if (!state) return;
        const timer = setTimeout(() => setState(""), 2200);
        return () => clearTimeout(timer);
    }, [state]);
    return (
        <Button
            icon={state === "done" ? Check : Copy}
            {...rest}
            onClick={async (event) => {
                event.stopPropagation();
                setState((await toClipboard(value)) ? "done" : "failed");
            }}
        >
            <span aria-live="polite">
                {state === "done" ? done : state === "failed" ? "Select and copy" : children}
            </span>
        </Button>
    );
}

/** Code to paste elsewhere, with a large copy button. */
export function CodeBox({
    value,
    label,
    copy = "Copy",
    kind = "",
}: {
    value: string;
    label: string;
    copy?: string;
    kind?: ComponentProps<typeof Button>["kind"];
}) {
    return (
        <div className="k-code">
            <textarea
                readOnly
                spellCheck={false}
                aria-label={label}
                value={value}
                rows={value.length > 90 ? 3 : 2}
                onFocus={(event) => event.target.select()}
            />
            <CopyButton value={value} kind={kind}>
                {copy}
            </CopyButton>
        </div>
    );
}

export function Toggle({
    children,
    note,
    ...rest
}: ComponentProps<"input"> & { note?: ReactNode }) {
    return (
        <label className="k-toggle">
            <span>
                {children}
                {note && <small>{note}</small>}
            </span>
            <input type="checkbox" role="switch" {...rest} />
        </label>
    );
}
