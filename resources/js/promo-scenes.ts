/** The moving boxes of the color cards (Sunburst, Color Blocks, Night Lights).
 * Everything is drawn here: no pictures, no GIF and no video. A card asks for
 * this file only when it comes into view, and it moves with the style sheet.
 * All numbers in the scenes are samples. */
type Step = [number | string | (number | string)[], string, string?];
type Thing = {
    x: number;
    y: number;
    w: number;
    h: number;
    r: number;
    k: string;
    a: number;
    W: number;
    rnd: number;
    side: number;
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** A longer word gets smaller letters. */
const size = (s: string, m: number, l: number) => {
    const n = [...s].length;
    return n > l ? "kx-l" : n > m ? "kx-m" : "";
};
const T = 10,
    AIR = 30,
    RIM = 13;
const svg = (w: number, h: number, s: string) =>
    `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h}' preserveAspectRatio='none'>${s}</svg>`)}")`;
const bundle = (top: string, side: string, line: string) =>
    svg(
        34,
        14,
        `<path d='M4 .7h26l3.3 4.8v7.8H.7V5.5z' fill='${side}' stroke='#07351f' stroke-width='1.3' stroke-linejoin='round'/><path d='M4.4 1.4h25.2l2.6 3.9H1.8z' fill='${top}'/><path d='M1.4 7.9h31.2M1.4 10.4h31.2' stroke='${line}' stroke-width='.9'/><path d='M14 1.4h6l.8 3.9v7.3h-7.6V5.3z' fill='#fff3cf'/><path d='M13.2 5.3h7.6' stroke='#d9b765' stroke-width='.8'/>`,
    );
const noteA = svg(
    36,
    18,
    `<rect x='.6' y='.6' width='34.8' height='16.8' rx='2' fill='#4cc47e' stroke='#07351f' stroke-width='1.2'/><rect x='3' y='3' width='30' height='12' rx='1.2' fill='none' stroke='#d6f8de' stroke-width='1.1'/><circle cx='18' cy='9' r='4.3' fill='#d6f8de'/><path d='M6 9h4M26 9h4' stroke='#d6f8de' stroke-width='1.6'/>`,
);
const coin = svg(
    15,
    9,
    `<path d='M.7 3.8v2.3c0 1.6 3 2.4 6.8 2.4s6.8-.8 6.8-2.4V3.8z' fill='#d99a1c' stroke='#7c4a04' stroke-width='1'/><ellipse cx='7.5' cy='3.7' rx='6.8' ry='3' fill='#ffd75a' stroke='#7c4a04' stroke-width='1'/><ellipse cx='7.5' cy='3.7' rx='4' ry='1.5' fill='none' stroke='#d99a1c' stroke-width='.9'/>`,
);
const gift = (a: string, b: string, c: string, r: string, d: string) =>
    svg(
        30,
        32,
        `<path d='M15 9C10 9 5.5 7.500 6.500 4S13 2 15 8.500C17 2 22.500.5 23.500 4S20 9 15 9z' fill='${r}' stroke='${d}' stroke-width='1.1'/><path d='M2 14h26v17H2z' fill='${a}' stroke='${d}' stroke-width='1.2'/><path d='M22.500 14.600h4.900v15.800h-4.900z' fill='${c}'/><path d='M.7 8.800h28.600v6.200H.7z' fill='${b}' stroke='${d}' stroke-width='1.2'/><path d='M12.200 9.400h5.200v21h-5.200z' fill='${r}'/><path d='M12.200 15h5.200' stroke='${d}' stroke-width='.8'/>`,
    );
const ART: Record<string, string[]> = {
    b: [
        bundle("#8fe3ae", "#2fa865", "#bdf0cc"),
        bundle("#74d699", "#238e52", "#9fe3b6"),
        bundle("#a9edc0", "#45bd79", "#d3f8de"),
    ],
    n: [noteA],
    c: [coin],
    g: [
        gift("#f2b632", "#ffcf57", "#d1921a", "#8d3fd6", "#4a2405"),
        gift("#ec4f93", "#ff78b0", "#c5336f", "#ffe08a", "#561030"),
        gift("#28b8c6", "#55d8e3", "#1791a0", "#ffffff", "#063f49"),
        gift("#ff7a45", "#ff9c70", "#dc5a27", "#fff0c2", "#5c1d06"),
    ],
};
const sheets = [
    `.cms .kd-box{--T:${T}s;--S:9s;--E:9s;${Object.entries(ART)
        .flatMap(([k, list]) => list.map((a, i) => `--${k}${i}:${a}`))
        .join(";")}}`,
];

const lay = (kind: string, W: number, H: number): Thing[] => {
    let s = kind === "gift" ? 31 : 11;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647,
        j = (a: number) => (rnd() - 0.5) * 2 * a,
        out: any[] = [],
        k = Math.min(1.5, Math.max(1, Math.sqrt((W * H) / 9000)));
    const row = (n: number, w0: number, y: number, f: (p: any) => void) => {
        const ws = Array.from({ length: n }, () => 1 + j(0.14)),
            sum = ws.reduce((a, b) => a + b),
            I = W - 5 - 2 * w0;
        let x = 2.5 + w0;
        const r = ws.map((w) => {
            const v = (w / sum) * I,
                p = { x: x + v / 2, w: v, y };
            x += v;
            return p;
        });
        r.sort(() => rnd() - 0.5).forEach(f);
    };
    if (kind === "gift") {
        const h = 27 * k,
            pitch = 21 * k,
            n = Math.max(3, Math.round(W / (31 * k)));
        let y = H - 4,
            i = 0,
            prev = -1;
        for (; y > RIM + 3; y -= pitch)
            row(n - (y - pitch < RIM + 3 ? 1 : 0), y - pitch < RIM + 3 ? W * 0.1 : 0, y, (p) => {
                i = (i + 1 + Math.floor(rnd() * 2)) % 4;
                if (i === prev) i = (i + 1) % 4;
                prev = i;
                out.push({ ...p, w: p.w * 0.99, h: h * (1 + j(0.03)), k: "g", a: i, r: j(1.6) });
            });
    } else {
        const h = 14 * k,
            pitch = 10 * k,
            n = Math.max(3, Math.round(W / (31 * k)));
        let y = H - 3.5,
            q = 0;
        for (; y > RIM + 2; y -= pitch) {
            const last = y - pitch <= RIM + 2;
            row(n, last ? 3 : 0, y, (p) =>
                out.push({ ...p, w: p.w + 1.5, h, k: "b", a: q++ % 3, r: j(2.2) }),
            );
            out.push({
                x: 20 + rnd() * (W - 40),
                w: 36 * k,
                h: 18 * k,
                y: y - pitch + 1,
                k: "n",
                a: 0,
                r: j(7),
            });
            if (q % 2 || last)
                out.push({
                    x: 12 + rnd() * (W - 24),
                    w: 14 * k,
                    h: 8.4 * k,
                    y: y - pitch + (last ? -1 : 1),
                    k: "c",
                    a: 0,
                    r: j(8),
                });
        }
    }
    return out.map((p) => ({
        ...p,
        x: Math.min(W - p.w / 2 - 1, Math.max(p.w / 2 + 1, p.x)),
        W,
        rnd: rnd(),
        side: j(1),
    }));
};

const tf = (p: Thing, x: number, y: number, r: number, sx: number, sy: number) =>
    `transform:translate(${(x - p.w / 2).toFixed(1)}px,${(AIR + y - p.h).toFixed(1)}px) rotate(${r.toFixed(1)}deg) scale(${sx},${sy})`;
const rest = (p: Thing) => tf(p, p.x, p.y, p.r, 1, p.k === "n" ? 0.36 : 1);
const moves = (ps: Thing[], id: string) => {
    let css = "";
    const span = 2.75 / ps.length,
        P = (t: number) => ((t / T) * 100).toFixed(2) + "%",
        e = (t: string) => `;animation-timing-function:${t}`;
    ps.forEach((p, i) => {
        const t = 0.2 + i * span,
            top = -AIR - 4,
            c = (x: number) => Math.min(p.W - p.w * 0.54 - 2, Math.max(p.w * 0.54 + 2, x)),
            f =
                p.k === "n"
                    ? 0.85
                    : p.k === "g"
                      ? 0.5 + (0.12 * p.y) / 94
                      : 0.42 + (0.14 * p.y) / 94;
        let m = `0%,${P(t)}{${tf(p, c(p.x + p.side * 12), top, p.k === "g" ? p.side * 16 : p.side * 26, 1, 1)}`;
        if (p.k === "n") {
            const d = p.y - top;
            m +=
                e("ease-in-out") +
                `}${P(t + f * 0.28)}{${tf(p, c(p.x - p.side * 16), top + d * 0.3, p.side * -14, 1, 0.1)}${e("linear")}}${P(t + f * 0.52)}{${tf(p, c(p.x + p.side * 12), top + d * 0.58, p.side * 16, 1, -0.8)}${e("linear")}}${P(t + f * 0.76)}{${tf(p, c(p.x + p.side * 6), top + d * 0.82, p.side * -8, 1, -0.08)}${e("ease-out")}}${P(t + f)},to{${rest(p)}}`;
        } else if (p.k === "g")
            m +=
                e("cubic-bezier(.45,.05,.9,.6)") +
                `}${P(t + f)}{${tf(p, p.x, p.y, p.r, 1, 1)}}${P(t + f + 0.07)}{${tf(p, p.x, p.y, p.r, 1.07, 0.86)}${e("ease-out")}}${P(t + f + 0.19)}{${tf(p, p.x, p.y - 2.5, p.r, 0.98, 1.04)}${e("ease-in")}}${P(t + f + 0.3)},to{${rest(p)}}`;
        else
            m +=
                e("cubic-bezier(.45,.05,.9,.6)") +
                `}${P(t + f)}{${tf(p, p.x, p.y, p.r, 1, 1)}}${P(t + f + 0.06)}{${tf(p, p.x, p.y - 1.8, p.r, 1, 1)}}${P(t + f + 0.14)},to{${rest(p)}}`;
        css += `@keyframes kx-${id}-${i}{${m}}.cms .kd-box[data-run] .${id} i:nth-child(${i + 1}){animation:${id}-${i} var(--T) linear both infinite}`;
    });
    return css;
};
const walls = (W: number, H: number) =>
    `<svg class="kx-back0" viewBox="0 0 ${W} ${H}"><path d="M0 ${RIM}L9 0H${W - 9}L${W} ${RIM}V${H - 8}q0 8-8 8H8q-8 0-8-8z" fill="#0a1829"/><path d="M9 0H${W - 9}V${H - 9}H9z" fill="#183450"/><path d="M9 ${H - 9}H${W - 9}L${W - 3} ${H}H3z" fill="#0e2136"/><path d="M0 ${RIM}L9 0H${W - 9}L${W} ${RIM}M9 0V${H - 9}H${W - 9}V0M9 ${H - 9}L2 ${H - 2}M${W - 9} ${H - 9}L${W - 2} ${H - 2}" fill="none" stroke="#8fb0cf" stroke-width="1" stroke-opacity=".6"/></svg>`;
const glass = (W: number, H: number) =>
    `<svg class="kx-glass" viewBox="0 0 ${W} ${H}"><path d="M.8 ${RIM}V${H - 8.8}q0 8 8 8H${W - 8.8}q8 0 8-8V${RIM}z" fill="#12283f" fill-opacity=".16" stroke="#cfe3f7" stroke-opacity=".75" stroke-width="1.5"/><path d="M${W * 0.1} ${RIM + 2}h${W * 0.13}L${W * 0.08} ${H * 0.62}V${RIM + 8}z" fill="#fff" fill-opacity=".16"/><path d="M0 ${RIM}H${W}" stroke="#eef7ff" stroke-width="2.6"/></svg>`;

/* the score: when each number comes, in seconds */
const S = 9,
    GOALS: [number, string, number][] = [
        [0.55, "us", 1],
        [1.05, "us", 2],
        [2, "them", 1],
        [2.35, "them", 2],
        [2.7, "them", 3],
    ],
    WON = 3.6,
    WORDS = 4.75,
    END = 8.6;
{
    const P = (t: number) => ((t / S) * 100).toFixed(2) + "%";
    const roll = (who: string) => {
        let n = 0,
            o = "0%{transform:none}";
        GOALS.filter((g) => g[1] === who).forEach(([t, , v]) => {
            o += `${P(t)}{transform:translateY(${-44 * n}px);animation-timing-function:cubic-bezier(.3,1.4,.5,1)}${P(t + 0.2)}{transform:translateY(${-44 * v}px)}`;
            n = v;
        });
        return o + `to{transform:translateY(${-44 * n}px)}`;
    };
    const red = GOALS.filter((g) => g[1] === "them")
        .map(([t]) => `${P(t)}{opacity:0}${P(t + 0.08)}{opacity:1}${P(t + 0.3)}{opacity:0}`)
        .join("");
    const two = GOALS[1][0];
    const css = `@keyframes kx-sc-us{${roll("us")}}@keyframes kx-sc-them{${roll("them")}}
@keyframes kx-sc-board{0%{opacity:0}${P(0.12)}{opacity:1;transform:none}${P(two + 0.12)}{transform:none}${P(two + 0.24)}{transform:scale(1.1)}${P(two + 0.42)}{transform:none}${P(WON)}{opacity:1;transform:none}${P(WON + 0.15)},to{opacity:0;transform:none}}
@keyframes kx-sc-gold{0%,${P(two + 0.1)}{opacity:0}${P(two + 0.2)},${P(1.95)}{opacity:1}${P(2.15)},to{opacity:0}}@keyframes kx-sc-red{0%{opacity:0}${red}to{opacity:0}}
@keyframes kx-sc-time{0%,${P(0.15)}{transform:scaleX(0)}${P(3.1)},to{transform:none}}
@keyframes kx-sc-won{0%,${P(WON)}{opacity:0;transform:scale(.3);animation-timing-function:cubic-bezier(.2,.8,.3,1)}${P(WON + 0.2)}{opacity:1;transform:scale(1.12)}${P(WON + 0.34)},${P(WORDS)}{opacity:1;transform:none}${P(WORDS + 0.2)},to{opacity:0;transform:none}}
@keyframes kx-sc-big{0%,${P(WORDS + 0.1)}{opacity:0;transform:scale(.5);animation-timing-function:cubic-bezier(.2,.8,.3,1)}${P(WORDS + 0.35)}{opacity:1;transform:scale(1.1)}${P(WORDS + 0.5)},${P(END)}{opacity:1;transform:none}${P(END + 0.25)},to{opacity:0;transform:none}}
@keyframes kx-sc-small{0%,${P(WORDS + 0.35)}{opacity:0;transform:translateY(7px)}${P(WORDS + 0.6)},${P(END)}{opacity:1;transform:none}${P(END + 0.25)},to{opacity:0;transform:none}}`;
    sheets.push(css);
}
const board = (word: string) =>
    `<i class="kx-board"><i class="kx-tile kx-us"><b class="kx-roll"><b>0</b><b>1</b><b>2</b></b></i><i class="kx-dash"></i><i class="kx-tile kx-them"><b class="kx-roll"><b>0</b><b>1</b><b>2</b><b>3</b></b></i><i class="kx-time"><b></b></i></i><i class="kx-won"><b class="${size(word, 3, 7)}">${esc(word)}</b><em>2-0<svg width="13" height="11" viewBox="0 0 13 11"><path d="M1.5 5.8l3.4 3.4 6.600-7.400" fill="none" stroke="#0a6b36" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/></svg></em></i>`;

/* edit your bet: when things happen, in seconds */
{
    const E = 9,
        OPEN = 1.75,
        WORDS = 5,
        END = 8.6,
        P = (t: number | string) => ((+t / E) * 100).toFixed(2) + "%",
        beeps = [0.25, 0.7, 1.15];
    const late = [2.3, 2.9, 3.5, 4.1, 4.7],
        all = [...beeps, ...late],
        tap = (x: number, y: number, t: number) =>
            `${P(t - 0.12)}{transform:translate(${x}px,${y}px)}${P(t)}{transform:translate(${x}px,${y}px) scale(.84)}${P(t + 0.14)}{transform:translate(${x}px,${y}px)}`;
    const css =
        `@keyframes kx-ed-live{0%{opacity:0;transform:scale(.6)}${P(0.2)}{opacity:1;transform:none}${P(OPEN)}{opacity:1;transform:none;animation-timing-function:ease-in-out}${P(OPEN + 0.3)},${P(WORDS)}{opacity:1;transform:translate(0,-8px) scale(.5)}${P(WORDS + 0.15)},to{opacity:0;transform:translate(0,-8px) scale(.5)}}
@keyframes kx-ed-lamp{0%{opacity:.3}${all.map((t) => `${P(t - 0.02)}{opacity:.3}${P(t + 0.04)}{opacity:1}${P(t + 0.28)}{opacity:1}${P(t + 0.4)}{opacity:.3}`).join("")}to{opacity:.3}}
@keyframes kx-ed-ring{0%{opacity:0;transform:none}${all.map((t) => `${P(t)}{opacity:0;transform:none}${P(t + 0.03)}{opacity:.9;transform:none}${P(t + 0.38)}{opacity:0;transform:scale(2.3)}`).join("")}to{opacity:0;transform:none}}
@keyframes kx-ed-slip{0%,${P(OPEN + 0.1)}{opacity:0;transform:translateY(50px);animation-timing-function:cubic-bezier(.2,.8,.3,1)}${P(OPEN + 0.4)},${P(WORDS)}{opacity:1;transform:none}${P(WORDS + 0.15)},to{opacity:0;transform:none}}
@keyframes kx-ed-p1{0%,${P(3.3)}{opacity:1}${P(3.4)},to{opacity:0}}@keyframes kx-ed-p2{0%,${P(3.3)}{opacity:0;transform:scale(.5)}${P(3.45)}{opacity:1;transform:scale(1.18)}${P(3.6)},to{opacity:1;transform:none}}
@keyframes kx-ed-h1{0%,${P(2.35)}{opacity:0;transform:translate(17px,92px);animation-timing-function:ease-out}${P(2.65)}{opacity:1;transform:translate(17px,62px)}${P(2.8)}{opacity:1;transform:translate(17px,62px);animation-timing-function:ease-in-out}${tap(77, 62, 3.3)}${P(4)}{opacity:1;transform:translate(77px,62px)}${P(4.25)},to{opacity:0;transform:translate(77px,92px)}}
@keyframes kx-ed-h2{0%,${P(2.2)}{opacity:0;transform:translate(77px,92px);animation-timing-function:ease-out}${P(2.55)}{opacity:1;transform:translate(77px,40px)}${tap(77, 40, 2.85)}${tap(77, 40, 3.5)}${P(4)}{opacity:1;transform:translate(77px,40px)}${P(4.25)},to{opacity:0;transform:translate(77px,92px)}}
@keyframes kx-ed-plus{0%,${P(2.8)}{transform:none}${P(2.87)}{transform:scale(.82)}${P(3)},${P(3.45)}{transform:none}${P(3.52)}{transform:scale(.82)}${P(3.65)},to{transform:none}}
@keyframes kx-ed-roll{0%,${P(2.87)}{transform:none;animation-timing-function:cubic-bezier(.3,1.3,.5,1)}${P(3.07)},${P(3.52)}{transform:translateY(-24px);animation-timing-function:cubic-bezier(.3,1.3,.5,1)}${P(3.72)},to{transform:translateY(-48px)}}
@keyframes kx-ed-big{0%,${P(WORDS + 0.1)}{opacity:0;transform:scale(.5);animation-timing-function:cubic-bezier(.2,.8,.3,1)}${P(WORDS + 0.35)}{opacity:1;transform:scale(1.1)}${P(WORDS + 0.5)},${P(END)}{opacity:1;transform:none}${P(END + 0.25)},to{opacity:0;transform:none}}
@keyframes kx-ed-small{0%,${P(WORDS + 0.35)}{opacity:0;transform:translateY(7px)}${P(WORDS + 0.6)},${P(END)}{opacity:1;transform:none}${P(END + 0.25)},to{opacity:0;transform:none}}`.replace(
            /(%\{)transform:translate\((17|77)/g,
            "$1opacity:1;transform:translate($2",
        );
    sheets.push(css);
}
const finger =
    '<svg viewBox="0 0 24 27"><path d="M7.500 1.300c1.500 0 2.500 1.100 2.500 2.500v7.400l7.800 1.500c2.400.5 3.800 2.300 3.500 4.700l-.7 5.100c-.3 2.100-1.800 3.400-3.900 3.400H10c-1.400 0-2.500-.6-3.400-1.700L1.700 18.300c-.8-1.100-.6-2.300.3-3 .9-.6 2-.4 2.900.4l.1.100V3.800c0-1.400 1-2.500 2.500-2.500z" fill="#ffd9a8" stroke="#152537" stroke-width="1.700" stroke-linejoin="round"/></svg>';
const coinI =
        '<svg viewBox="0 0 15 15"><circle cx="7.500" cy="7.500" r="6.700" fill="#ffc933" stroke="#8a5406" stroke-width="1.200"/><circle cx="7.500" cy="7.500" r="3.900" fill="none" stroke="#b97c10" stroke-width="1.200"/></svg>',
    cupI =
        '<svg viewBox="0 0 15 15"><path d="M3.800 1h7.400v4.500a3.700 3.700 0 0 1-7.400 0zM6.700 9h1.600v2.600h2.400V14H4.300v-2.400h2.400z" fill="#00803e"/><path d="M3.800 2.300H1.300c0 2.600 1 3.700 2.800 3.900M11.200 2.300h2.500c0 2.600-1 3.700-2.800 3.900" fill="none" stroke="#00803e" stroke-width="1.200"/></svg>';
const bet = (o: number, word: string) =>
    `<i class="kx-live ${size(word, 4, 6)}"><i class="kx-lamp"></i><b>${esc(word)}</b></i><i class="kx-slip">${o === 1 ? `<b class="kx-teams">A<u>1-0</u>B</b><b class="kx-picks"><b>1<s class="kx-p1">1</s></b><b>X</b><b>2<s class="kx-p2">2</s></b></b>` : `<b class="kx-sums"><b>${coinI}<b class="kx-n"><b class="kx-roll"><b>50</b><b>100</b><b>150</b></b></b><b class="kx-plus">+</b></b><b>${cupI}<b class="kx-n"><b class="kx-roll"><b>120</b><b>240</b><b>360</b></b></b></b></b>`}</i><i class="kx-hand kx-h${o}">${finger}</i>`;

/* cash out and partial cash out: when things happen, in seconds */
{
    const E = 9,
        P = (t: number | string) => ((+t / E) * 100).toFixed(2) + "%",
        WORDS = 5,
        css: string[] = [],
        k = (n: string, st: Step[]) =>
            css.push(
                `@keyframes kx-${n}{${st.map(([t, b, e]) => `${Array.isArray(t) ? t.map((x) => (x === "to" ? "to" : P(x))).join() : t === "to" ? "to" : P(t)}{${b}${e ? `;animation-timing-function:${e}` : ""}}`).join("")}}`,
            );
    const T = (x: number, y: number, r = 0, z = 1, o = 1) =>
            `opacity:${o};transform:translate(${x}px,${y}px) rotate(${r}deg) scale(${z})`,
        pop = "cubic-bezier(.2,.8,.3,1.3)",
        io = "ease-in-out";
    k("mo-scene", [
        [0, "opacity:0"],
        [[0.2, WORDS], "opacity:1"],
        [[WORDS + 0.18, "to"], "opacity:0"],
    ]);
    const show = (n: string, t: number) =>
        k(n, [
            [[0, t], "opacity:0;transform:scale(.3)", pop],
            [[t + 0.28, "to"], "opacity:1;transform:none"],
        ]);
    /* cash out */
    k("co-roll", [
        [[0, 0.7], "transform:none", io],
        [[0.95, 1.3], "transform:translateY(-36px)", io],
        [[1.55, "to"], "transform:translateY(-72px)"],
    ]);
    k("co-up", [
        [0, T(0, 8, 0, 1, 0)],
        [0.35, T(0, 0)],
        [0.7, T(0, 0)],
        [0.85, T(0, -5)],
        [1.1, T(0, 0)],
        [1.3, T(0, 0)],
        [1.45, T(0, -5)],
        [[1.7, "to"], T(0, 0)],
    ]);
    k("co-hand", [
        [[0, 1.7], T(62, 92, 0, 1, 0), "ease-out"],
        [2.1, T(62, 60)],
        [2.3, T(62, 60, 0, 0.84)],
        [2.45, T(62, 60)],
        [[2.8, "to"], T(62, 92, 0, 1, 0)],
    ]);
    k("co-btn", [
        [[0, 2.25], "transform:none"],
        [2.33, "transform:scale(.93)"],
        [[2.5, "to"], "transform:none"],
    ]);
    k("co-paid", [
        [[0, 2.5], "opacity:0;transform:scale(.3)", "cubic-bezier(.2,.8,.3,1)"],
        [2.7, "opacity:1;transform:scale(1.08)"],
        [[2.85, "to"], "opacity:1;transform:none"],
    ]);
    [0, 1, 2, 3, 4, 5].forEach((i) =>
        k("co-b" + i, [
            [[0, 2.75 + i * 0.16], T(0, -95, i % 2 ? 14 : -14) + "", "cubic-bezier(.45,.05,.9,.6)"],
            [3.05 + i * 0.16, T(0, 0)],
            [3.12 + i * 0.16, T(0, -2)],
            [[3.2 + i * 0.16, "to"], T(0, 0)],
        ]),
    );
    /* 1: cut */
    k("p1-line", [
        [[0, 0.5], "opacity:0;transform:scaleY(0)"],
        [1, "opacity:1;transform:none"],
        [2, "opacity:1;transform:none"],
        [[2.15, "to"], "opacity:0;transform:none"],
    ]);
    k("p1-sc", [
        [[0, 0.9], T(0, 26, 0, 1, 0), "ease-out"],
        [1.15, T(0, 0)],
        [2.05, T(0, -56)],
        [[2.3, "to"], T(0, -80, 0, 1, 0)],
    ]);
    const snip = (n: string, a: number) =>
        k(n, [
            [[0, 1.1], `transform:rotate(${a}deg)`],
            ...[1.25, 1.55, 1.85].flatMap((t): Step[] => [
                [t, `transform:rotate(${a * 0.15}deg)`],
                [t + 0.15, `transform:rotate(${a}deg)`],
            ]),
            ["to", `transform:rotate(${a}deg)`],
        ]);
    snip("p1-s1", 22);
    snip("p1-s2", -22);
    k("p1-a", [
        [[0, 2.05], "transform:none", pop],
        [2.35, T(-6, -2, -9)],
        [2.6, T(-6, -2, -9), io],
        [[2.95, "to"], T(-5, -5, -5, 1.06)],
    ]);
    k("p1-b", [
        [[0, 2.05], "transform:none", pop],
        [2.35, T(6, 1, 8)],
        [2.6, T(6, 1, 8), io],
        [[2.95, "to"], T(5, -5, 4, 1)],
    ]);
    show("p-half", 2.95);
    show("p-on", 3.3);
    /* 2: pile */
    [0, 1, 2].forEach((i) => {
        const t = 1 + (2 - i) * 0.5,
            d = 10 + i * 20,
            a = `z-index:${i + 1};`,
            z = `z-index:${6 - i};`;
        k("p2-m" + i, [
            [[0, t], a + "transform:none", io],
            [t + 0.18, a + T(0, -5)],
            [t + 0.42, z + T(-50, -5), "ease-in"],
            [t + 0.66, z + T(-50, d)],
            [t + 0.72, z + T(-50, d - 2)],
            [[t + 0.78, "to"], z + T(-50, d)],
        ]);
    });
    k("p2-glow", [
        [[0, 0.5], "opacity:0"],
        [0.7, "opacity:1"],
        [0.95, "opacity:1"],
        [[1.1, "to"], "opacity:0"],
    ]);
    /* 3: slider */
    k("p3-knob", [
        [[0, 1.1], T(0, 0), io],
        [[2.3, "to"], T(46, 0)],
    ]);
    k("p3-fill", [
        [[0, 1.1], "transform:scaleX(.02)", io],
        [[2.3, "to"], "transform:none"],
    ]);
    k("p3-hand", [
        [[0, 0.6], T(5, 98, 0, 1, 0), "ease-out"],
        [0.95, T(5, 74)],
        [1.05, T(5, 74, 0, 0.88), io],
        [2.3, T(51, 74, 0, 0.88)],
        [2.45, T(51, 74)],
        [[2.8, "to"], T(51, 98, 0, 1, 0)],
    ]);
    k("p3-pc", [
        [[0, 1.15], "transform:none"],
        [1.4, "transform:translateY(-30px)"],
        [1.65, "transform:translateY(-60px)"],
        [1.9, "transform:translateY(-90px)"],
        [2.1, "transform:translateY(-120px)"],
        [[2.3, "to"], "transform:translateY(-150px)"],
    ]);
    k("p3-l", [
        [[0, 2.35], "transform:none", pop],
        [[2.65, "to"], T(-5, -2, -10, 1.06)],
    ]);
    k("p3-r", [
        [[0, 2.35], "transform:none", pop],
        [[2.65, "to"], "opacity:.55;transform:translate(3px,1px)"],
    ]);
    /* accumulator */
    const at = (i: number) => 0.45 + i * 0.55,
        stop: Step[] = [[[0, at(0) + 0.2], "transform:none", io]];
    [1, 2, 3, 4, 5].forEach((n) =>
        stop.push([
            n < 5 ? [at(n - 1) + 0.42, at(n) + 0.2] : [at(4) + 0.42, "to"],
            `transform:translateY(${-34 * n}px)`,
            n < 5 ? io : "",
        ]),
    );
    k("ac-roll", stop);
    [0, 1, 2, 3, 4].forEach((i) => {
        k("ac-c" + i, [
            [[0, at(i)], T(0, -80, i % 2 ? 25 : -25, 1, 0), "cubic-bezier(.45,.05,.9,.6)"],
            [at(i) + 0.28, T(0, 0)],
            [at(i) + 0.36, T(0, -3)],
            [[at(i) + 0.45, "to"], T(0, 0)],
        ]);
        k("ac-s" + i, [
            [[0, at(i) - 0.05], "transform:scaleY(0)", "ease-out"],
            [[at(i) + 0.2, "to"], "transform:none"],
        ]);
    });
    k("ac-pop", [
        [[0, 3.1], "transform:none;color:#fff"],
        [3.3, "transform:scale(1.2);color:#ffcf33"],
        [3.55, "transform:scale(1.02);color:#ffcf33"],
        [3.8, "transform:scale(1.14);color:#ffcf33"],
        [[4.05, "to"], "transform:scale(1.05);color:#ffcf33"],
    ]);
    /* 1 game loss: four right, one wrong, and the stake comes back */
    [0, 1, 2, 3, 4].forEach((i) => show("ls-p" + i, 0.4 + i * 0.3));
    k("ls-shake", [
        [[0, 1.9], "transform:none"],
        [1.97, "transform:translateX(-3px)"],
        [2.05, "transform:translateX(3px)"],
        [2.13, "transform:translateX(-2px)"],
        [2.2, "transform:translateX(2px)"],
        [[2.28, "to"], "transform:none"],
    ]);
    k("ls-arrow", [
        [[0, 2.3], "opacity:0;transform:rotate(200deg) scale(.5)", "cubic-bezier(.3,.8,.3,1)"],
        [[3, "to"], "opacity:1;transform:none"],
    ]);
    [0, 1, 2, 3].forEach((i) =>
        k("ls-b" + i, [
            [[0, 2.7 + i * 0.18], T(72, -26, 24, 1, 0), "ease-in"],
            [3.05 + i * 0.18, T(0, 0)],
            [3.12 + i * 0.18, T(0, -2)],
            [[3.2 + i * 0.18, "to"], T(0, 0)],
        ]),
    );
    /* boosts: a bolt strikes and the odds go up */
    const bolt = (n: string, t: number) =>
        k(n, [
            [
                [0, t - 0.18],
                "opacity:0;transform:translate(10px,-50px) scale(1.2)",
                "cubic-bezier(.5,0,1,.6)",
            ],
            [t, "opacity:1;transform:none"],
            [t + 0.16, "opacity:.35;transform:none"],
            [t + 0.26, "opacity:1;transform:none"],
            [t + 0.75, "opacity:1;transform:none"],
            [[t + 0.95, "to"], "opacity:0;transform:none"],
        ]);
    const roll = (n: string, ts: number[][], h: number) =>
        k(
            n,
            ts.map(([a, b], i): Step => [
                [a, b === 99 ? "to" : b],
                i ? `transform:translateY(${-h * i}px)` : "transform:none",
                io,
            ]),
        );
    const up = (n: string, t: number) =>
        [0, 1, 2].forEach((i) =>
            k(n + i, [
                [[0, t + i * 0.14], T(0, 16, 0, 1, 0), "ease-out"],
                [t + 0.3 + i * 0.14, T(0, 0)],
                [t + 0.9 + i * 0.14, T(0, 0)],
                [t + 1.05 + i * 0.14, T(0, -5)],
                [[t + 1.25 + i * 0.14, "to"], T(0, 0)],
            ]),
        );
    const hit = (n: string, t: number) =>
        k(n, [
            [[0, t], "transform:none;color:#fff"],
            [t + 0.1, "transform:scale(.9);color:#ffcf33"],
            [t + 0.35, "transform:scale(1.16);color:#ffcf33"],
            [[t + 0.6, "to"], "transform:none;color:#ffcf33"],
        ]);
    show("sb-pick", 0.35);
    show("sb-odd", 0.6);
    bolt("sb-bolt", 1.55);
    hit("sb-hit", 1.55);
    roll(
        "sb-roll",
        [
            [0, 1.6],
            [1.8, 1.95],
            [2.15, 2.3],
            [2.5, 99],
        ],
        34,
    );
    show("sb-was", 2.55);
    up("sb-c", 2.6);
    /* bet builder: three picks of one match click into one bet */
    [
        [-44, -52, -28],
        [0, -62, 16],
        [46, -52, 28],
    ].forEach(([x, y, a], i) => {
        const t = [0.45, 1.2, 1.95][i];
        k("bb-p" + i, [
            [[0, t], T(x, y, a, 1.1, 0), "cubic-bezier(.4,0,.8,.7)"],
            [t + 0.1, T(x * 0.8, y * 0.8, a * 0.8, 1.1)],
            [t + 0.38, T(i ? 4 : 0, 0)],
            [t + 0.46, T(i ? -1 : 0, 0)],
            [[t + 0.55, "to"], T(0, 0)],
        ]);
        k("bo-p" + i, [
            [[0, 0.3], T([-14, 0, 14][i], 0, 0, 1, 0), "cubic-bezier(.3,.8,.3,1)"],
            [[0.6, "to"], T(0, 0)],
        ]);
    });
    roll(
        "bb-roll",
        [
            [0, 0.75],
            [0.95, 1.5],
            [1.7, 2.25],
            [2.45, 99],
        ],
        34,
    );
    show("bb-ring", 2.5);
    show("bb-tick", 2.75);
    show("bo-odd", 0.55);
    bolt("bo-bolt", 1.5);
    hit("bo-hit", 1.5);
    roll(
        "bo-roll",
        [
            [0, 1.55],
            [1.75, 1.9],
            [2.1, 2.25],
            [2.45, 99],
        ],
        34,
    );
    show("bo-ring", 1.55);
    up("bo-c", 2.55);
    /* auto cash out: the amount climbs to the mark that was set, and pays out with no finger */
    k("au-hide", [
        [[0, 0.7], "transform:none", "linear"],
        [1.2, "transform:translateX(28px)"],
        [1.4, "transform:translateX(38px)"],
        [[2.35, "to"], "transform:translateX(112px)"],
    ]);
    show("au-goal", 0.35);
    roll(
        "au-roll",
        [
            [0, 0.95],
            [1.1, 1.35],
            [1.5, 1.7],
            [1.85, 2.05],
            [2.2, 99],
        ],
        36,
    );
    sheets.push(css.join("\n"));
}
const tick = (c: string) =>
    `<svg width="11" height="9" viewBox="0 0 13 11"><path d="M1.5 5.8l3.4 3.4 6.600-7.400" fill="none" stroke="${c}" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const blade = (n: string, f: number) =>
    `<svg viewBox="0 0 26 30" class="kx-k1" style="--k:kx-${n};transform-origin:50% 50%"><path d="M13 15L${f ? 10.2 : 15.8} 1.500L${f ? 15 : 11} 15z" fill="#e8f1fb" stroke="#0a1626" stroke-width="1.200" stroke-linejoin="round"/><path d="M13 15L${f ? 17.5 : 8.5} 22" stroke="#ff5a36" stroke-width="3" stroke-linecap="round"/><circle cx="${f ? 19 : 7}" cy="25" r="3.700" fill="none" stroke="#ff5a36" stroke-width="2.800"/></svg>`;
const half = (word: string, x: string, y: string) =>
        `<b class="kx-k1 kx-lab${[...word].length > 5 ? " kx-s" : ""}" style="--k:kx-p-half;${x};${y}">${esc(word)}${tick("#0a6b36")}</b>`,
    on = (x: string, y: string) =>
        `<b class="kx-k1 kx-still-on" style="--k:kx-p-on;${x};${y}"><b class="kx-lamp"></b></b>`;
const PAID = `<i class="kx-paid kx-k1" style="--k:kx-co-paid"><b class="kx-sum">250</b>${tick("#0a6b36").replace('width="11" height="9" ', "")}${[
    [16, 8],
    [58, 8],
    [37, 8],
    [16, 20],
    [58, 20],
    [37, 20],
]
    .map(
        ([x, y], i) =>
            `<b class="kx-bn kx-k1" style="--k:kx-co-b${i};left:${x}px;bottom:${y}px;background-image:var(--b${i % 3})"></b>`,
    )
    .join("")}</i>`;
const cash = (unit: string) =>
    `<i class="kx-scene"><b class="kx-sum"><b class="kx-roll kx-k1" style="--k:kx-co-roll"><b>120</b><b>180</b><b>250</b></b></b><svg class="kx-up kx-k1" style="--k:kx-co-up" viewBox="0 0 18 20"><path d="M9 1.500l7.500 8.500h-4.500v8.500H6V10H1.500z" fill="#2bea76"/></svg><b class="kx-btn kx-k1 ${size(unit, 10, 15)}" style="--k:kx-co-btn">${esc(unit)}</b><i class="kx-hand kx-k1" style="--k:kx-co-hand;left:0;top:0">${finger}</i>${PAID}</i>`;
const acca = (value: string) =>
    `<i class="kx-scene"><b class="kx-pct kx-k1${[...value].length > 6 ? " kx-l" : ""}" style="--k:kx-ac-pop"><b class="kx-roll kx-k1" style="--k:kx-ac-roll">${climb(
        value,
    )
        .map((x) => `<b>${esc(x)}</b>`)
        .join(
            "",
        )}</b></b>${[1, "X", 2, 1, 2].map((p, i) => `<b class="kx-step kx-k1" style="--k:kx-ac-s${i};left:${5 + i * 21}px;height:${3 + i * 3}px"></b><b class="kx-pickc kx-k1" style="--k:kx-ac-c${i};left:${5 + i * 21}px;bottom:${8 + i * 3}px">${p}</b>`).join("")}</i>`;
/* the steps are worked out from your own large words, so they always end on the real number */
const climb = (v: string) => {
    const m = String(v).match(/\d[\d,.]*/),
        n = m ? parseFloat(m[0].replace(/,/g, "")) : 0;
    return n
        ? [0, 0.02, 0.1, 0.3, 0.6]
              .map((x) => String(Math.round(n * x)) + (v.includes("%") ? "%" : ""))
              .concat(v.trim())
        : ["1", "2", "3", "4", "5", v];
};
const no =
        '<svg viewBox="0 0 10 10"><path d="M1.500 1.500l7 7M8.500 1.500l-7 7" stroke="#fff" stroke-width="2.600" stroke-linecap="round"/></svg>',
    boltI =
        '<svg viewBox="0 0 24 34"><path d="M14.500 1L2 19h8L8 33l14-20h-8.500z" fill="#ffe11a" stroke="#0a1626" stroke-width="1.800" stroke-linejoin="round"/></svg>',
    chev =
        '<svg viewBox="0 0 22 13"><path d="M2.500 10.500L11 3l8.500 7.500" fill="none" stroke="#2bea76" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const many = (a: string[], h: string) =>
    `<b class="kx-roll kx-k1" style="--k:kx-${h}">${a.map((x) => `<b>${x}</b>`).join("")}</b>`;
const loss = () =>
    `<i class="kx-scene">${[0, 1, 2, 3, 4].map((i) => `<b class="kx-lp kx-k1${i === 4 ? " kx-bad" : ""}" style="--k:kx-ls-p${i};left:${1 + i * 22}px">${i === 4 ? no : tick("#00a050").replace('width="11" height="9" ', "")}</b>`).join("")}<svg class="kx-again kx-k1" style="--k:kx-ls-arrow" viewBox="0 0 42 46"><path d="M33.500 13A16 16 0 1 0 37 25" fill="none" stroke="#ffcf33" stroke-width="5.500" stroke-linecap="round"/><path d="M38.500 4.500v12.500H26z" fill="#ffcf33" stroke="#ffcf33" stroke-width="2" stroke-linejoin="round"/></svg>${[
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
    ]
        .map(
            ([x, y], i) =>
                `<b class="kx-bn kx-k1" style="--k:kx-ls-b${i};width:30px;height:13px;left:${48 + x * 29 + y * 2}px;bottom:${12 + y * 11}px;background-image:var(--b${i % 3})"></b>`,
        )
        .join("")}</i>`;
const chevs = (n: string, x: number) =>
    [0, 1, 2]
        .map(
            (i) =>
                `<b class="kx-chev kx-k1" style="--k:kx-${n}${i};left:${x + i * 24}px;bottom:10px">${chev}</b>`,
        )
        .join("");
const single = () =>
    `<i class="kx-scene"><b class="kx-pk kx-k1" style="--k:kx-sb-pick">1</b><b class="kx-k1" style="--k:kx-sb-odd;left:33px;right:0;top:5px;height:34px"><b class="kx-odd kx-k1" style="--k:kx-sb-hit;left:0;right:0;top:0">${many(["1.50", "1.70", "1.90", "2.10"], "sb-roll")}</b></b><b class="kx-was kx-k1" style="--k:kx-sb-was;left:3px;bottom:12px">1.50</b>${chevs("sb-c", 38)}<b class="kx-k1" style="--k:kx-sb-bolt;left:40px;top:38px;width:34px;height:48px">${boltI}</b></i>`;
/* one bar cut into three pieces that fit into each other */
const piece = (i: number, n: string, t: string) => {
    const c = ["#ffcf33", "#ff7fb5", "#5fdcff"][i],
        L = i ? "V10.500a5 5 0 1 1 0 9V30" : "V30",
        R = i < 2 ? "V19.500a5 5 0 1 0 0-9V0" : "V0";
    return `<b class="kx-pz kx-k1" style="--k:kx-${n}${i};left:${1 + i * 36}px"><svg viewBox="0 0 42 30"><path d="M0 0${L}H36${R}z" fill="${c}" stroke="#0a1626" stroke-width="1.400" stroke-linejoin="round"/></svg><b style="${i ? "left:5px;width:31px" : ""}">${t}</b></b>`;
};
const flag =
    '<svg viewBox="0 0 14 18" style="left:10px;top:6px;width:14px;height:18px"><path d="M3 17V1.500" stroke="#152537" stroke-width="2.400" stroke-linecap="round"/><path d="M3 2l10 4-10 4z" fill="#e5142f" stroke="#152537" stroke-width="1"/></svg>';
const pieces = (n: string) => piece(0, n, "1") + piece(1, n, "2+") + piece(2, n, flag);
const builder = () =>
    `<i class="kx-scene">${pieces("bb-p")}<b class="kx-ring kx-k1" style="--k:kx-bb-ring"></b><b class="kx-odd kx-xx">${many(["&nbsp;", "2.4", "9.5", "48"], "bb-roll")}</b><b class="kx-k1 kx-still-on" style="--k:kx-bb-tick;right:2px;bottom:14px;width:20px">${tick("#2bea76")}</b></i>`;
const bboost = () =>
    `<i class="kx-scene">${pieces("bo-p")}<b class="kx-ring kx-k1" style="--k:kx-bo-ring;border-color:#ffe11a"></b><b class="kx-k1" style="--k:kx-bo-odd;left:2px;width:46px;bottom:6px;height:34px"><b class="kx-odd kx-k1" style="--k:kx-bo-hit;inset:0;text-align:center">${many(["24", "28", "32", "36"], "bo-roll")}</b></b>${chevs("bo-c", 48).replace(/left:(\d+)px/g, (m, x) => `left:${48 + (x - 48) * 0.84}px`)}<b class="kx-k1" style="--k:kx-bo-bolt;left:36px;top:12px;width:42px;height:60px">${boltI}</b></i>`;
const auto = () =>
    `<i class="kx-scene"><b class="kx-sum" style="right:5px">${many(["100", "140", "180", "220", "250"], "au-roll")}</b><b class="kx-chart"><svg viewBox="0 0 106 46"><path d="M2 41L18 33 30 36 46 25 58 28 76 15 84 18 100 7V46H2z" fill="#2bea76" fill-opacity=".22"/><path d="M2 41L18 33 30 36 46 25 58 28 76 15 84 18 100 7" fill="none" stroke="#2bea76" stroke-width="3.600" stroke-linecap="round" stroke-linejoin="round"/></svg><b class="kx-hide kx-k1" style="--k:kx-au-hide"></b></b><b class="kx-goal kx-k1" style="--k:kx-au-goal"></b>${PAID}</i>`;
const part = (o: number, word: string) =>
    `<i class="kx-scene">${
        o === 1
            ? `<i class="kx-half kx-hb kx-k1" style="--k:kx-p1-b"></i><i class="kx-half kx-ha kx-k1" style="--k:kx-p1-a"></i><b class="kx-cutline kx-k1" style="--k:kx-p1-line"></b><i class="kx-scis kx-k1" style="--k:kx-p1-sc">${blade("p1-s1", 0)}${blade("p1-s2", 1)}</i>${half(word, "left:5px", "bottom:6px")}${on("right:12px", "bottom:6px")}`
            : o === 2
              ? `<b class="kx-tray" style="left:7px"></b><b class="kx-tray" style="right:7px"></b>${[5, 4, 3].map((n) => `<b class="kx-bn" style="right:12px;bottom:${24 + (5 - n) * 10}px;background-image:var(--b${n % 3})"></b>`).join("")}${[2, 1, 0].map((n) => `<b class="kx-bn kx-k1" style="--k:kx-p2-m${2 - n};right:12px;bottom:${54 + (2 - n) * 10}px;background-image:var(--b${n})"></b>`).join("")}<b class="kx-k1" style="--k:kx-p2-glow;right:7px;bottom:54px;width:46px;border-top:2.4px dashed #ffcf33"></b>${half(word, "left:3px", "bottom:3px")}${on("right:15px", "bottom:3px")}`
              : `<i class="kx-coin2"><i class="kx-r kx-k1" style="--k:kx-p3-r"></i><i class="kx-l kx-k1" style="--k:kx-p3-l"></i></i><b class="kx-pc"><b class="kx-roll kx-k1" style="--k:kx-p3-pc"><b>0%</b><b>10%</b><b>20%</b><b>30%</b><b>40%</b><b>50%</b></b></b><b class="kx-track2"><b class="kx-k1" style="--k:kx-p3-fill"></b></b><b class="kx-knob kx-k1" style="--k:kx-p3-knob;left:9px"></b>${half(word, "right:4px", "top:40px")}<i class="kx-hand kx-k1" style="--k:kx-p3-hand;left:0;top:0">${finger}</i>`
    }</i>`;
const BOX = { cash, part, acca, loss, single, builder, bboost, auto };

/** What the box of a card shows. W and H are the size that its words give a box of money or gifts. */
export type Box = {
    kind: string;
    value: string;
    unit: string;
    word: string;
    id: string;
    W: number;
    H: number;
};
const crate = ({ kind, id, W, H }: Box) => {
    const ps = lay(kind === "gifts" ? "gift" : "money", W, H),
        pile = "kx-" + id;
    return (
        walls(W, H) +
        `<b class="kx-air"><b class="kx-pile ${pile}">${ps.map((p) => `<i style="width:${p.w.toFixed(1)}px;height:${p.h.toFixed(1)}px;background-image:var(--${p.k}${p.a});${rest(p)}"></i>`).join("")}</b></b><b class="kx-fog"></b>` +
        glass(W, H) +
        `<style>${moves(ps, pile)}</style>`
    );
};
const scenes: Record<string, (b: Box) => string> = {
    money: crate,
    gifts: crate,
    score: (b) => board(b.word),
    edit_pick: (b) => bet(1, b.word),
    edit_stake: (b) => bet(2, b.word),
    cash_out: (b) => cash(b.unit),
    auto_cash_out: auto,
    half_cut: (b) => part(1, b.word),
    half_pile: (b) => part(2, b.word),
    half_slide: (b) => part(3, b.word),
    climb: (b) => acca(b.value),
    money_back: loss,
    boost: single,
    build: builder,
    build_boost: bboost,
};
export const boxes = Object.keys(scenes);
export const scene = (b: Box) => scenes[b.kind]?.(b) || "";
/** The movements, one style element for the whole page. */
export const sheet = sheets.join("\n");
