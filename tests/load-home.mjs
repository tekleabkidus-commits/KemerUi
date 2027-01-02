// Made-up visitors of a published page for tests/load-home.sh. Each asks for the
// page, eight of its pictures and, as an open page does, its state. Halfway the
// next version goes live. Only for a server on this computer.
import { execFile, execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import http from "node:http";

const [data, rate, seconds, number] = process.argv.slice(2);
if (process.env.GITHUB_ACTIONS !== "true") throw Error("Only on a disposable CI computer");
const { brand, page, pictures } = JSON.parse(data);
const agent = new http.Agent({ keepAlive: true, maxSockets: 3000, scheduling: "lifo" });
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const kinds = {};
const versions = [];
let open = 0, visits = 0, wrong = 0;
function ask(kind, path, check) {
    const row = (kinds[kind] ||= { times: [], failed: {} });
    const fail = (why) => void (row.failed[why] = (row.failed[why] || 0) + 1);
    if (open > 4000) return fail("no place");
    open++;
    const began = performance.now();
    const at = Date.now();
    return new Promise((done) => {
        const end = () => (open--, done());
        const request = http.get(
            { host: "127.0.0.1", port: 8080, agent, path, timeout: 20000, headers: { Host: "kemer.example", "X-Forwarded-Proto": "https", "Accept-Encoding": "gzip", "Sec-Fetch-Dest": kind === "page" ? "iframe" : "empty", Referer: "https://betting.example/" } },
            (answer) => {
                const parts = [];
                answer.on("data", (part) => parts.push(part));
                answer.on("end", () => {
                    row.times.push(performance.now() - began);
                    if (answer.statusCode !== 200) fail(answer.statusCode);
                    else if (!check(Buffer.concat(parts), answer, at)) wrong++;
                    end();
                });
            },
        );
        request.on("timeout", () => request.destroy(Error("timeout")));
        request.on("error", (error) => (fail(error.code || error.message), end()));
    });
}
const { gunzipSync } = await import("node:zlib");
const text = (bytes, answer) => (answer.headers["content-encoding"] === "gzip" ? gunzipSync(bytes) : bytes).toString();
async function visit() {
    visits++;
    await ask("page", `/embed/pages/${page}?instance_id=${randomUUID()}&parent=https%3A%2F%2Fbetting.example`, (bytes, answer, at) => {
        const html = text(bytes, answer);
        versions.push([at, Number(/<title>Version (\d+)\./.exec(html)?.[1])]);
        return html.endsWith("</html>") && !answer.headers["set-cookie"];
    });
    const first = Math.floor(Math.random() * 4);
    await Promise.all([
        ...Array.from({ length: 8 }, (_, i) => pictures[(first + i * 3) % pictures.length]).map((one) =>
            ask("picture", `/media/${one.id}/640`, (bytes) => createHash("md5").update(bytes).digest("hex") === one.hash)),
        ask("state", `/public/v1/status/${page}`, (bytes, answer) => JSON.parse(text(bytes, answer)).state === "active"),
    ]);
}
const used = () => Number(/usage_usec (\d+)/.exec(readFileSync("/sys/fs/cgroup/load.slice/cpu.stat", "utf8"))[1]) / 1e6;
const began = Date.now(), cpu = used(), running = [];
let live = null;
setTimeout(() => execFile("php", ["tests/load-home.php", "publish", brand, page, String(+number + 1)], (error, out) => (live = error ? NaN : Number(out))), seconds * 500);
for (let n = 0; Date.now() - began < seconds * 1000; ) {
    const due = ((Date.now() - began) / 60000) * rate;
    while (n < due) n++, running.push(visit());
    await wait(5);
}
const busy = (used() - cpu) / ((Date.now() - began) / 1000);
await Promise.race([Promise.all(running), wait(25000)]);
const at = (times, part) => times[Math.min(times.length - 1, Math.floor(times.length * part))]?.toFixed(1);
console.log(`\n${rate} a minute: ${visits} visits in ${seconds} s, processors used ${busy.toFixed(2)} of 2, wrong answers ${wrong}`);
for (const [kind, { times, failed }] of Object.entries(kinds)) {
    times.sort((a, b) => a - b);
    console.log(`${kind}: ${times.length} answers, half in ${at(times, 0.5)} ms, 95% in ${at(times, 0.95)} ms, 99% in ${at(times, 0.99)} ms, longest ${at(times, 1)} ms, failed ${JSON.stringify(failed)}`);
}
const old = versions.filter(([, v]) => v === +number).map(([at]) => at), fresh = versions.filter(([, v]) => v === +number + 1).map(([at]) => at);
console.log(`next version: first seen ${Math.min(...fresh) - live} ms after it went live, old one last given ${Math.max(...old) - live} ms after, other versions ${versions.length - old.length - fresh.length}`);
const kept = process.env.KEPT;
if (kept) {
    const size = execFileSync("sh", ["-c", "du -sk storage/framework/cache/kept | cut -f1; find storage/framework/cache/kept -type f | wc -l"]).toString().trim().split("\n");
    console.log(`kept files: ${size[1]}, ${size[0]} KB`);
    const failed = Object.values(kinds).reduce((sum, { failed }) => sum + Object.values(failed).reduce((a, b) => a + b, 0), 0);
    if (wrong || failed || !fresh.length || Math.max(...old) - live > 6000) process.exitCode = 1;
}
process.exit();
