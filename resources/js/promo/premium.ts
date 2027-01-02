/**
 * The three premium designs of personal codes: a bonus for one player, as a
 * pop-up and as a widget. The artwork is drawn in code, like that of the
 * designs for everyone.
 */
import words from "../../../contracts/promo_personal.json";
import { esc, inside, poly, rnd, svg } from "./art";
import { say } from "./fixed";
import { moving } from "./moving";
import {
    action,
    beside,
    bonusBox,
    closedBox,
    countdown,
    depositBox,
    depositGo,
    info,
    money,
    resultBox,
    resultIcon,
    type Result,
    type Show,
} from "./view";

export interface Words {
    chip: string;
    title: string;
    line: string;
    button: string;
    /** Colors of the brand's own, and another moving background. */
    background?: string;
    text?: string;
    heading?: string;
    code_box?: string;
    code?: string;
    button_color?: string;
    button_text?: string;
    backdrop?: string;
}
/** A bonus that belongs to one player ID. */
export interface Own {
    kind: "own";
    id: string;
    player: string;
    code: string;
    amount: number;
    design: string;
    words: Words;
    /** Words from the Excel file, in place of the line of the design. */
    message: string | null;
    rule: string | null;
    ends_at: string;
    backdrop?: string | null;
}
type Seen = Pick<Own, "player" | "amount">;
export interface Premium {
    id: string;
    /** What the Design column of the Excel file calls it. */
    excel: string;
    name: string;
    about: string;
    words: Words;
}
export const premium: Premium[] = words.designs;

// prettier-ignore
const ros=(cx: number, cy: number, R: number, a: number, k: number, n: number, gap: number) =>{let s='';for(let j=0;j<n;j++){s+='M';for(let i=0;i<=96;i++){const t=i/96*2*Math.PI,r=R-j*gap+a*Math.sin(k*t+j*.42);s+=(cx+r*Math.cos(t)).toFixed(1)+' '+(cy+r*Math.sin(t)).toFixed(1)+(i<96?'L':'')}}return s};
// prettier-ignore
const ROS=[ros(0,0,250,16,12,6,17),ros(82,6,92,9,12,8,10)];
// prettier-ignore
const crown=(x: number, y: number, s: number, f: string) =>`<g transform="translate(${x} ${y}) scale(${s})" fill="${f}"><path d="M-34 20L-42-14L-20 2L0-28L20 2L42-14L34 20Z"/><path d="M-34 25H34V32H-34Z"/><circle cx="-43" cy="-19" r="5"/><circle cy="-34" r="5.5"/><circle cx="43" cy="-19" r="5"/></g>`;
const SCENE = 'x="-300" y="-300" width="1080" height="1080"';
// prettier-ignore
const GART: Record<string, (u: string, r: Seen) => string> = {
vip:(u,r)=>svg(`<defs><radialGradient id="${u}a" gradientUnits="userSpaceOnUse" cx="240" cy="180" r="330"><stop offset="0" stop-color="#4a3a22"/><stop offset=".55" stop-color="#1c1712"/><stop offset="1" stop-color="#0d0c0b"/></radialGradient><linearGradient id="${u}g" x1="0" y1="0" x2="1" y2=".5"><stop offset="0" stop-color="#a97b38"/><stop offset=".3" stop-color="#f9e8bd"/><stop offset=".55" stop-color="#d9b06a"/><stop offset=".8" stop-color="#fbefcd"/><stop offset="1" stop-color="#a97b38"/></linearGradient><linearGradient id="${u}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a3631"/><stop offset=".45" stop-color="#171412"/><stop offset="1" stop-color="#2a2521"/></linearGradient><clipPath id="${u}c"><rect x="-150" y="-94" width="300" height="188" rx="15"/></clipPath></defs>
<rect ${SCENE} fill="url(#${u}a)"/><path transform="translate(240 236)" d="${ROS[0]}" fill="none" stroke="#e2bd78" stroke-width=".8" opacity=".3"/>
<g transform="translate(252 262) rotate(9)"><rect x="-150" y="-94" width="300" height="188" rx="15" fill="#000" opacity=".5" transform="translate(6 16)"/><rect x="-150" y="-94" width="300" height="188" rx="15" fill="url(#${u}g)"/><rect x="-141" y="-85" width="282" height="170" rx="10" fill="none" stroke="#8a6128" stroke-width="1.5"/></g>
<g transform="translate(236 234) rotate(-9)"><rect x="-150" y="-94" width="300" height="188" rx="15" fill="#000" opacity=".55" transform="translate(4 14)"/><rect x="-150" y="-94" width="300" height="188" rx="15" fill="url(#${u}b)"/><g clip-path="url(#${u}c)"><path d="${ROS[1]}" fill="none" stroke="#e2bd78" stroke-width=".9" opacity=".42"/><path d="M-60-110L-150 110H-196L-106-110Z" fill="#fff" opacity=".07"/><path d="M-20-110L-110 110H-124L-34-110Z" fill="#fff" opacity=".07"/></g><rect x="-149" y="-93" width="298" height="186" rx="14" fill="none" stroke="url(#${u}g)" stroke-width="3"/>
${crown(-98,-46,.72,`url(#${u}g)`)}<text x="-128" y="40" font-family="'Playfair Display',Georgia,serif" font-weight="800" font-size="66" letter-spacing="3" fill="url(#${u}g)">VIP</text><text x="-126" y="74" font-family="Sora,sans-serif" font-weight="700" font-size="15" letter-spacing="2" fill="#ecd09a">${esc(r.player)}</text><text x="130" y="76" text-anchor="end" font-family="'Playfair Display',Georgia,serif" font-weight="800" font-size="30" fill="url(#${u}g)">1%</text></g>
<g fill="#fbefcd">${[[64,150,9],[418,152,12],[404,356,8],[84,352,10]].map(([x,y,s])=>`<polygon points="${poly(4,s,s*.18,x,y)}"/>`).join('')}</g>`),
gift:(u,r)=>svg(`<defs><radialGradient id="${u}a" gradientUnits="userSpaceOnUse" cx="240" cy="215" r="340"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="#ffe3ea"/><stop offset="1" stop-color="#f6a9be"/></radialGradient><linearGradient id="${u}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e23a6d"/><stop offset="1" stop-color="#a40d3b"/></linearGradient><linearGradient id="${u}g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e2b45c"/><stop offset=".45" stop-color="#fff1c9"/><stop offset="1" stop-color="#c98f33"/></linearGradient></defs><rect ${SCENE} fill="url(#${u}a)"/>
<g fill="#fff" opacity=".6">${Array.from({length:12},(_,i)=>{const a=i*Math.PI/6+.1;return `<path d="M240 250L${(240+620*Math.cos(a)).toFixed(0)} ${(250+620*Math.sin(a)).toFixed(0)}L${(240+620*Math.cos(a+.2)).toFixed(0)} ${(250+620*Math.sin(a+.2)).toFixed(0)}Z"/>`}).join('')}</g>
<path d="M-120 330C20 250 40 420 150 392S330 440 420 380S560 330 660 390V780H-120Z" fill="#ee8aa6" opacity=".55"/><path d="M-120 384C40 330 90 440 230 412S420 430 660 400V780H-120Z" fill="#d44a75" opacity=".5"/>
${(q=>Array.from({length:30},()=>{const x=20+q()*440,y=60+q()*230,w=5+q()*6;return `<ellipse cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" rx="${w.toFixed(1)}" ry="${(w*.48).toFixed(1)}" transform="rotate(${(q()*180).toFixed(0)} ${x.toFixed(0)} ${y.toFixed(0)})" fill="${['#c91a50','#e2b45c','#f27a9b','#fff'][Math.floor(q()*4)]}"/>`}).join(''))(rnd(52))}
<ellipse cx="244" cy="388" rx="142" ry="13" fill="#7d0a2c" opacity=".35"/><path d="M126 276H354V300H126Z" fill="#6d0826"/>
<g transform="rotate(-3 240 250)"><rect x="160" y="172" width="164" height="150" rx="13" fill="#d88ba1" transform="translate(4 5)"/><rect x="160" y="172" width="164" height="150" rx="13" fill="#fff"/><rect x="169" y="181" width="146" height="132" rx="8" fill="none" stroke="url(#${u}g)" stroke-width="3"/><text x="242" y="240" text-anchor="middle" font-family="Sora,sans-serif" font-weight="800" font-size="${Math.min(46,190/Math.max(3,money(r.amount).length)).toFixed(0)}" fill="#a80f3e">${money(r.amount)}</text><text x="242" y="266" text-anchor="middle" font-family="'Noto Sans Ethiopic',sans-serif" font-weight="800" font-size="20" fill="#a80f3e">ብር</text></g>
<path d="M136 288H344V374Q344 384 334 384H146Q136 384 136 374Z" fill="url(#${u}b)"/><path d="M284 288H344V374Q344 384 334 384H270Q290 340 284 288Z" fill="#7d0a2c" opacity=".35"/><path d="M136 288H344V297H136Z" fill="#7d0a2c" opacity=".35"/><path d="M221 288H259V384H221Z" fill="url(#${u}g)"/>
<g transform="translate(236 134) rotate(-13)"><path d="M-116-16H116V20Q116 24 112 24H-112Q-116 24-116 20Z" fill="url(#${u}b)"/><path d="M-116 14H116V20Q116 24 112 24H-112Q-116 24-116 20Z" fill="#7d0a2c" opacity=".4"/><path d="M-116-16H116V-10H-116Z" fill="#f38aa6" opacity=".7"/><path d="M-19-16H19V24H-19Z" fill="url(#${u}g)"/><path d="M-4-18C-20-62-84-66-80-34C-77-14-30-12-4-18Z" fill="url(#${u}g)"/><path d="M4-18C20-62 84-66 80-34C77-14 30-12 4-18Z" fill="#dba348"/><path d="M-10-22C-26-46-62-52-62-36C-61-24-32-20-10-22Z" fill="#a8702a"/><path d="M10-22C26-46 62-52 62-36C61-24 32-20 10-22Z" fill="#94601f"/><rect x="-13" y="-32" width="26" height="22" rx="8" fill="url(#${u}g)"/></g>`),
gem:(u)=>svg(`<defs><radialGradient id="${u}a" gradientUnits="userSpaceOnUse" cx="240" cy="215" r="330"><stop offset="0" stop-color="#2b9aa8"/><stop offset=".5" stop-color="#0a5562"/><stop offset="1" stop-color="#04303a"/></radialGradient><linearGradient id="${u}s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7f98a0"/><stop offset=".35" stop-color="#fbffff"/><stop offset=".6" stop-color="#b9ccd2"/><stop offset="1" stop-color="#6f8a93"/></linearGradient></defs><rect ${SCENE} fill="url(#${u}a)"/>
<g fill="#bff6fb" opacity=".09">${Array.from({length:14},(_,i)=>{const a=i*Math.PI/7+.06;return `<path d="M240 220L${(240+640*Math.cos(a)).toFixed(0)} ${(220+640*Math.sin(a)).toFixed(0)}L${(240+640*Math.cos(a+.17)).toFixed(0)} ${(220+640*Math.sin(a+.17)).toFixed(0)}Z"/>`}).join('')}</g>
${[-1,1].map(m=>`<g transform="translate(240 236) scale(${m} 1)"><path d="M20 148A150 150 0 0 0 128-84" fill="none" stroke="#c9dbe0" stroke-width="3"/>${Array.from({length:9},(_,i)=>{const a=1.2-i*.225,x=150*Math.cos(a),y=150*Math.sin(a),g=a*57.3-90,s=1-i*.045;return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${g.toFixed(0)}) scale(${(s*.86).toFixed(2)})"><g transform="rotate(38)"><path d="M0 0C10-15 32-17 46 0C32 13 12 12 0 0Z" fill="#f4fdff"/><path d="M0 0C14 1 30 2 46 0C32 13 12 12 0 0Z" fill="#a3bdc5"/></g><g transform="rotate(-38)"><path d="M0 0C10-15 32-17 46 0C32 13 12 12 0 0Z" fill="#f4fdff"/><path d="M0 0C14 1 30 2 46 0C32 13 12 12 0 0Z" fill="#a3bdc5"/></g></g>`}).join('')}</g>`).join('')}
<ellipse cx="240" cy="376" rx="98" ry="17" fill="#02222a" opacity=".7"/><path d="M158 352V364Q240 392 322 364V352Z" fill="url(#${u}s)"/><ellipse cx="240" cy="352" rx="82" ry="15" fill="#eefbfd"/><ellipse cx="240" cy="352" rx="60" ry="9" fill="#8fd9e2"/>
<g transform="translate(240 224)" stroke="#fff" stroke-opacity=".75" stroke-width="1.2" stroke-linejoin="round">${[['-124,-26 -70,-78 -62,-26','#8fe9ee'],['-70,-78 0,-78 -62,-26','#e6feff'],['0,-78 62,-26 -62,-26','#b4f3f6'],['0,-78 70,-78 62,-26','#74d6e0'],['70,-78 124,-26 62,-26','#3b97a8'],['-124,-26 -62,-26 0,122','#5cc4d2'],['-62,-26 0,-26 0,122','#c9f9fb'],['0,-26 62,-26 0,122','#6bcbd8'],['62,-26 124,-26 0,122','#22788a']].map(([p,c])=>`<polygon points="${p}" fill="${c}"/>`).join('')}<path d="M-58-70L-22-70L-50-46Z" fill="#fff" stroke="none" opacity=".9"/></g>
<g fill="#fff">${[[170,140,17],[330,166,11],[92,120,8],[398,110,10],[300,120,6],[70,300,7],[414,306,8]].map(([x,y,s])=>`<polygon points="${poly(4,s,s*.16,x,y)}"/>`).join('')}</g>`)};
// prettier-ignore
const GCROP: Record<string, string[]> ={vip:['66 40 348 420','66 128 340 226','44 120 400 246'],gift:['66 46 348 420','52 60 376 330','-7 58 495 336'],gem:['66 40 348 420','76 116 328 280','20 104 440 292']};

let count = 0;
/** A picture, cropped for the pop-up, or for the widget on a phone or a computer. */
const art = (view: Own, crop: number, name = "") =>
    inside(GCROP[view.design][crop], () =>
        GART[view.design]("g" + ++count, view).replace(
            "<svg",
            "<svg" + (name && ` class="${name}"`),
        ),
    );
/** The picture on the button that chooses a design. */
export const sample = (design: string) =>
    art({ design, player: "10000001", amount: 500 } as Own, 2);

// prettier-ignore
const PERSON='<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 4-6 8-6s8 2 8 6"/></svg>';
// prettier-ignore
const CROWN='<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 18L3 7l5 4 4-6 4 6 5-4-2 11z"/></svg>';
const chip = (view: Own) =>
    `<span class="only">${view.design === "vip" ? CROWN : PERSON}${esc(view.words.chip)}</span>`;

/** The end of the story of a code: its title, and the box in place of the code. */
const ends: Record<string, [string, string, string, (view: Own) => string]> = {
    ok: ["ok", "እንኳን ደስ አለዎት!", "ተሳክቷል!", (view) => `${money(view.amount)} ብር ቦነስዎ ገብቷል።`],
    // The website has one answer for a code that is taken, over or wrong.
    fail: ["fail", "ኮዱ አልሰራም", "ጣቢያው ኮዱን አልተቀበለም።", () => "ከዚህ በፊት ተጠቅመውበት ሊሆን ይችላል።"],
    used: ["used", "ይህ ኮድ ጥቅም ላይ ውሏል", "አስቀድሞ ተወስዷል።", () => "ኮዱ የሚሰራው አንድ ጊዜ ብቻ ነው።"],
    expired: ["used", "የዚህ ቦነስ ጊዜ አልፏል", "ኮዱ ከእንግዲህ አይሰራም።", () => ""],
};
const over = (view: Own, show: Show): Result | undefined =>
    show.had
        ? undefined
        : show.result && ends[show.result]
          ? show.result
          : show.now >= Date.parse(view.ends_at) && show.result !== "load"
            ? "expired"
            : undefined;

function box(view: Own, show: Show, end?: Result): string {
    if (!end) return resultBox(show.result!, show.said);
    const [look, , text, small] = ends[end];
    return `<div class="res ${look}" role="status"><i>${resultIcon(look)}</i><span>${text}${small(view) ? `<small>${small(view)}</small>` : ""}</span></div>`;
}
const amount = (view: Own) =>
    `<div class="gam" style="--al:${Math.max(3, money(view.amount).length * 0.72 + 1.3).toFixed(2)}"><b>${money(view.amount)}</b> ብር</div>`;

/** The code and its button, or what became of them. `more`: another bonus is waiting. */
function parts(view: Own, show: Show, popup: boolean, more: boolean): string {
    const end = over(view, show);
    if (show.had)
        return `<div class="gco had" style="--cl:${Math.max(9, view.code.length + 1)}">${esc(view.code)}</div>${closedBox(view)}`;
    if (!end && !show.result)
        return `<div class="gco" style="--cl:${Math.max(9, view.code.length + 1)}">${esc(view.code)}</div>${action("gbt", esc(view.words.button.replaceAll("{amount}", money(view.amount))), view.code, show)}`;
    if (!end && show.result === "deposit") {
        const go = depositGo("gbt", show);
        return `${depositBox(show)}<div class="acts">${go}${action(go ? "gbt alt" : "gbt", esc(view.words.button.replaceAll("{amount}", money(view.amount))), view.code, show)}</div>`;
    }
    return (
        box(view, show, end) +
        (!end
            ? ""
            : more
              ? '<button type="button" class="gbt" data-next>ሌላ ቦነስም አለዎት፣ ይክፈቱ</button>'
              : popup
                ? '<button type="button" class="gbt alt" data-close>ዝጋ</button>'
                : "")
    );
}
const ruleOf = (view: Own) =>
    view.rule ? `<p class="grl">${info}<span>${esc(view.rule)}</span></p>` : "";
const until = (view: Own, show: Show) =>
    `${say("ends")} ${countdown("span", "", view.ends_at, show.now, "line")}`;

/** The colors that can be changed: their name, what they paint, and what they are in each design. */
export const tints: [keyof Words, string, string, Record<string, string>][] = [
    ["background", "Background", "gb", { vip: "#0d0c0b", gift: "#fffafb", gem: "#04303a" }],
    ["text", "Text", "gi", { vip: "#f4ecdb", gift: "#48101f", gem: "#e2f8fb" }],
    ["heading", "Title", "gh", { vip: "#ecd09a", gift: "#a80f3e", gem: "#ffffff" }],
    ["code_box", "Code box", "gc", { vip: "#171512", gift: "#ffffff", gem: "#e9fcff" }],
    ["code", "Code", "gct", { vip: "#f6dfae", gift: "#a80f3e", gem: "#06404c" }],
    ["button_color", "Button", "gf", { vip: "#e2bd78", gift: "#c91a50", gem: "#9be3f3" }],
    ["button_text", "Button text", "gft", { vip: "#1d1406", gift: "#ffffff", gem: "#04262e" }],
];
const tint = (own: Words) =>
    tints
        .filter(([key]) => own[key])
        // The amount is painted with the button's color as a picture, so a plain color is one too.
        .map(
            ([key, , name]) =>
                `--${name}:${key === "button_color" ? `linear-gradient(${esc(own[key])},${esc(own[key])})` : esc(own[key])}`,
        )
        .join(";");

/** The gift box stays as long as there is a bonus to have. */
const boxOf = (view: Own, show: Show, end?: Result) =>
    end && end !== "ok" ? "" : bonusBox(view.design, show, view.backdrop || view.words.backdrop);

export function ownPopup(view: Own, show: Show, more = true): string {
    const end = over(view, show);
    const off = end && end !== "ok" ? " off" : "";
    return `<div class="g g-${esc(view.design)}${off}" lang="am" style="${tint(view.words)}"><div class="gin"><div class="gart">${art(view, 0)}</div>${moving(view.design, view.backdrop || view.words.backdrop, true)}<div class="gbody">${chip(view)}${beside(`<h3>${esc(end ? ends[end][1] : view.words.title)}</h3>${amount(view)}`, boxOf(view, show, end))}${end ? "" : `<p class="gs">${esc(view.message || view.words.line)}</p>`}${parts(view, show, true, more)}<p class="gmeta"><span>${say("player")} <b>${esc(view.player)}</b></span>${end ? "" : `<span>${until(view, show)}</span>`}</p>${end ? "" : ruleOf(view)}</div></div></div>`;
}

export function ownWidget(view: Own, show: Show, more = true): string {
    const end = over(view, show);
    const off = end && end !== "ok" ? " off" : "";
    const gone = end || show.had;
    const rule = gone ? "" : ruleOf(view);
    const box = show.had ? "" : boxOf(view, show, end);
    return `<div class="yf" lang="am"><div class="y y-${esc(view.design)}${rule ? " yr" : ""}${box && " bx"}${off}" style="${tint(view.words)}"><div class="yart">${art(view, 1, "m")}${art(view, 2, "d")}</div>${moving(view.design, view.backdrop || view.words.backdrop)}<div class="yt">${chip(view)}<h3>${esc(end ? ends[end][1] : view.words.title)}</h3>${amount(view)}<p>${gone ? `መለያ <b>${esc(view.player)}</b>` : until(view, show)}</p></div><div class="yc">${parts(view, show, false, more)}${box}</div>${rule}</div></div>`;
}
