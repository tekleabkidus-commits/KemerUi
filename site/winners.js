/* The winners widget: six designs from one list. html(design, rows, words) gives the markup; no design loads anything of its own but the small game pictures. */
const WORDS = {
  en: { title: "Top winners of the day", short: "Daily winners", where: "Fast Games", birr: "birr", more: n => `+${n} more`, best: "Best win of the day", play: g => `Play ${g}`, day: "January 1", month: "December", top: "Top winners of the month", shortm: "Monthly winners", won: "WON", see: "See Fast Games", load: "Bringing the winners", cols: ["#", "Game", "Player", "Time", "Birr won"] },
  am: { title: "የዕለቱ ከፍተኛ አሸናፊዎች", short: "የዕለቱ አሸናፊዎች", where: "ፈጣን ጨዋታዎች", birr: "ብር", more: n => `+${n} ተጨማሪ`, best: "የዕለቱ ከፍተኛ", play: g => `${g} ተጫወት`, day: "ጃንዋሪ 1", month: "ዲሴምበር", top: "የወሩ ከፍተኛ አሸናፊዎች", shortm: "የወሩ አሸናፊዎች", won: "አሸነፈ", see: "ጨዋታዎቹን ይመልከቱ", load: "አሸናፊዎችን በማምጣት ላይ", cols: ["#", "ጨዋታ", "ተጫዋች", "ሰዓት", "ያሸነፈው ብር"] }
};
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const money = n => Math.floor(n).toLocaleString("en-US");
const other = { pic: "", a: "#0a7a46", b: "#023d22", c: "#ffd94a", art: "cup" };
const game = g => GAMES[g] || other;
const pic = r => `<img src="${game(r.g).pic}" alt="${esc(r.g)}" width="288" height="192" loading="lazy">`;

/* One player, one place: the best win stands, the others are counted and never added up. */
function people(raw) {
  const all = new Map();
  [...raw].sort((x, y) => y[2] - x[2]).forEach(([p, g, a, t]) => { const one = all.get(p); one ? one.n++ : all.set(p, { p, g, a, t, n: 0 }); });
  return [...all.values()];
}

const CUP = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M12 8h24v12a12 12 0 0 1-24 0z" fill="#ffd94a"/><path d="M12 8h9v23.600a12 12 0 0 1-9-11.600z" fill="#ffeb9c"/><path d="M12 12H5c0 9 3 13 9 14M36 12h7c0 9-3 13-9 14" fill="none" stroke="#ffd94a" stroke-width="3"/><path d="M21 31h6v6h-6z" fill="#e0a800"/><path d="M14 37h20v5H14z" fill="#ffd94a"/></svg>`;
const ART = {
  jet: `<svg viewBox="-46 0 276 124" aria-hidden="true"><path d="M12 70-44 60 12 76z" fill="#ffd23a"/><path d="M12 72-20 67 12 75z" fill="#fff"/><path d="m22 64-18-36h22l34 30z" fill="#ffc21a"/><path d="M74 62 44 10h28l66 46z" fill="#ffd23a"/><path d="M74 62 44 10h9l44 50z" fill="#fff0b0"/><path d="M8 66C60 42 128 36 222 60 150 82 70 88 8 78z" fill="#fff"/><path d="M8 72c70 2 140-2 214-12C150 82 70 88 8 78z" fill="#bcc4f0"/><path d="M132 49c16-8 38-4 50 4-16 3-34 4-54 4z" fill="#2b1a8c"/><path d="M137 49c10-5 22-5 30-2l-32 6z" fill="#7d8cff"/><path d="m86 74-30 42h26l58-46z" fill="#ffb800"/></svg>`,
  plane: `<svg viewBox="0 0 236 132" aria-hidden="true"><path d="m22 62-16-40h22l26 32z" fill="#ffe3c2"/><path d="M14 64C44 42 150 32 196 44c8 6 8 30 0 36C150 96 56 92 14 72z" fill="#fff"/><path d="M14 68c60 8 130 6 186-8 0 10-1 17-4 20C150 96 56 92 14 72z" fill="#f0c9b4"/><path d="M92 42c6-16 34-20 46-4z" fill="#5c0313"/><path d="M98 40c6-9 16-11 24-9l-8 7z" fill="#ff8d9c"/><path d="M72 76h84l-26 20H56z" fill="#ffb9a0"/><path d="M78 40h74l10-10H92z" fill="#ffe3c2"/><path d="M118 92v16" stroke="#ffe3c2" stroke-width="5"/><circle cx="118" cy="114" r="10" fill="#3a0008"/><circle cx="118" cy="114" r="4" fill="#ffe3c2"/><path d="M198 52h10c8 2 8 18 0 20h-10z" fill="#ffd23a"/><ellipse class="prop" cx="214" cy="62" rx="5" ry="44" fill="#fff" opacity=".8"/></svg>`,
  balls: `<svg viewBox="0 0 220 140" aria-hidden="true">${[[58, 84, 48, "#ffd23a", "#d99a00", 7], [140, 58, 42, "#35b8ff", "#0a6fc2", 24], [176, 108, 28, "#ff6a3d", "#b93408", 31]].map(([x, y, r, c, d, n]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${d}"/><circle cx="${x - r * .07}" cy="${y - r * .08}" r="${r * .92}" fill="${c}"/><circle cx="${x}" cy="${y}" r="${r * .5}" fill="#fff"/><text x="${x}" y="${y + r * .2}" text-anchor="middle" font-size="${r * .56}" font-weight="800" fill="#2a1140">${n}</text><ellipse cx="${x - r * .38}" cy="${y - r * .58}" rx="${r * .24}" ry="${r * .13}" fill="#fff" opacity=".85" transform="rotate(-32 ${x - r * .38} ${y - r * .58})"/>`).join("")}</svg>`,
  cup: CUP
};

const head = w => `<header><h3>${w.title}</h3><p>${w.where}<span>${w.day}</span></p></header>`;
const plus = (r, w) => r.n ? `<em>${w.more(r.n)}</em>` : "";

const DESIGNS = {
  /* 1 The podium */
  podium(rows, w) {
    const step = (r, k) => r ? `<li class="s${k}"><span class="tile">${pic(r)}</span><b>${money(r.a)}<em>${w.birr}</em></b><small>${esc(r.p)}</small><i><u>${k}</u></i></li>` : "";
    return `<section class="w1"><div class="beam"></div><div class="stage">${head(w)}<ol class="pod">${step(rows[1], 2)}${step(rows[0], 1)}${step(rows[2], 3)}</ol></div>
      <ol class="rest" start="4">${rows.slice(3, 8).map((r, k) => `<li><u>${k + 4}</u>${pic(r)}<span>${esc(r.p)}<small>${esc(r.g)} · ${r.t}</small></span><b>${money(r.a)} <small>${w.birr}</small></b></li>`).join("")}</ol></section>`;
  },
  /* 2 Paid slips, a row that slides */
  slips(rows, w) {
    return `<section class="w2">${head(w)}<div class="slide"><ol>${rows.map((r, k) => `<li><a class="slip"><span class="face">${pic(r)}<u>${k + 1}</u></span><span class="paper"><b>${money(r.a)}</b><i>${w.birr}</i><span class="by">${esc(r.p)}${plus(r, w)}</span><small>${esc(r.g)}<time>${r.t}</time></small></span></a></li>`).join("")}</ol></div></section>`;
  },
  /* 3 The departure board */
  board(rows, w) {
    const flap = (s, n, end, c = "") => { s = String(s); s = (end ? s.padStart(n) : s.padEnd(n)).slice(0, n); return `<span class="fl ${c}" aria-label="${esc(s.trim())}">${[...s].map((x, i) => `<i style="--i:${i}">${x === " " ? "" : esc(x)}</i>`).join("")}</span>`; };
    return `<section class="w3">${head(w)}<div class="grid"><div class="cols">${w.cols.map((c, i) => `<span class="c${i}">${c}</span>`).join("")}</div>
      <ol>${rows.slice(0, 5).map((r, k) => `<li style="--r:${k}"><u>${k + 1}</u>${pic(r)}${flap(r.g.toUpperCase(), 10, 0, "g")}${flap(r.p, 9, 0, "p")}${flap(r.t, 5, 0, "t")}${flap(money(r.a), 7, 1, "m")}</li>`).join("")}</ol></div></section>`;
  },
  /* 4 The live strip, one line high */
  strip(rows, w) {
    const all = rows.map(r => `<li>${pic(r)}<span><b>${money(r.a)} <small>${w.birr}</small></b><small>${esc(r.p)} · ${esc(r.g)}</small></span></li>`).join("");
    return `<section class="w4"><div class="tag">${CUP}<span>${w.short}<small>${w.day}</small></span></div><div class="flow"><ol>${all}</ol><ol aria-hidden="true">${all}</ol></div></section>`;
  },
  /* 5 One winner at a time */
  spot(rows, w) {
    const five = rows.slice(0, 5);
    return `<section class="w5" data-n="0">${five.map((r, k) => { const g = game(r.g); return `<article class="${k ? "" : "on"}" style="--a:${g.a};--b:${g.b};--c:${g.c}"><svg class="curve" viewBox="0 0 400 200" preserveAspectRatio="none" aria-hidden="true"><path d="M0 200C170 196 290 150 400 14V200z" fill="#fff" opacity=".1"/><path class="line" pathLength="1" d="M0 200C170 196 290 150 400 14" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="3" vector-effect="non-scaling-stroke"/></svg><div class="art ${g.art}">${ART[g.art]}</div>
      <div class="say"><p class="tp">${w.title}<small>${w.day}</small></p><p class="who"><u>${k + 1}</u>${esc(r.p)}<small>${esc(r.g)} · ${r.t}</small></p><p class="big"><b data-to="${Math.floor(r.a)}">${money(r.a)}</b><small>${w.birr}</small></p></div></article>`; }).join("")}
      <div class="thumbs">${five.map((r, k) => `<button type="button" data-k="${k}" aria-label="${k + 1}: ${esc(r.g)}, ${money(r.a)}">${pic(r)}<span>${money(r.a)}</span><i></i></button>`).join("")}</div></section>`;
  },
  /* 6 The best of each game */
  games(rows, w, raw) {
    const by = new Map(); [...raw].sort((x, y) => y[2] - x[2]).forEach(([p, g, a, t]) => { if (!by.has(g)) by.set(g, new Map()); const m = by.get(g); m.has(p) || m.set(p, { p, g, a, t }); });
    return `<section class="w6">${head(w)}<div class="slide"><ol>${[...by].slice(0, 4).map(([g, m]) => { const q = game(g), r = [...m.values()]; return `<li style="--a:${q.a};--b:${q.b};--c:${q.c}"><div class="art ${q.art}">${ART[q.art]}</div><h4>${esc(g)}</h4><p class="best"><small>${w.best}</small><b>${money(r[0].a)}<em>${w.birr}</em></b><span>${esc(r[0].p)} · ${r[0].t}</span></p><ul>${r.slice(1, 3).map(x => `<li><span>${esc(x.p)}</span><b>${money(x.a)}</b></li>`).join("")}</ul><a class="go">${w.play(esc(g))}</a></li>`; }).join("")}</ol></div></section>`;
  }
};

const CROWN = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M5 14l10 9 9-15 9 15 10-9-4 22H9z" fill="#00703a"/><path d="M5 14l10 9 9-15v28H9z" fill="#0b8f52"/><path d="M9 39h30v4H9z" fill="#00502a"/><circle cx="5" cy="13" r="3" fill="#00703a"/><circle cx="24" cy="7" r="3" fill="#00703a"/><circle cx="43" cy="13" r="3" fill="#00703a"/></svg>`;
/* Daily and monthly as one widget, daily on top. A list that is gone closes its own half. */
const PAIR = {
  strip(w, day, month) {
    const line = (raw, k, icon, name, when) => { const all = people(raw).map(r => `<li>${pic(r)}<span><b>${money(r.a)} <small>${w.birr}</small></b><small>${esc(r.p)} · ${k === "month" ? (w === WORDS.am ? esc(r.t.replace("Dec", "ዲሴም")) : esc(r.t)) : esc(r.g)}</small></span></li>`).join(""); return `<div class="line ${k}"><div class="tag">${icon}<span>${name}<small>${when}</small></span></div><div class="flow"><ol>${all}</ol><ol aria-hidden="true">${all}</ol></div></div>`; };
    return `<section class="w7">${line(day, "day", CUP, w.short, w.day)}${line(month, "month", CROWN, w.shortm, w.month)}</section>`;
  },
  podium(w, day, month) {
    const one = (raw, v, gold) => `<div class="half ${gold ? "month" : "day"}">${DESIGNS.podium(people(raw), v)}</div>`;
    return `<section class="w8">${one(day, w)}${one(month.map(r => w === WORDS.am ? [r[0], r[1], r[2], r[3].replace("Dec", "ዲሴም")] : r), { ...w, title: w.top, day: w.month }, 1)}</section>`;
  }
};

const Winners = {
  pair(style, lang) { return PAIR[style](WORDS[lang], RAW, MONTH); },
  html(design, raw, lang) { const w = WORDS[lang]; return DESIGNS[design](people(raw), w, raw); },
  loading(design, lang) { return `<section class="wl l-${design}" role="status"><i></i><span>${WORDS[lang].load}</span></section>`; },
  /* What moves: the spotlight changes its winner every 5 seconds, and only while it is in view. */
  live(el) {
    const s = el.querySelector(".w5"); if (!s) return () => {};
    const calm = matchMedia("(prefers-reduced-motion:reduce)").matches; let k = 0, timer = 0, seen = false, raf = 0;
    const show = (n, hand) => {
      k = n; s.querySelectorAll("article").forEach((a, i) => a.classList.toggle("on", i === n)); s.querySelectorAll(".thumbs button").forEach((b, i) => { b.classList.toggle("on", i === n); b.setAttribute("aria-pressed", i === n); });
      const b = s.querySelectorAll(".big b")[n], to = +b.dataset.to; cancelAnimationFrame(raf);
      if (!calm && seen) { const t0 = performance.now(); raf = requestAnimationFrame(function f(t) { const p = Math.min(1, (t - t0) / 900); b.textContent = money(to * (1 - (1 - p) ** 4)); if (p < 1) raf = requestAnimationFrame(f); else b.textContent = money(to); }); } else b.textContent = money(to);
      clearTimeout(timer); if (!calm && seen) timer = setTimeout(() => show((k + 1) % s.querySelectorAll("article").length), hand ? 9000 : 5000);
    };
    const click = e => { const b = e.target.closest("[data-k]"); if (b) show(+b.dataset.k, true); }; s.addEventListener("click", click);
    const io = new IntersectionObserver(l => { const now = l.at(-1).isIntersecting; if (now !== seen) { seen = now; s.classList.toggle("run", seen); if (seen) show(k); else clearTimeout(timer); } }, { threshold: .2 }); io.observe(s); show(0);
    return () => { io.disconnect(); clearTimeout(timer); cancelAnimationFrame(raf); };
  }
};
