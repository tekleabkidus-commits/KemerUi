import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { loaderSum, loaderVersion, unnumbered } from "../resources/js/loader-version.ts";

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

test("Only a loader that does not introduce itself is replaced by the frame", () => {
    assert.equal(unnumbered(["resize"]), true);
    assert.equal(unnumbered(undefined), true);
    assert.equal(unnumbered(["resize", "loader-" + loaderVersion]), false);
});
