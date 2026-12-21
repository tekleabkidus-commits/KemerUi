import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Page } from "../resources/js/render.tsx";
import { modules } from "../resources/js/model.ts";
const folder = "contracts/examples/modules/";
for (const m of modules.slice(0, 28))
    test(m.id + " " + m.type_key, () => {
        const n = JSON.parse(
            fs.readFileSync(folder + m.id + "_" + m.type_key + ".json"),
        );
        for (const { key } of m.variants) {
            n.variant = key;
            const html = renderToStaticMarkup(
                React.createElement(Page, {
                    lang: "en",
                    snapshot: { document: { nodes: [n] } },
                }),
            );
            assert.ok(html.includes(m.type_key + " " + key), key);
            assert.ok(!html.includes("<footer"));
        }
    });
