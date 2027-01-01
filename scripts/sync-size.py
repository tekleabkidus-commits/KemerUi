"""Keep the Size settings of sections identical in the self-contained JSON schemas."""

import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1] / "contracts"
size = json.loads((ROOT / "module_catalogue.json").read_text())["common_settings"]["style"]["size"]
numbers = {
    **{key: {"type": "integer", **limits} for key, limits in size["percent"].items()},
    **{key: {"type": "number", **limits} for key, limits in size["px"].items()},
}
parts = {**numbers, **{key: {"type": "boolean"} for key in size["switches"]}}
schema_of_size = {
    "type": ["object", "null"],
    "properties": {
        **parts,
        "phone": {"type": "object", "properties": parts, "additionalProperties": False},
    },
    "additionalProperties": False,
}

for path in sorted(ROOT.glob("*.schema.json")):
    original = path.read_text()
    schema = json.loads(original)
    defs = schema.get("$defs", {})
    if "ModuleNode" not in defs:
        continue
    defs["Style"]["properties"]["size"] = schema_of_size
    # Page theme overrides reuse Style, but a size belongs to one section.
    theme = defs["PageSettings"]["properties"]["theme_overrides"]
    theme.setdefault("properties", {})["size"] = False
    navigation = defs["M03Content"]["properties"]
    for key in ("box_space_px", "box_width_percent"):
        navigation.pop(key, None)
    updated = json.dumps(schema, ensure_ascii=False, indent=2) + "\n"
    if updated != original:
        path.write_text(updated)
        print(path.name)
