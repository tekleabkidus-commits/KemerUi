import { zoomOf } from "./rail-drag";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { useRailDrag } from "./rail-drag";
import { designGroup } from "./design-options";
import artwork from "../../contracts/promotion_presets.json";
import type { Data } from "./model";
import { backdrop, colorCard, colorDesigns, personPicture } from "./promo-cards";
import type { TextStyles } from "./typography";

const artworkById: Data = Object.fromEntries(
  artwork.presets.map((p) => [p.id, p]),
);
export function presentation(type: string, content: Data, item: Data = {}) {
  const group = designGroup(type);
  // Existing M03 snapshots can contain legacy per-card overrides.
  // Keep those records intact but always present one style across the module.
  const override = type === "icon_navigation" ? undefined : item;
  const selectedDesign =
    override?.design_preset ?? content.design_preset ?? "standard";
  const selectedMotion =
    override?.animation_style ?? content.animation_style ?? "none";
  return {
    design: group?.designs.some((d: Data) => d.key === selectedDesign)
      ? selectedDesign
      : "standard",
    motion: group?.animations.some((a: Data) => a.key === selectedMotion)
      ? selectedMotion
      : "none",
    treatment: override?.image_treatment ?? content.image_treatment ?? "circle",
  };
}
export function hasPresentation(type: string, content: Data) {
  const group = designGroup(type);
  if (!group || group.motion_only) return false;
  const p = presentation(type, content);
  return (
    p.design !== "standard" ||
    p.motion !== "none" ||
    content.autoplay === true ||
    content.image_treatment === "full_image" ||
    (group.collection ? content[group.collection] || [] : []).some(
      (item: Data) => {
        const x = presentation(type, content, item);
        return (
          x.design !== "standard" ||
          x.motion !== "none" ||
          x.treatment === "full_image" ||
          !!item.artwork_preset
        );
      },
    )
  );
}

// One observer per visible design keeps offscreen card effects idle, including
// horizontal overflow. Preview and public output share the same lifecycle.
// `paused` is for the decoration of a card. `held` is for a row that slides by
// itself, which also waits for a finger. A phone that asks for less motion gets
// a calm version of the decoration from the style sheet, and no sliding row.
function useMotionState(ref: RefObject<HTMLElement | null>) {
  const [paused, pause] = useState(true);
  const [held, hold] = useState(true);
  const [reduced, reduce] = useState(false);
  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const root = host.closest("#root") || document.getElementById("root");
    let visible = false,
      hovered = false,
      focused = false,
      touching = false;
    let coolUntil = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      const still =
        document.hidden ||
        !visible ||
        hovered ||
        focused ||
        root?.hasAttribute("data-paused") === true;
      reduce(media.matches);
      pause(still);
      hold(still || media.matches || touching || Date.now() < coolUntil);
    };
    const hover = (event: PointerEvent) => {
      if (event.pointerType === "mouse") {
        hovered = true;
        update();
      }
    };
    const leave = () => {
      hovered = false;
      update();
    };
    // A tap or a click also leaves focus behind. Only someone who moves through
    // the cards with the keyboard needs them to stay still for longer.
    const focus = (event: FocusEvent) => {
      const target = event.target as HTMLElement;
      focused =
        target.matches(":focus-visible") && !target.closest("[data-kd-play]");
      update();
    };
    const blur = (event: FocusEvent) => {
      focused = host.contains(event.relatedTarget as Node);
      update();
    };
    const down = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") {
        touching = true;
        update();
      }
    };
    const release = () => {
      if (!touching) return;
      touching = false;
      coolUntil = Date.now() + 2200;
      clearTimeout(timer);
      timer = setTimeout(update, 2250);
      update();
    };
    // Any part in view counts: of a long section a phone never shows much. A busy
    // phone tells several changes at once, the oldest first: only the last one holds.
    const intersection = new IntersectionObserver((entries) => {
      visible = entries.at(-1)!.isIntersecting;
      update();
    });
    intersection.observe(host);
    const mutation = new MutationObserver(update);
    if (root)
      mutation.observe(root, {
        attributes: true,
        attributeFilter: ["data-paused"],
      });
    media.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    host.addEventListener("pointerenter", hover);
    host.addEventListener("pointerleave", leave);
    host.addEventListener("focusin", focus);
    host.addEventListener("focusout", blur);
    host.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    update();
    return () => {
      intersection.disconnect();
      mutation.disconnect();
      clearTimeout(timer);
      media.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
      host.removeEventListener("pointerenter", hover);
      host.removeEventListener("pointerleave", leave);
      host.removeEventListener("focusin", focus);
      host.removeEventListener("focusout", blur);
      host.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
    };
  }, [ref]);
  return { paused, held, reduced };
}
/** The same section element is retained: opt-in motion adds no layout wrapper. */
export function ModuleMotionSection({ motion, children, ...props }: Data) {
  const ref = useRef<HTMLElement>(null);
  const { paused } = useMotionState(ref);
  return <section {...props} ref={ref} data-module-motion={motion}
    data-module-motion-paused={paused ? "true" : "false"}>
    {children}
  </section>;
}

/** Tells what is inside a card whether the card rests. */
const Resting = createContext(true);

export function DesignFrame({
  family,
  content,
  item = {},
  children,
  className = "",
  style,
}: Data) {
  const ref = useRef<HTMLDivElement>(null);
  const { paused } = useMotionState(ref);
  const p = presentation(family, content, item);
  return (
    <div
      ref={ref}
      className={"kd-frame " + className}
      data-design-family={family}
      data-design={p.design}
      data-motion={p.motion}
      data-motion-paused={paused ? "true" : "false"}
      style={style}
    >
      <Resting.Provider value={paused}>{children}</Resting.Provider>
    </div>
  );
}

/** The same cards again, so that a flow has no end. Only the first set counts
 * for the keyboard and for screen readers. A tap works on every card. */
function RailCopy({ children }: Data) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current
      ?.querySelectorAll<HTMLElement>("a, button")
      .forEach((link) => (link.tabIndex = -1));
  });
  return (
    <div className="kd-rail-group" aria-hidden="true" data-rail-copy ref={ref}>
      {children}
    </div>
  );
}
/** The place in the middle set of cards that looks the same as this one. */
const within = (left: number, group: HTMLElement) => {
  const lap = group.offsetWidth;
  return lap + ((((left - lap) % lap) + lap) % lap);
};

export function DesignRail({
  items,
  render,
  content,
  family,
  label,
  t,
  enabled = true,
  showControls = false,
}: Data) {
  const drag = useRailDrag(!showControls);
  const outer = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLDivElement>(null);
  const { held, reduced } = useMotionState(outer);
  const [stopped, stop] = useState(false);
  const [overflowing, overflow] = useState(true);
  const [edges, edge] = useState({ start: true, end: false });
  const direction = useRef(1);
  const signature = items.map((x: Data) => x.id).join("|");
  const motion = presentation(family, content).motion;
  const auto = content.autoplay === true && items.length > 1 && enabled;
  const runningRail = auto && overflowing;
  const flow = auto && content.slide_mode === "flow" && !reduced;
  const endless = flow && overflowing;
  useEffect(() => {
    const el = viewport.current,
      group = first.current;
    if (!el || !group) return;
    const checkEdges = () => {
      const start = el.scrollLeft <= 1;
      const end = el.scrollLeft >= el.scrollWidth - el.clientWidth - 1;
      edge((current) =>
        current.start === start && current.end === end
          ? current
          : { start, end },
      );
    };
    const measure = () => {
      // A flow holds the cards more than once. Measure one set of them.
      const width = flow ? group.offsetWidth + 12 : el.scrollWidth;
      overflow(width > el.clientWidth + 2);
      checkEdges();
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(group);
    el.addEventListener("scroll", checkEdges, { passive: true });
    measure();
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", checkEdges);
    };
  }, [signature, enabled, flow]);
  // Start in the middle set, with the same cards in view and room on both sides.
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!endless || !el || !first.current) return;
    el.scrollLeft = within(el.scrollLeft, first.current);
    return () => {
      el.scrollLeft = 0;
    };
  }, [endless]);
  const interval = Math.max(
    1000,
    Math.min(20000, content.interval_ms || 5000),
  );
  useEffect(() => {
    const el = viewport.current,
      line = track.current,
      group = first.current;
    if (!el || !line || !group || !endless || held || stopped) return;
    let raf = 0,
      last = performance.now(),
      rest = 0,
      speed = 0,
      at = el.scrollLeft,
      placed = at;
    const wheel = () => {
      rest = performance.now() + 2200;
    };
    el.addEventListener("wheel", wheel, { passive: true });
    function tick(now: number) {
      const time = Math.min(64, Math.max(0, now - last));
      last = now;
      // Someone moved the row, or it still rolls on after a swipe.
      if (Math.abs(el!.scrollLeft - placed) > 2) {
        at = placed = el!.scrollLeft;
        rest = Math.max(rest, now + 400);
      }
      if (now < rest) speed = 0;
      else {
        // Pick up speed gently. One card passes in the chosen time.
        speed = Math.min(1, speed + time / 700);
        at += (speed * time * group!.offsetWidth) / items.length / interval;
        at = within(at, group!);
        // Some browsers scroll by whole pixels only. The rest of the way is a
        // shift of the row, or a slow flow would tremble.
        const whole = Math.floor(at);
        el!.scrollLeft = whole;
        placed = el!.scrollLeft;
        line!.style.transform = `translateX(${whole - at}px)`;
      }
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("wheel", wheel);
      line.style.transform = "";
    };
  }, [signature, endless, held, stopped, interval]);
  useEffect(() => {
    const el = viewport.current,
      group = first.current;
    if (!el || !group || !runningRail || flow || held || reduced || stopped)
      return;
    // Short times include the movement itself, so that a card still rests.
    const glide = Math.min(900, interval * 0.6);
    const pause = interval < 2500 ? interval - glide : interval;
    let raf = 0,
      nextAt = performance.now() + pause;
    let width = el.scrollWidth - el.clientWidth;
    let offsets: number[] = [];
    let move: { from: number; to: number; start: number } | undefined;
    const measure = () => {
      width = Math.max(0, el.scrollWidth - el.clientWidth);
      const origin = group.getBoundingClientRect().left;
      const scale = zoomOf(el);
      offsets = Array.from(group.children, (card) =>
        Math.min(width, (card.getBoundingClientRect().left - origin) / scale),
      );
      move = undefined;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(group);
    let cooling = 0;
    const wheel = () => {
      cooling = performance.now() + 2200;
      move = undefined;
    };
    el.addEventListener("wheel", wheel, { passive: true });
    const ease = (p: number) =>
      p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    function tick(now: number) {
      if (now < cooling) nextAt = now + pause;
      else if (width > 0 && offsets.length) {
        if (!move && now >= nextAt) {
          if (el!.scrollLeft >= width - 2) direction.current = -1;
          if (el!.scrollLeft <= 2) direction.current = 1;
          move = {
            from: el!.scrollLeft,
            to:
              direction.current > 0
                ? (offsets.find((offset) => offset > el!.scrollLeft + 2) ??
                  width)
                : (offsets
                    .slice()
                    .reverse()
                    .find((offset) => offset < el!.scrollLeft - 2) ?? 0),
            start: now,
          };
        }
        if (move) {
          const p = Math.min(1, (now - move.start) / glide);
          el!.scrollLeft = move.from + (move.to - move.from) * ease(p);
          if (p >= 1) {
            move = undefined;
            nextAt = now + pause;
          }
        }
      }
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      el.removeEventListener("wheel", wheel);
    };
  }, [
    signature,
    runningRail,
    flow,
    held,
    reduced,
    stopped,
    motion,
    family,
    interval,
  ]);
  const move = (delta: number) => {
    const el = viewport.current,
      line = track.current,
      group = first.current;
    if (!el || !line || !group) return;
    stop(true);
    if (endless) el.scrollLeft = within(el.scrollLeft, group);
    const width = Math.max(0, el.scrollWidth - el.clientWidth);
    const origin = line.getBoundingClientRect().left;
    const scale = zoomOf(el);
    const offsets = Array.from(line.querySelectorAll(".kd-rail-item"), (card) =>
      Math.min(width, (card.getBoundingClientRect().left - origin) / scale),
    );
    const next =
      delta > 0
        ? (offsets.find((offset) => offset > el.scrollLeft + 2) ?? width)
        : (offsets
            .slice()
            .reverse()
            .find((offset) => offset < el.scrollLeft - 2) ?? 0);
    el.scrollTo({
      left: next,
      behavior: reduced ? "instant" : "smooth",
    });
  };
  const cardNodes = (copy = false) =>
    items.map((item: Data, i: number) => (
      <div
        className="kd-rail-item"
        data-card-id={item.id}
        role={copy ? undefined : "listitem"}
        key={item.id || i}
        style={{ "--kd-card-order": i % 4 } as CSSProperties}
      >
        {render(item, i)}
      </div>
    ));
  if (!enabled)
    return (
      <div
        className="kd-grid"
        role="list"
        ref={outer}
        style={{ "--count": items.length } as CSSProperties}
      >
        {cardNodes()}
      </div>
    );
  return (
    <div
      ref={outer}
      className="kd-rail"
      role="region"
      aria-label={label}
      aria-roledescription="carousel"
      data-auto={runningRail ? "true" : "false"}
    >
      <div
        {...drag}
        className="kd-viewport"
        aria-keyshortcuts={
          runningRail && !reduced
            ? "ArrowLeft ArrowRight Space"
            : "ArrowLeft ArrowRight"
        }
        ref={viewport}
        tabIndex={0}
        aria-label={label}
        onFocus={(event) => {
          const target = event.target as HTMLElement;
          // Under a mouse or a finger the card has to stay where it is.
          if (!target.matches(":focus-visible")) return;
          target.closest(".kd-rail-item")?.scrollIntoView({
            inline: "center",
            block: "nearest",
            behavior: "instant",
          });
        }}
        onKeyDown={(event) => {
          if (
            event.target !== event.currentTarget ||
            event.altKey || event.metaKey || event.ctrlKey
          ) return;
          if (event.key === " " && runningRail && !reduced) {
            event.preventDefault();
            if (!event.repeat) stop((value) => !value);
          }
          if (["ArrowLeft", "ArrowRight"].includes(event.key)) {
            event.preventDefault();
            move(event.key === "ArrowLeft" ? -1 : 1);
          }
        }}
      >
        <div className="kd-track" ref={track}>
          {endless && <RailCopy>{cardNodes(true)}</RailCopy>}
          <div className="kd-rail-group" role="list" ref={first}>
            {cardNodes()}
          </div>
          {endless && <RailCopy>{cardNodes(true)}</RailCopy>}
        </div>
      </div>
      {showControls && items.length > 1 && overflowing && (
        <div className="kd-controls">
          <button
            type="button"
            aria-label={t("Previous cards")}
            disabled={edges.start && !endless}
            onClick={() => move(-1)}
          >
            ‹
          </button>
          <span>
            {items.length} {t("cards")}
          </span>
          <button
            type="button"
            aria-label={t("Next cards")}
            disabled={edges.end && !endless}
            onClick={() => move(1)}
          >
            ›
          </button>
          {runningRail && !reduced && (
            <button
              type="button"
              data-kd-play
              aria-pressed={stopped}
              onClick={() => stop(!stopped)}
            >
              {stopped ? t("Play") : t("Pause")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function MotionOrnaments({ family }: { family: string }) {
  return (
    <span className="kd-ornaments" aria-hidden="true">
      <span className="kd-ambient" />
      <span className="kd-sheen" />
      <svg
        className="kd-trace"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        <rect x="1" y="1" width="98" height="98" rx="8" pathLength="100" />
      </svg>
      {family === "social_strip" && (
        <>
          <i className="kd-ripple one" />
          <i className="kd-ripple two" />
          <span className="kd-orbit">
            <i />
            <i />
            <i />
          </span>
          <span className="kd-message back">
            <i />
            <i />
          </span>
          <span className="kd-message front">
            <i />
            <i />
          </span>
        </>
      )}
      {family === "sticky_actions" && (
        <span className="kd-bloom">
          <i />
          <i />
          <i />
        </span>
      )}
    </span>
  );
}

export function NavigationDesign({
  fonts = {},
  content,
  item,
  art,
  title,
  badge,
  // Not in a row: a star takes a line of its own below the names.
  highlighted,
  featuredLabel = "Featured",
  // An uploaded picture with the shape of its place: no part is cut off.
  whole = false,
  letters,
  action,
}: Data) {
  const p = presentation("icon_navigation", content, item);
  const face = (
    <span className="kd-nav-face">
      <span className="kd-nav-image">{art}</span>
    </span>
  );
  const body = (
    <>
      <span className="kd-nav-stage" aria-hidden="true">
        <span className="kd-nav-flipper">
          {face}
          <span className="kd-nav-back">{art}</span>
        </span>
        <span className="kd-nav-sweep" />
      </span>
      <span
        className="kd-nav-label"
        {...fonts.label}
        // A very long name gets smaller letters, unless the section has its own.
        style={letters ? { ...fonts.label?.style, fontSize: fonts.label?.style?.fontSize ?? letters } : fonts.label?.style}
      >
        {title}
      </span>
      {badge && <small className="kd-nav-badge" {...fonts.badge}>{badge}</small>}
      {highlighted && (
        <span className="kd-nav-highlight" aria-label={featuredLabel}>
          ★
        </span>
      )}
    </>
  );
  return (
    <DesignFrame
      family="icon_navigation"
      content={content}
      item={item}
      className={"kd-navigation kd-treatment-" + p.treatment + (whole ? " kd-whole" : "")}
    >
      {action(body) || <span className="kd-nav-disabled">{body}</span>}
    </DesignFrame>
  );
}

/** The picture of a person is asked for only once the card is next to what the
 * visitor sees: in a sliding row that is half a screen to either side. */
function Person({ person, width }: Data) {
  const ref = useRef<HTMLImageElement>(null);
  const [near, come] = useState<"small" | "full">();
  useEffect(() => {
    const img = ref.current;
    if (!img || near) return;
    const card = img.closest(".kd-promo-visual")!;
    const row = card.closest(".kd-viewport");
    let inPage = false,
      inRow = !row;
    const check = () => {
      if (!inPage || !inRow) return;
      const pixels = img.getBoundingClientRect().width * devicePixelRatio;
      const save = (navigator as Data).connection?.saveData;
      // The small file has one and a half pixels for each of the card, the full one three.
      come(save || pixels <= person.width * 0.92 ? "small" : "full");
    };
    const page = new IntersectionObserver(
      (all) => ((inPage = all.at(-1)!.isIntersecting), check()),
      { rootMargin: "300px 0px" },
    );
    page.observe(row || card);
    const side =
      row &&
      new IntersectionObserver(
        (all) => ((inRow = all.at(-1)!.isIntersecting), check()),
        { root: row, rootMargin: "0px 50%" },
      );
    side?.observe(card);
    return () => {
      page.disconnect();
      side?.disconnect();
    };
  }, [near]);
  return (
    <picture>
      {near && (
        <source type="image/avif" srcSet={personPicture(person.id, "avif", near === "small")} />
      )}
      <img
        ref={ref}
        src={near && personPicture(person.id)}
        alt={person.alt}
        width={person.width}
        height={person.height}
        decoding="async"
        style={{ width: `${width}%` }}
      />
    </picture>
  );
}

/** The box and its words. What moves in it is fetched when the card comes into
 * view for the first time; until then, and without motion, the words stand still. */
type Scenes = typeof import("./promo-scenes");
let fetching: Promise<Scenes> | undefined;
const fetchScenes = () =>
  (fetching ??= Promise.all([import("./promo-scenes"), import("./promo-scenes.css")]).then(
    ([scenes]) => {
      document.head.append(
        Object.assign(document.createElement("style"), { textContent: scenes.sheet }),
      );
      return scenes;
    },
    (error) => {
      fetching = undefined;
      throw error;
    },
  ));
const boxShape: Data = { money: "crate", gifts: "crate", score: "score", edit_pick: "edit", edit_stake: "edit", none: "plain" };
function PromoBox({ kind, value = "", unit = "", prefix = "", word = "", fonts }: Data) {
  const ref = useRef<HTMLDivElement>(null);
  const resting = useContext(Resting);
  const id = useId().replace(/\W/g, "");
  const shape = boxShape[kind] || "money2";
  const [scenes, give] = useState<Scenes>();
  const [running, run] = useState(false);
  const [[W, H], measure] = useState([0, 0]);
  useEffect(() => {
    if (resting || kind === "none") return;
    let here = true;
    if (!scenes) fetchScenes().then((s) => here && give(s), () => {});
    else run(true);
    return () => {
      here = false;
    };
  }, [resting, scenes, kind]);
  // A box of money or gifts is filled for the size that its words give it.
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box || !scenes || shape !== "crate") return;
    const look = () =>
      measure((old) =>
        old[0] === box.offsetWidth && old[1] === box.offsetHeight
          ? old
          : [box.offsetWidth, box.offsetHeight],
      );
    look();
    const observer = new ResizeObserver(look);
    observer.observe(box);
    return () => observer.disconnect();
  }, [scenes, shape]);
  const html = useMemo(
    () =>
      scenes && (shape !== "crate" || W)
        ? scenes.scene({ kind, value: String(value), unit: String(unit), word: String(word), id, W, H })
        : "",
    [scenes, shape, kind, value, unit, word, id, W, H],
  );
  // The words and the scene start together, also after an edit.
  useLayoutEffect(() => {
    if (running)
      ref.current?.getAnimations?.({ subtree: true }).forEach((a) => (a.currentTime = 0));
  }, [running, html]);
  const long = [...String(value)].length;
  return (
    <div
      ref={ref}
      className={`kd-promo-badge kd-box kd-box-${shape}${["climb", "money_back", "boost", "build", "build_boost"].includes(kind) ? " kd-box-inset" : ""}`}
      data-box={kind}
      data-ready={html ? "" : undefined}
      data-run={running && html ? "" : undefined}
    >
      {prefix && <span {...fonts.prefix}>{prefix}</span>}
      <strong {...fonts.value} className={long > 7 ? "longer" : long > 4 ? "long" : ""}>
        {value}
      </strong>
      {unit && <span {...fonts.unit}>{unit}</span>}
      {html && <i className="kx" aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />}
    </div>
  );
}

export function PromotionDesign({
  fonts = {},
  content,
  item,
  image,
  title,
  summary,
  badge,
  action,
  expiry,
  l,
  position,
  total,
}: Data) {
  const p = artworkById[item.artwork_preset];
  const { design } = presentation("promotion_collection", content, item);
  const pocket = design === "pocket";
  // The three color designs share the lower card and the tall person of Paper Cut-out.
  const colored = colorDesigns.includes(design);
  const cutout = design === "cutout" || colored;
  const card = colored ? colorCard(item, design, position) : undefined;
  const wallId = useId().replace(/\W/g, "");
  // Three of the ready pictures show a person. Paper Cut-out has them without
  // their backdrop, taller than the card, as if cut out and stuck on.
  const figure = !colored && cutout && !image && p?.cutout;
  const atlas = p && {
    backgroundImage: `url(/design-presets/${p.atlas === "first" ? "first-promotions" : "expanded-promotions"}.webp)`,
    backgroundSize: p.atlas === "first" ? "300% 200%" : "300% 300%",
    backgroundPosition: p.position,
  };
  // A narrow strip from the empty left side of the same picture, drawn twelve
  // times as wide. The sheets have three pictures in a row.
  const strip = p && (parseFloat(p.position) / 100) * 2 + 0.02;
  const wall = p && {
    ...atlas,
    backgroundSize: p.atlas === "first" ? "3600% 200%" : "3600% 300%",
    backgroundPosition: `${(strip / (3 - 1 / 12)) * 100}% ${p.position.split(" ")[1]}`,
  };
  const color: CSSProperties = card
    ? ({
        "--kd-promo-accent": card.colors[1],
        "--kd-promo-deep": card.colors[0],
        "--kd-promo-soft": card.soft,
        "--kd-promo-panel": card.panel,
      } as CSSProperties)
    : p
    ? ({
        "--kd-promo-accent": p.accent,
        "--kd-promo-deep": p.deep,
        "--kd-promo-soft": p.soft,
      } as CSSProperties)
    : {};
  const value =
    item.highlight_value != null ? l(item.highlight_value) : p?.value;
  const unit = item.highlight_unit != null ? l(item.highlight_unit) : p?.unit;
  const prefix =
    item.highlight_prefix != null ? l(item.highlight_prefix) : p?.prefix;
  // The ready description of a bonus, as long as the card still is that bonus.
  const line =
    summary || (item.summary == null && p && title === p.title && value === p.value && p.support);
  return (
    <DesignFrame
      family="promotion_collection"
      content={content}
      item={item}
      className={cutout ? "kd-promotion kd-paper" : "kd-promotion"}
      style={color}
    >
      <article className="kd-promo-shell" data-promotion={item.id}>
        <div className="kd-promo-visual">
          {card && !image ? (
            <>
              <span
                className="kd-promo-plate"
                aria-hidden="true"
                dangerouslySetInnerHTML={{
                  __html: backdrop(design, card.colors, card.pattern, wallId),
                }}
              />
              {card.person && (
                <div className="kd-promo-pop">
                  <div className="kd-promo-art kd-promo-figure kd-promo-person">
                    <Person
                      key={card.person.id}
                      person={card.person}
                      width={(card.person.width / 1.75 / 324) * 100}
                    />
                  </div>
                </div>
              )}
            </>
          ) : figure ? (
            <>
              <span
                className="kd-promo-plate"
                style={{ backgroundImage: `url(/design-presets/cutouts/${p.id}-backdrop.webp)` }}
              />
              <div className="kd-promo-pop">
                <div className="kd-promo-art kd-promo-figure">
                  <img
                    src={`/design-presets/cutouts/${p.id}.webp`}
                    alt={p.artLabel}
                    width={800}
                    height={figure.height}
                    loading="lazy"
                    style={{ width: `${figure.width}%` }}
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              <div className={cutout && !image ? "kd-promo-art kd-promo-object" : "kd-promo-art"}>
                {cutout && !image && atlas && (
                  <span
                    className="kd-promo-wall"
                    style={wall}
                  />
                )}
                {image ||
                  (atlas && (
                    <span
                      className="kd-promo-atlas"
                      role="img"
                      aria-label={p.artLabel}
                      style={atlas}
                    />
                  ))}
              </div>
            </>
          )}
          {!(card && !image) && <span className="kd-promo-shade" />}
          {/* A label that only repeats the large one would sit on the person. */}
          {badge && !((figure || card) && badge === value) && (
            <span className="kd-promo-tag" {...fonts.badge}>{badge}</span>
          )}
          {value && card && (
            <PromoBox
              key={card.box}
              kind={card.box}
              value={value}
              unit={unit}
              prefix={prefix}
              word={l(item.box_word) || card.word}
              fonts={fonts}
            />
          )}
          {value && !card && (
            <div className="kd-promo-badge">
              {prefix && <span {...fonts.prefix}>{prefix}</span>}
              <strong {...fonts.value} className={String(value).length > 4 ? "long" : ""}>
                {value}
              </strong>
              {unit && <span {...fonts.unit}>{unit}</span>}
            </div>
          )}
          <MotionOrnaments family="promotion_collection" />
        </div>
        <div className="kd-promo-copy">
          {pocket && p?.kicker && <span className="kd-promo-kicker" {...fonts.subtitle}>{p.kicker}</span>}
          <h3 {...(!action ? fonts.title : undefined)}>{action || title}</h3>
          {line && <p {...fonts.body} lang={/[\u1200-\u137f]/.test(line) ? "am" : undefined}>{line}</p>}
          {expiry}
        </div>
      </article>
      {pocket && position > 0 && total >= position && (
        <span className="kd-promo-index" {...fonts.index} aria-hidden="true">
          {String(position).padStart(2, "0")} / {String(total).padStart(2, "0")}
        </span>
      )}
    </DesignFrame>
  );
}

export function ActionDesign({
  fonts = {},
  family,
  content,
  item,
  art,
  label,
  body,
  action,
  children,
}: Data) {
  const visualFamily = designGroup(family)?.source_type_key || family;
  return (
    <DesignFrame
      family={family}
      content={content}
      item={item}
      className={"kd-action kd-" + visualFamily}
    >
      <MotionOrnaments family={visualFamily} />
      <span className="kd-action-art" aria-hidden="true">
        <span className="kd-art-layer back" />
        <span className="kd-art-layer middle" />
        <span className="kd-art-front">
          {art || (
            <svg viewBox="0 0 32 32" fill="none">
              <rect
                x="4"
                y="8"
                width="24"
                height="18"
                rx="4"
                stroke="currentColor"
                strokeWidth="2"
              />
              <path
                d="M7 8V6a2 2 0 0 1 2-2h15v4M21 15h7v6h-7z"
                stroke="currentColor"
                strokeWidth="2"
              />
            </svg>
          )}
        </span>
      </span>
      <div className="kd-action-copy">
        {action || <strong {...fonts.label}>{label}</strong>}
        {body && <p {...(family === "support_panel" ? fonts.hours : fonts.body)}>{body}</p>}
        {children}
      </div>
    </DesignFrame>
  );
}

export function AnimatedDigit({ value, unit, fonts, bannerUnit }: {
  value: number; unit: string; fonts: TextStyles; bannerUnit?: string;
}) {
  const prior = useRef(value);
  const [old, previous] = useState(value);
  const [changing, change] = useState(false);
  useEffect(() => {
    if (value === prior.current) return;
    previous(prior.current);
    prior.current = value;
    change(true);
    const timer = setTimeout(() => change(false), 580);
    return () => clearTimeout(timer);
  }, [value]);
  if (bannerUnit) return (
    <span className="co-unit" aria-hidden="true">
      <span {...fonts.value} data-unit={bannerUnit}
        className={"co-number " + (changing ? "is-changing" : "")}>
        <span className="co-current">{String(value).padStart(2, "0")}</span>
        <span className="co-old">{String(old).padStart(2, "0")}</span>
      </span>
      <span className="co-label" {...fonts.unit}>{unit}</span>
    </span>
  );
  return (
    <span className="kd-clock-unit" aria-hidden="true">
      <span {...fonts.value} className={"kd-number " + (changing ? "is-changing" : "")}>
        <span className="kd-digit-current">
          {String(value).padStart(2, "0")}
        </span>
        <span className="kd-digit-old">{String(old).padStart(2, "0")}</span>
      </span>
      <small {...fonts.unit}>{unit}</small>
    </span>
  );
}
export function CountdownDesign({
  fonts = {},
  content,
  heading,
  action,
  parts,
  units,
  deadline,
  summary,
}: Data) {
  return (
    <DesignFrame family="countdown" content={content} className="kd-countdown">
      <MotionOrnaments family="countdown" />
      <span className="kd-clock-emblem" aria-hidden="true">
        <svg viewBox="0 0 32 32" fill="none">
          <circle
            cx="16"
            cy="16"
            r="12"
            stroke="currentColor"
            strokeWidth="2"
          />
          <path
            d="M16 7v10l6 3"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </span>
      <div className="kd-countdown-copy">
        {heading}
        <small className="deadline" {...fonts.date}>{deadline}</small>
        {action}
      </div>
      <time
        dateTime={content.ends_at}
        title={deadline}
        aria-live="off"
        aria-label={summary}
        className="kd-clock"
      >
        {parts.map((value: number, index: number) => (
          <AnimatedDigit fonts={fonts} key={units[index]} value={value} unit={units[index]} />
        ))}
      </time>
      <span className="kd-time-ribbon" aria-hidden="true" />
    </DesignFrame>
  );
}
