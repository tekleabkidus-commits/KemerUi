"""Keep module text roles identical in the self-contained JSON schemas."""

import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1] / "contracts"
settings = json.loads((ROOT / "module_catalogue.json").read_text())["common_settings"]
text = settings["style"]["typography"]
weights = json.loads((ROOT / "design_tokens.json").read_text())["typography"]["allowed_weights"]
typography = {
    "type": ["object", "null"],
    "propertyNames": {"enum": text["roles"]},
    "additionalProperties": {
        "type": "object",
        "properties": {
            "font_family": {"type": "string", "enum": text["font_families"]},
            "font_size": {"type": "integer", **text["font_size_px"]},
            "font_weight": {"type": "integer", "enum": weights},
            "font_style": {"type": "string", "enum": text["font_styles"]},
            "text_color": {"$ref": "#/$defs/Color"},
        },
        "additionalProperties": False,
    },
}

for path in sorted(ROOT.glob("*.schema.json")):
    original = path.read_text()
    schema = json.loads(original)
    defs = schema.get("$defs", {})
    if "ModuleNode" not in defs:
        continue
    defs["Style"]["properties"]["typography"] = typography
    # Page theme overrides reuse Style, but individual text roles belong to modules.
    theme = defs["PageSettings"]["properties"]["theme_overrides"]
    theme.setdefault("properties", {})["typography"] = False
    updated = json.dumps(schema, ensure_ascii=False, indent=2) + "\n"
    if updated != original:
        path.write_text(updated)
        print(path.name)
