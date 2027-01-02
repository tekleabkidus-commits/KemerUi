import { useState } from "react";
import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2 } from "lucide-react";
import type { Data } from "../model";
import { feature, pictureNames, type Feature, type Picture } from "../promo/feature";
import { tones } from "../promo/feature-art";
import { featureCode, promoAddress } from "../promo/codes";
import { setFixed } from "../promo/fixed";
import { featureDays, featureOf, featuresWith } from "../promo/schedule";
import { day, isoDay } from "../promo/time";
import type { Promo } from "./promo";
import { goodLink } from "./promo-notices";
import { Drawing, PHONE_WIDTH, ServerTime } from "./promo-view";
import { AddressField } from "./address";
import { useStudio } from "./context";
import { Button, Card, CodeBox, IconButton, Toggle } from "./ui";

/** Pages of the betting website that a button often opens, on whatever domain it is. */
const pages = [
    ["/en/sport", "Sports page"],
    ["/en/sport/bet-history", "The player’s tickets"],
    ["/en/promotions", "Promotion page"],
    ["/en/lobby/fastgames", "Fast games"],
] as const;
/** One competition on each line, as the contract allows them. */
const lines = (text: string) =>
    text
        .split("\n")
        .map((line) => line.trim().slice(0, 80))
        .filter(Boolean)
        .slice(0, 40);
/** What is missing before players may see it. */
const missing = (one: Data) =>
    [one.title, one.text, ...one.steps].some((text) => !text.trim())
        ? "Fill in its words first."
        : one.url && !goodLink(one.url)
          ? "Finish the link of its button first."
          : "";

/** The features, their order and their words. Both widgets follow this one list. */
export function Features({ promo }: { promo: Promo }) {
    const { doc, set, edit } = promo;
    const features: Data = doc.features;
    const list: Data[] = features.list;
    const now = ServerTime.now();
    const today = featureOf(features, now);
    const [at, open] = useState(today?.id);
    const [other, another] = useState("");
    const [held, hold] = useState("");
    const [typed, typeOnly] = useState("");
    const one = list.find((item) => item.id === at) || today || list[0];
    const days = featureDays(features, now);
    const put = (next: Data) => set((old) => ({ ...old, features: { ...old.features, ...next } }));
    const arrange = (change: (list: Data[]) => Data[]) =>
        set((old) => ({
            ...old,
            features: featuresWith(old.features, change(old.features.list), now),
        }));
    const change = (id: string, next: Data) =>
        arrange((old) =>
            old.map((item) => {
                if (item.id !== id) return item;
                const made = { ...item, ...next };
                return { ...made, enabled: made.enabled && !missing(made) };
            }),
        );
    const move = (id: string, to: number) =>
        arrange((old) => {
            const rest = old.filter((item) => item.id !== id);
            rest.splice(
                to,
                0,
                old.find((item) => item.id === id)!,
            );
            return rest;
        });
    const add = () => {
        const made = {
            id: crypto.randomUUID().slice(0, 13),
            enabled: false,
            picture: "edit",
            title: "",
            text: "",
            steps: ["", "", ""],
            button: "",
            url: "",
            only: [],
        };
        arrange((old) => [...old, made]);
        open(made.id);
    };
    const when = (item: Data) =>
        !item.enabled
            ? "Off"
            : item.id === today?.id
              ? "Today"
              : days[item.id] - now < 864e5
                ? "Tomorrow"
                : day(days[item.id]);
    const known = one && pages.find(([path]) => one.url === path)?.[0];
    const choice = !one || other === one.id ? "other" : known || (one.url ? "other" : "");
    const input = (key: string, label: string, max: number) => (
        <label>
            {label}
            <input
                lang="am"
                maxLength={max}
                value={one[key]}
                onChange={(event) => change(one.id, { [key]: event.target.value })}
            />
        </label>
    );
    // What is typed stays as it is, also an empty line, as long as it means the same list.
    const saved: string = (one?.only || []).join("\n");
    const onlyText = lines(typed).join("\n") === saved ? typed : saved;
    setFixed(doc.words);
    const html = one && feature({ ...(one as unknown as Feature), kind: "feature" });
    return (
        <div className="k-promo-edit k-features">
            <div className="k-form">
                <Card
                    title="One feature a day"
                    text="A new one comes at midnight, from the top of the list down, and then again from its start."
                >
                    <ul className="k-feature-list">
                        {list.map((item, i) => {
                            const name = item.title.trim() || "New feature";
                            return (
                                <li
                                    key={item.id}
                                    data-feature={item.id}
                                    aria-current={item === one || undefined}
                                    className={held === item.id ? "held" : undefined}
                                    draggable={edit}
                                    onDragStart={(event) => {
                                        event.dataTransfer.effectAllowed = "move";
                                        event.dataTransfer.setData("text/plain", name);
                                        hold(item.id);
                                    }}
                                    onDragEnd={() => hold("")}
                                    onDragOver={(event) => held && event.preventDefault()}
                                    onDrop={(event) => {
                                        event.preventDefault();
                                        if (held && held !== item.id) move(held, i);
                                        hold("");
                                    }}
                                >
                                    <GripVertical size={16} aria-hidden="true" />
                                    <i style={{ background: tones[item.picture as Picture][1] }} />
                                    <button
                                        type="button"
                                        className="k-feature-name"
                                        onClick={() => open(item.id)}
                                    >
                                        <strong lang="am">{name}</strong>
                                        <small>{when(item)}</small>
                                    </button>
                                    <span>
                                        <IconButton
                                            icon={ArrowUp}
                                            label={`Move ${name} up`}
                                            disabled={!i}
                                            onClick={() => move(item.id, i - 1)}
                                        />
                                        <IconButton
                                            icon={ArrowDown}
                                            label={`Move ${name} down`}
                                            disabled={i === list.length - 1}
                                            onClick={() => move(item.id, i + 1)}
                                        />
                                    </span>
                                    <Toggle
                                        aria-label={"Show " + name}
                                        checked={item.enabled}
                                        disabled={!item.enabled && !!missing(item)}
                                        onChange={(event) =>
                                            change(item.id, { enabled: event.target.checked })
                                        }
                                    >
                                        {""}
                                    </Toggle>
                                </li>
                            );
                        })}
                    </ul>
                    <Button icon={Plus} disabled={list.length >= 60} onClick={add}>
                        Add a feature
                    </Button>
                </Card>
                <Card title="In the promo widget too">
                    <Toggle
                        checked={features.enabled}
                        onChange={(event) => put({ enabled: event.target.checked })}
                        note={
                            features.enabled
                                ? "On a day without a live code, a planned code or a holiday, the promo widget explains the feature of the day. The pop-up stays closed, and the Features widget on the same page hides until a code is live or planned."
                                : "On a day without a code the promo widget shows its waiting message."
                        }
                    >
                        Fill the empty promo widget
                    </Toggle>
                </Card>
            </div>
            {one && (
                <div className="k-feature">
                    <div className="k-promo-stage">
                        <div>
                            <h3>Widget on a phone</h3>
                            <div className="k-feature-phone">
                                <Drawing
                                    html={html}
                                    width={PHONE_WIDTH}
                                    label="Feature on a phone"
                                />
                            </div>
                        </div>
                        <div>
                            <h3>Widget on a computer</h3>
                            <Drawing html={html} width={1080} label="Feature on a computer" />
                        </div>
                    </div>
                    <Card
                        title={one.title.trim() || "New feature"}
                        text={
                            missing(one) ||
                            "Players rely on these words, so write only what is sure."
                        }
                    >
                        <div className="k-form">
                            <div className="k-promo-when">
                                {input("title", "Name", 24)}
                                <label>
                                    Drawing
                                    <select
                                        value={one.picture}
                                        onChange={(event) =>
                                            change(one.id, { picture: event.target.value })
                                        }
                                    >
                                        {Object.entries(pictureNames).map(([key, name]) => (
                                            <option key={key} value={key}>
                                                {name}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                            </div>
                            <label>
                                What it is, in one or two sentences
                                <textarea
                                    lang="am"
                                    rows={2}
                                    maxLength={90}
                                    value={one.text}
                                    onChange={(event) =>
                                        change(one.id, {
                                            text: event.target.value.replace(/\n/g, " "),
                                        })
                                    }
                                />
                            </label>
                            <label>
                                Only in these competitions, one on each line
                                <textarea
                                    rows={5}
                                    value={onlyText}
                                    onChange={(event) => {
                                        typeOnly(event.target.value);
                                        change(one.id, { only: lines(event.target.value) });
                                    }}
                                />
                                <small>
                                    The card says how many there are, and a tap shows the list.
                                    Leave it empty when it counts everywhere.
                                </small>
                            </label>
                            <div className="k-feature-steps">
                                {one.steps.map((step: string, i: number) => (
                                    <label key={i}>
                                        Under picture {i + 1}
                                        <input
                                            lang="am"
                                            maxLength={26}
                                            value={step}
                                            onChange={(event) =>
                                                change(one.id, {
                                                    steps: one.steps.map(
                                                        (old: string, j: number) =>
                                                            i === j ? event.target.value : old,
                                                    ),
                                                })
                                            }
                                        />
                                    </label>
                                ))}
                            </div>
                            <div className="k-promo-when">
                                {input("button", "Words on the button", 24)}
                                <label>
                                    The button opens
                                    <select
                                        value={choice}
                                        onChange={(event) => {
                                            const to = event.target.value;
                                            another(to === "other" ? one.id : "");
                                            change(one.id, {
                                                url: to === "other" ? "" : to,
                                            });
                                        }}
                                    >
                                        {pages.map(([path, name]) => (
                                            <option key={path} value={path}>
                                                {name}
                                            </option>
                                        ))}
                                        <option value="other">Another page</option>
                                        <option value="">Nothing, no button</option>
                                    </select>
                                </label>
                            </div>
                            {choice === "other" && (
                                <AddressField
                                    title="Link"
                                    maxLength={500}
                                    note="For a page of your own website, type only what comes after the domain, like /en/promotions. For any other page, paste the full link. Without a link there is no button."
                                    value={one.url}
                                    onChange={(url) => {
                                        another(one.id);
                                        change(one.id, { url });
                                    }}
                                />
                            )}
                            <div className="k-inline">
                                {one.enabled && one.id !== today?.id && (
                                    <Button
                                        onClick={() => put({ first: one.id, from: isoDay(now) })}
                                    >
                                        Show it today
                                    </Button>
                                )}
                                <Button
                                    icon={Trash2}
                                    kind="ghost"
                                    onClick={() => {
                                        arrange((old) => old.filter((item) => item.id !== one.id));
                                        open(undefined);
                                    }}
                                >
                                    Remove feature
                                </Button>
                            </div>
                        </div>
                    </Card>
                </div>
            )}
        </div>
    );
}

/** Where the widget of the features goes. */
export function FeaturePlaces() {
    const { brand, go } = useStudio();
    return (
        <Card
            title="Put it on your page"
            text="In Pages, open a page or a footer, press Add section and choose Features. It shows while the promo widget has a code, a countdown or a holiday wish, and hides while that one explains the feature itself. For a website that isn't made here, paste this code once."
            action={<Button onClick={() => go("pages")}>Open Pages</Button>}
        >
            <CodeBox
                value={featureCode(promoAddress(brand!.id))}
                label="Features code"
                copy="Copy code"
            />
        </Card>
    );
}

/** The widget as players see it now, for the window that adds a section to a page. */
export function FeatureSection({ add }: { add: () => void }) {
    const { brand } = useStudio();
    return (
        <>
            <p>
                The feature of today, as players see it. It hides while the promo widget on the same
                page explains it already. The features are edited in Features, and every page that
                has it follows.
            </p>
            <iframe
                className="k-promo-frame"
                title="Widget of the features"
                src={`/embed/promo/${brand!.id}/feature`}
            />
            <Button kind="primary" onClick={add}>
                Use it
            </Button>
        </>
    );
}
