import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Page } from "../resources/js/render.tsx";
import {
  hasPresentation,
  presentation,
} from "../resources/js/design-renderer.tsx";
import { node } from "../resources/js/model.ts";
import {
  designGroups,
  promotionPresets,
} from "../resources/js/starter-content.ts";

const render = (draft, props = {}) =>
  renderToStaticMarkup(
    React.createElement(Page, {
      lang: "en",
      select: () => {},
      snapshot: { document: { nodes: [draft] } },
      ...props,
    }),
  );

for (const group of designGroups) {
  test(
    group.module_id +
      " independently renders every approved design/motion combination",
    () => {
      for (const design of group.designs) {
        for (const motion of group.animations) {
          const draft = node(
            group.type_key,
            group.variant,
            design.key,
            motion.key,
          );
          const html = render(draft);
          assert.ok(
            html.includes(`data-design="${design.key}"`),
            `${design.key}/${motion.key}`,
          );
          assert.ok(
            html.includes(`data-motion="${motion.key}"`),
            `${design.key}/${motion.key}`,
          );
          assert.ok(html.includes('data-custom-design="true"'));
          assert.ok(!html.includes("NaN"));
        }
      }
    },
  );
}

test("per-card design and animation overrides inherit independently and accept explicit none", () => {
  const draft = node("promotion_collection", "cards_carousel", "neon", "float");
  draft.content.items = draft.content.items.slice(0, 4);
  draft.content.items[0].design_preset = "ticket";
  draft.content.items[1].animation_style = "none";
  draft.content.items[2].design_preset = null;
  draft.content.items[2].animation_style = "shine";
  draft.content.items[3].design_preset = "standard";
  draft.content.items[3].animation_style = null;
  const markup = render(draft);
  const options = [
    ...markup.matchAll(/data-design="([^"]+)" data-motion="([^"]+)"/g),
  ].map((m) => m.slice(1));
  assert.deepEqual(options, [
    ["ticket", "float"],
    ["neon", "none"],
    ["neon", "shine"],
    ["standard", "float"],
  ]);
  assert.deepEqual(
    presentation("promotion_collection", draft.content, {
      design_preset: "not-a-preset",
      animation_style: "not-a-motion",
    }),
    {
      design: "standard",
      motion: "none",
      treatment: "circle",
    },
  );
});

test("absent presentation fields preserve ordinary registered rendering", () => {
  for (const group of designGroups) {
    const file = `contracts/examples/modules/${group.module_id}_${group.type_key}.json`;
    const draft = JSON.parse(fs.readFileSync(file, "utf8"));
    draft.variant = group.variant;
    delete draft.content.design_preset;
    delete draft.content.animation_style;
    if (group.collection)
      for (const item of draft.content[group.collection] || []) {
        delete item.design_preset;
        delete item.animation_style;
        delete item.artwork_preset;
      }
    assert.equal(hasPresentation(group.type_key, draft.content), false);
    assert.ok(!render(draft).includes("data-custom-design"));
  }
});

test("each requested promotion remains visible and has its bundled artwork in both languages", () => {
  for (const design of ["neon", "ticket", "depth", "panorama"]) {
    const draft = node(
      "promotion_collection",
      "cards_carousel",
      design,
      "shine",
    );
    draft.content.autoplay = false;
    for (const lang of ["en", "am"]) {
      const html = render(draft, { lang });
      assert.equal((html.match(/data-promotion=/g) || []).length, 13);
      assert.equal((html.match(/class="kd-promo-atlas"/g) || []).length, 13);
      for (const preset of promotionPresets)
        assert.ok(html.includes(preset.title));
      assert.ok(html.includes("first-promotions.webp"));
      assert.ok(html.includes("expanded-promotions.webp"));
      if (lang === "am") {
        assert.ok(html.includes("ስንት ብር"));
        assert.ok(html.includes("ከመደቦ"));
      }
    }
  }
});

test("bundled sample artwork fills visual starters without replacing uploaded media", () => {
  for (const type of [
    "hero",
    "banner_slider",
    "image_gallery",
    "game_showcase",
    "video",
    "app_download",
    "popup",
  ]) {
    const draft = node(type);
    assert.ok(render(draft).includes("/design-presets/stadium.webp"), type);
  }
  const draft = node(
    "promotion_collection",
    "cards_carousel",
    "ticket",
    "none",
  );
  draft.content.items = [draft.content.items[0]];
  draft.content.items[0].image = {
    asset_id: "uploaded",
    alt: { en: "Uploaded artwork" },
    focal_point: { x: 0.2, y: 0.7 },
    fit: "contain",
    ratio: "16:9",
  };
  const markup = render(draft, {
    snapshot: {
      document: { nodes: [draft] },
      media: { uploaded: [{ file: "image.webp", width: 800, height: 450 }] },
    },
  });
  assert.ok(markup.includes("/media/uploaded/image.webp"));
  assert.ok(markup.includes('alt="Uploaded artwork"'));
  assert.ok(markup.includes("object-fit:contain"));
  assert.ok(markup.includes("object-position:20% 70%"));
  assert.ok(!markup.includes('class="kd-promo-atlas"'));
});

test("editor samples retain labels without creating destinations and colors remain available", () => {
  const draft = node("payment_actions", "compact_strip", "card_fan", "depth");
  draft.style = {
    background_color: "#204030",
    text_color: "#fffccc",
    accent_color: "#66aa77",
  };
  const markup = render(draft);
  assert.ok(markup.includes("Deposit"));
  assert.ok(markup.includes("Choose a destination"));
  assert.ok(!markup.includes("href="));
  assert.ok(markup.includes("--kd-bg:#204030"));
  assert.ok(markup.includes("--kd-ink:#fffccc"));
  assert.ok(markup.includes("--kd-accent:#66aa77"));
});

test("auto rails keep one original actionable card set without inert duplicates", () => {
  const draft = node("promotion_collection", "cards_carousel", "neon", "slide");
  draft.content.autoplay = true;
  const html = render(draft);
  assert.equal((html.match(/role="listitem"/g) || []).length, 13);
  assert.equal((html.match(/data-promotion=/g) || []).length, 13);
  assert.ok(!html.includes("kd-duplicate"));
  assert.ok(!html.includes("inert"));
  assert.ok(html.includes("Pause"));
});

test("countdown motion has real current and prior digit layers and a stable deadline", () => {
  const draft = node("countdown", "inline", "split_flap", "roll");
  const markup = render(draft);
  assert.ok(markup.includes("kd-digit-current"));
  assert.ok(markup.includes("kd-digit-old"));
  assert.ok(markup.includes(`dateTime="${draft.content.ends_at}"`));
  assert.ok(markup.includes('aria-live="off"'));
});
