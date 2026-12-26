import { useEffect, useState } from "react";
import { useChoices } from "../choices";
import { api, uid, type Data } from "../model";
import { abilities, kinds } from "./context";
import { useAction } from "./hooks";
import { Button, Loading, Problem } from "./ui";

/** In another brand, a table or form of this page needs a partner there. A file comes along unless another is chosen. */
function Replacement({ resource, id, target }: { resource: Data; id: string; target: string }) {
    const [chosen, choose] = useState<Data>();
    const { items, controls } = useChoices(
        "brands/" + target + "/" + resource.kind + "?" + new URLSearchParams(resource.filter),
        kinds[resource.kind]?.many.toLowerCase() || resource.kind,
    );
    const file = resource.kind === "media";
    return (
        <fieldset>
            <legend>
                {file ? "Image" : "Instead of"} “{resource.name}”
            </legend>
            {controls}
            <select
                name={id}
                required={!file}
                aria-label={"Replacement for " + resource.name}
                value={chosen?.id ?? ""}
                onChange={(event) => choose(items.find((item) => item.id === event.target.value))}
            >
                <option value="">{file ? "Copy it too" : "Choose…"}</option>
                {[...(chosen && !items.includes(chosen) ? [chosen] : []), ...items]
                    .filter((item, i, all) => all.findIndex(({ id }) => id === item.id) === i)
                    .map((item) => (
                        <option key={item.id} value={item.id}>
                            {item.name}
                        </option>
                    ))}
            </select>
        </fieldset>
    );
}

/** Duplicate a page in this brand, or in another brand where the person can edit. */
export function PageCopy({
    source,
    brands,
    done,
}: {
    source: Data;
    brands: Data[];
    done: (page: Data, brand: string) => void;
}) {
    const [target, setTarget] = useState<string>(source.brand);
    const [detach, setDetach] = useState(false);
    const [review, setReview] = useState<Data | null>(null);
    const [attempt, retry] = useState(0);
    const { busy, error, run, setError } = useAction();
    const cross = target !== source.brand;
    const path = "brands/" + target + "/pages/";
    const input = {
        windowed: true,
        source_brand: source.brand,
        source_id: source.id,
        detach: cross || detach,
    };
    useEffect(() => {
        let active = true;
        setError("");
        setReview(null);
        api(path + "copy-review", "POST", input).then(
            (data) => active && setReview({ ...data, key: uid() }),
            (reason) => active && setError(reason.message),
        );
        return () => {
            active = false;
        };
    }, [target, detach, attempt, source.id]);
    const mine = brands.filter((brand) => abilities(brand).edit);
    return (
        <form
            className="k-form"
            onSubmit={(event) => {
                event.preventDefault();
                if (!review) return;
                const form = new FormData(event.currentTarget);
                void run(async () => {
                    const made = await api(
                        path + "copies",
                        "POST",
                        {
                            ...input,
                            name: form.get("name"),
                            review_token: review.review_token,
                            retain: form.getAll("retain"),
                            resources: Object.fromEntries(
                                Object.keys(review.resources).map((id) => [id, form.get(id)]),
                            ),
                        },
                        review.etag,
                        review.key,
                    );
                    done(made, target);
                });
            }}
        >
            <label>
                Name
                <input
                    name="name"
                    required
                    maxLength={120}
                    autoFocus
                    defaultValue={source.name + " copy"}
                />
            </label>
            {mine.length > 1 && (
                <label>
                    In
                    <select
                        value={target}
                        disabled={busy}
                        onChange={(event) => setTarget(event.target.value)}
                    >
                        {mine.map((brand) => (
                            <option key={brand.id} value={brand.id}>
                                {brand.name}
                            </option>
                        ))}
                    </select>
                </label>
            )}
            {cross ? (
                <p>
                    The copy uses the look and the footer of that brand. Shared sections become
                    normal sections of the copy.
                </p>
            ) : (
                <label>
                    <input
                        type="checkbox"
                        checked={detach}
                        disabled={busy}
                        onChange={(event) => setDetach(event.target.checked)}
                    />
                    Make shared sections independent in the copy
                </label>
            )}
            <Problem>
                {error}
                {error && !review && (
                    <button type="button" className="k-link" onClick={() => retry(attempt + 1)}>
                        Try again
                    </button>
                )}
            </Problem>
            {!review && !error && <Loading />}
            {review && (
                <div key={review.key}>
                    {Object.keys(review.urls).length > 0 && (
                        <fieldset>
                            <legend>Keep these links</legend>
                            {Object.entries(review.urls).map(([key, url]) => (
                                <label key={key}>
                                    <input type="checkbox" name="retain" value={key} />
                                    {String(url)}
                                </label>
                            ))}
                        </fieldset>
                    )}
                    {Object.entries<Data>(review.resources).map(([id, resource]) => (
                        <Replacement key={id} id={id} target={target} resource={resource} />
                    ))}
                </div>
            )}
            <Button type="submit" kind="primary" disabled={!review} busy={busy}>
                Duplicate
            </Button>
        </form>
    );
}
