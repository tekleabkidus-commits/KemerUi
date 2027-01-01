// Made-up visitors of a betting website for tests/load.sh: as many a minute as
// asked for, each with the requests of a real visit. A new visitor comes at the
// set time, also when the server is slow. Only for a server on this computer.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import http from "node:http";

const [data, kind, rate, minutes, redis, database] = process.argv.slice(2);
if (process.env.GITHUB_ACTIONS !== "true") throw Error("Only on a disposable CI computer");
const { brand, code, text, owners } = JSON.parse(data);
const SITE = "https://betting.example";
const live = kind !== "none";
const signed = kind === "signed";
const TAPS_REDEEM = 0.1;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const between = (from, to) => from + Math.random() * (to - from);
const agent = new http.Agent({ keepAlive: true, maxSockets: 3000, scheduling: "lifo" });

/** How long answers take, in steps of 5%. */
const step = (ms) => Math.round(Math.log(Math.max(ms, 0.1) * 10) / Math.log(1.05));
const kinds = {};
let open = 0;
const sum = { visits: 0, asked: 0, failed: 0, missed: 0, wrong: 0, seen: 0 };
function ask(name, visitor, { path = name, body, site } = {}) {
    const row = (kinds[name] ||= { n: 0, failed: 0, times: {}, why: {} });
    sum.asked++;
    row.n++;
    const fail = (why) => {
        row.failed++;
        sum.failed++;
        row.why[why] = (row.why[why] || 0) + 1;
        return null;
    };
    // So many are waiting that a real server would have closed its door.
    if (open > 6000) return fail("no place");
    open++;
    const began = performance.now();
    return new Promise((done) => {
        const end = (value) => {
            if (!done) return;
            open--;
            const key = step(performance.now() - began);
            row.times[key] = (row.times[key] || 0) + 1;
            done(value);
            done = null;
        };
        const data = body && new URLSearchParams(body).toString();
        const request = http.request(
            {
                host: "127.0.0.1",
                port: 8080,
                agent,
                method: data ? "POST" : "GET",
                path: `/embed/promo/${brand}/${path}`,
                headers: {
                    Host: "kemer.example",
                    "X-Forwarded-For": visitor.address,
                    "User-Agent": visitor.browser,
                    "Accept-Encoding": "gzip",
                    ...((site || data) && { Origin: site ? SITE : "https://kemer.example" }),
                    ...(data && {
                        "Content-Type": "application/x-www-form-urlencoded",
                        "Content-Length": data.length,
                    }),
                },
            },
            (response) => {
                response.resume();
                response.on("end", () => {
                    if (response.statusCode >= 300) return end(fail(response.statusCode));
                    end(response.headers["content-length"] || true);
                });
                response.on("error", () => end(fail("cut")));
            },
        );
        // The script on the website and the frame don't wait longer.
        request.setTimeout(8000, () => request.destroy(Error("8 seconds")));
        request.on("error", (error) => end(fail(error.code || error.message)));
        request.end(data);
    });
}

async function visit() {
    sum.visits++;
    const n = sum.visits;
    const visitor = {
        address: `10.${(Math.random() * 64) | 0}.${(Math.random() * 256) | 0}.${(Math.random() * 256) | 0}`,
        browser: "Made-up phone " + ((Math.random() * 300) | 0),
    };
    // One in a hundred has a code of their own. The others come back now and then.
    const player =
        n % 100 === 0
            ? "made-up-" + (1 + ((Math.random() * owners) | 0))
            : "4" + String((Math.random() * 2e6) | 0).padStart(7, "0");
    const until = performance.now() + between(60000, 300000);
    const who = (site) => ask("player", visitor, { body: { player }, site });
    const script = (async () => {
        if ((await ask("state", visitor, { site: true })) && signed) await who(true);
    })();
    await wait(between(100, 600));
    await ask("widget", visitor);
    if (signed) await who();
    if (live) {
        await wait(between(1500, 4000));
        sum.seen++;
        void ask("count", visitor, { body: { code, step: "seen" } });
        await script;
        await wait(between(500, 6000));
        await ask(signed ? "own" : "popup", visitor);
        if (signed) await who();
        if (Math.random() < TAPS_REDEEM) {
            await wait(between(1000, 5000));
            void ask("count", visitor, { body: { code, step: "pressed" } });
            await ask("state", visitor, { site: true });
            if (signed) {
                await who(true);
                await wait(between(500, 1500));
                const result = Math.random() < 0.5 ? "ok" : "deposit";
                await ask("redeemed", visitor, {
                    body: { player, code: text, result },
                    site: true,
                });
            }
        }
    }
    // The widget asks about once a minute while the page is open.
    for (;;) {
        await wait(between(45000, 60000));
        if (performance.now() > until || over) return;
        await ask("view", visitor);
    }
}

const group = (path, name) => {
    try {
        return readFileSync(`/sys/fs/cgroup/${path}/${name}`, "utf8");
    } catch {
        return "";
    }
};
const places = {
    server: "load.slice",
    database: `system.slice/docker-${execFileSync("docker", ["inspect", "-f", "{{.Id}}", database], { encoding: "utf8" }).trim()}.scope`,
    cache: `system.slice/docker-${execFileSync("docker", ["inspect", "-f", "{{.Id}}", redis], { encoding: "utf8" }).trim()}.scope`,
};
const used = (place) => +(/usage_usec (\d+)/.exec(group(places[place], "cpu.stat"))?.[1] || 0);
const memory = () =>
    Math.round(+(/^anon (\d+)/m.exec(group(places.server, "memory.stat"))?.[1] || 0) / 1e6);
const kept = () =>
    /used_memory_human:(\S+)/.exec(
        execFileSync("docker", ["exec", redis, "redis-cli", "info", "memory"], {
            encoding: "utf8",
        }),
    )[1];
const cut = (row, part) => {
    const all = Object.entries(row.times).sort((a, b) => a[0] - b[0]);
    let left = all.reduce((n, [, m]) => n + m, 0) * part;
    for (const [key, n] of all) if ((left -= n) <= 0) return (1.05 ** key / 10).toFixed(1);
};

// What one answer weighs on its way to a phone.
const first = { address: "10.99.0.1", browser: "First" };
for (const name of [
    "state",
    "view",
    "widget",
    ...(live ? ["popup"] : []),
    ...(signed ? ["own"] : []),
]) {
    const size = execFileSync(
        "curl",
        [
            "-s",
            "-o",
            "/dev/null",
            "-H",
            "Accept-Encoding: gzip",
            "-w",
            "%{http_code} %{size_download} %{size_header}",
            `http://127.0.0.1:8080/embed/promo/${brand}/${name}`,
        ],
        { encoding: "utf8" },
    );
    console.log("ROW size", name, size);
}
if (signed)
    for (let i = 0; i < 20; i++) await ask("player", first, { body: { player: "4999999" + i } });
Object.keys(kinds).forEach((name) => delete kinds[name]);
Object.assign(sum, { asked: 0, failed: 0 });

let over = false;
const gap = 60000 / rate;
const began = performance.now();
let due = began;
const end = began + minutes * 60000;
const line = setInterval(() => {
    // Never fewer visitors because the server is slow.
    while (due <= performance.now() && due < end) {
        void visit();
        due += gap;
    }
}, 5);
let before = {
    ...sum,
    server: used("server"),
    database: used("database"),
    cache: used("cache"),
    at: began,
};
const total = { ...before };
let most = 0;
const report = () => {
    const now = {
        ...sum,
        server: used("server"),
        database: used("database"),
        cache: used("cache"),
        at: performance.now(),
    };
    const time = (now.at - before.at) / 1000;
    const busy = (name) => ((now[name] - before[name]) / 1e6 / time).toFixed(2);
    most = Math.max(most, memory());
    console.log(
        `ROW minute ${Math.round((now.at - began) / 60000)}: visits ${now.visits - before.visits}, requests a second ${Math.round((now.asked - before.asked) / time)}, failed ${now.failed - before.failed}, waiting ${open}, processors: server ${busy("server")} database ${busy("database")} cache ${busy("cache")}, server memory ${memory()} MB, cache ${kept()}`,
    );
    before = now;
};
const clock = setInterval(report, 60000);
await wait(minutes * 60000 + 200);
over = true;
clearInterval(line);
clearInterval(clock);
const last = {
    server: used("server"),
    database: used("database"),
    cache: used("cache"),
    at: performance.now(),
};
const time = (last.at - total.at) / 1000;
const busy = (name) => ((last[name] - total[name]) / 1e6 / time).toFixed(2);
console.log(
    `ROW all ${kind}: visits ${sum.visits} (${Math.round((sum.visits / time) * 60)} a minute), requests ${sum.asked} (${Math.round(sum.asked / time)} a second), failed ${sum.failed} (${((100 * sum.failed) / sum.asked).toFixed(2)}%), processors: server ${busy("server")} database ${busy("database")} cache ${busy("cache")}, most memory ${most} MB, cache ${kept()}`,
);
for (const [name, row] of Object.entries(kinds))
    console.log(
        `ROW ${name}: ${row.n}, failed ${row.failed} ${JSON.stringify(row.why)}, half ${cut(row, 0.5)} ms, 95% ${cut(row, 0.95)} ms, 99% ${cut(row, 0.99)} ms`,
    );
await wait(10000);
if (live) {
    // Every "seen" arrives in the database, once.
    const inside = execFileSync(
        "php",
        [new URL("load-seed.php", import.meta.url).pathname, "counted", brand, code],
        { encoding: "utf8" },
    );
    console.log(
        `ROW seen: sent ${sum.seen}, failed ${kinds.count.failed}, in the database ${inside}`,
    );
}
process.exit();
