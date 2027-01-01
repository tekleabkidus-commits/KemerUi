// A made-up betting website: it opens its own pop-up on every visit, as a page
// builder does, and it has a promo code form behind a route of its own. The
// names in the form are those that were seen on the real website.
import http from "node:http";

/** Where the close button of the website's own pop-up can be. */
const buttons = {
    plain: "<button data-x>×</button>",
    icon: '<a class="btn-close" data-x style="display:block;width:20px;height:20px"></a>',
    aria: '<div aria-label="Close" data-x style="width:20px;height:20px"></div>',
    wrap: '<div class="popup-close"><span><button data-x>×</button></span></div>',
    beside: "<button data-x>×</button>",
    nested: "<button data-x>×</button>",
    late: "",
    none: "",
};
const text = (value) => JSON.stringify(value).replaceAll("<", "\\u003c");

/** Everything here runs in the page. */
function website(kind, buttons, popup, form) {
    const $ = (id) => document.getElementById(id);
    Object.assign(window, {
        ...{ flash: 0, away: 0, sent: [], plays: 0, cash: 0 },
        first: location.href,
    });
    // Does anybody see the empty pop-up, or lose the page, in even one picture?
    (function look() {
        for (const layer of document.querySelectorAll(".layer")) {
            const css = getComputedStyle(layer);
            if (css.display !== "none" && css.visibility === "visible") window.flash++;
        }
        if (getComputedStyle($("game")).visibility !== "visible") window.away++;
        requestAnimationFrame(look);
    })();
    window.signin = () => {
        const layer = document.createElement("div");
        layer.id = "signin";
        layer.style.cssText = "position:fixed;inset:0;background:#fff;z-index:900";
        layer.innerHTML = '<button id="signin-x">done</button>';
        layer.firstChild.onclick = () => layer.remove();
        document.body.append(layer);
    };
    // What the website keeps about a player who is signed in. Only the ID is ours to read.
    window.enter = (id) =>
        sessionStorage.setItem(
            "player",
            JSON.stringify({
                id,
                name: "PRIVATE-NAME",
                email: "PRIVATE-MAIL",
                token: "PRIVATE-KEY",
            }),
        );
    window.answer = (answers) => (form.answers = answers);
    window.leave = () => sessionStorage.removeItem("player");
    window.openPopup = () => {
        const root = document.createElement("div");
        const box = `<div style="position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);background:#fff;width:300px;min-height:80px"><header>${buttons[kind]}</header><section class="slot"></section></div>`;
        const dark = "position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:";
        root.innerHTML =
            kind === "beside"
                ? `<div class="layer" style="${dark}4999"></div><div class="layer modal" style="position:fixed;left:50%;top:40%;z-index:5000">${box}</div>`
                : `<div class="layer" style="${dark}5000">${box}</div>`;
        (kind === "nested" ? $("app") : document.body).append(root);
        document.body.style.overflow = "hidden";
        const wire = () =>
            root.querySelectorAll("[data-x]").forEach((button) => {
                button.onclick = () => {
                    window.closed_ = (window.closed_ || 0) + 1;
                    root.remove();
                    document.body.style.overflow = "";
                };
            });
        wire();
        if (kind === "late")
            setTimeout(() => {
                const button = document.createElement("button");
                button.textContent = "✕";
                button.dataset.x = "";
                root.querySelector("header").append(button);
                wire();
            }, 700);
        // A page builder adds the pasted code after the page has loaded.
        const code = document.createElement("template");
        code.innerHTML = popup;
        for (const node of [...code.content.childNodes]) {
            if (node.tagName !== "SCRIPT") root.querySelector(".slot").append(node);
            else {
                const script = document.createElement("script");
                script.textContent = node.textContent;
                root.querySelector(".slot").append(script);
            }
        }
    };
    if (popup) setTimeout(window.openPopup, 100);

    // The promo code form. It opens by its route, without loading the page again.
    const block = $("block").innerHTML;
    const route = () => {
        // The real website draws the page behind its form again, so the frames on it start anew.
        if (form.redraws) {
            const here = location.pathname === "/";
            if (!here) $("block").innerHTML = "";
            else if (!$("block").innerHTML) setTimeout(() => ($("block").innerHTML = block), 150);
        }
        const wanted = /\/popup\/(promocodes|login)$/.exec(location.pathname)?.[1];
        $("modal-root").innerHTML = "";
        if (!wanted) return;
        if (form.signedOut && wanted === "promocodes")
            return (
                history.replaceState(null, "", "/en/sport/popup/login?returnUrl=promocodes"),
                route()
            );
        const layer = (inside) =>
            `<div style="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:800"><div style="margin:60px auto;width:300px;background:#fff;color:#111;padding:20px"><div class="tb--modal-close"><i class="digi_icon-close"></i>close</div>${inside}</div></div>`;
        if (wanted === "login")
            return void ($("modal-root").innerHTML = layer(
                '<h2>Login</h2><input name="login"><input name="password" type="password"><input type="button" value="Login">',
            ));
        setTimeout(() => {
            $("modal-root").innerHTML = layer(
                form.changed
                    ? "<h2>Bonuses</h2>"
                    : '<h2>Promo code</h2><input name="promoCode" type="text" placeholder="Enter your promo code" value=""><div class="tb--promo-form__cta"><input type="button" class="btn" value="Activate"></div><div id="answer"></div>',
            );
            const box = document.querySelector('input[name="promoCode"]');
            if (!box) return;
            // Like React: only an input event tells the form about a new value.
            let value = "";
            box.addEventListener("input", () => (value = box.value));
            document.querySelector(".tb--promo-form__cta input").onclick = () => {
                window.sent.push(value);
                const [answer, good] = form.answers?.[value] || [form.answer, form.good];
                setTimeout(() => {
                    box.value = value = "";
                    // A code that works opens a window over the form. One that asks for more is not that window.
                    if (answer && good) {
                        const won = document.createElement("div");
                        won.className = "won";
                        won.innerHTML = `<div style="position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:820"></div><div style="position:fixed;left:40px;right:40px;top:180px;height:300px;background:#22304a;z-index:821;text-align:center"><button>✕</button><p><svg width="60" height="60"><circle cx="30" cy="30" r="28" fill="#fff"/></svg></p><p>${answer}</p>${good === "ask" ? '<input name="phone">' : ""}<button class="got">Got It</button></div>`;
                        for (const button of won.querySelectorAll("button"))
                            button.onclick = () => won.remove();
                        $("modal-root").append(won);
                    } else if (answer)
                        $("answer").innerHTML =
                            `<div class="tb--notice-wrapper"><div class="tb--notice-container"><div class="tb--notice-content tb--notice-error"><div class="tb--notice-error_sub"><i class="digi_icon-close"></i><span>${answer}</span></div></div></div></div>`;
                    // After some answers the website closes its form, and stands on the page of that form.
                    if (form.closes && answer && !good)
                        setTimeout(() => {
                            history.replaceState(null, "", "/en/sport");
                            route();
                        }, form.closes);
                }, 250);
            };
        }, 200);
    };
    addEventListener("popstate", route);
    route();
}

/**
 * Serve the website. `options` can change while it runs: `popup` and `script`
 * are the codes that the owner pasted, `widget` is the frame, and `form` says
 * how the website's own promo code form answers, to every code or to each one
 * in `form.answers`.
 */
export function betting(port, options) {
    const server = http.createServer((request, response) => {
        const kind = new URL(request.url, "http://localhost").searchParams.get("kind") || "plain";
        response.setHeader("Content-Type", "text/html; charset=utf-8");
        response.end(
            `<!doctype html><html lang="am"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Betting website</title>${options.script || ""}</head><body style="margin:0;background:#17325f;color:#eaf1ff;font-family:sans-serif"><div id="app"><button id="chat" aria-label="Close chat" onclick="window.wrong=1">x</button><h1>PAGE-TEXT welcome to the betting website with sport, casino and live games</h1><button id="game" onclick="window.plays++">game</button> <button id="login" onclick="signin()">sign in</button> <input id="search"><a href="#x">a</a><a href="#y">b</a><a href="#z">c</a>${options.cashier ? `<button onclick="window.cash++"><i></i><span>${options.cashier}</span></button>` : ""}<div style="height:${options.above || 0}px"></div><div id="block">${options.widget || ""}</div><p style="height:3000px">long page</p></div><div id="modal-root"></div><script>(${website})(${text(kind)},${text(buttons)},${text(options.popup || "")},${text(options.form || {})})</script></body></html>`,
        );
    });
    return new Promise((done) => server.listen(port, () => done(server)));
}
