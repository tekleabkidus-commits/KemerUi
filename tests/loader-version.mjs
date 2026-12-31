import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { loaderSum, loaderVersion, outdated } from "../resources/js/loader-version.ts";

test("A changed loader gets a new version, so that browsers drop their old copy", () => {
    const file = fs.readFileSync("public/embed/v1/loader.js");
    const sum = createHash("sha256").update(file).digest("hex");
    assert.equal(
        loaderSum,
        sum,
        "Raise the version in loader.js and loader-version.ts, then set loaderSum to " + sum,
    );
    assert.match(file.toString(), new RegExp("const version = " + loaderVersion + ";"));
});

test("Only an older loader is replaced", () => {
    assert.equal(outdated(["resize"]), true);
    assert.equal(outdated(undefined), true);
    assert.equal(outdated(["resize", "loader-" + (loaderVersion - 1)]), true);
    assert.equal(outdated(["resize", "loader-" + loaderVersion]), false);
    assert.equal(outdated(["resize", "loader-" + (loaderVersion + 1)]), false);
});
