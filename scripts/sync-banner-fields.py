"""Mirror only the optional banner fields into each standalone module contract."""

import argparse
import json
from pathlib import Path


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--check", action="store_true", help="Report drift without writing files")
args = parser.parse_args()
root = Path(__file__).resolve().parents[1] / "contracts"
modules = json.loads((root / "module_catalogue.json").read_text())["modules"]
fields = {
    module["id"]: {f["key"]: f for f in module["fields"] if f["key"].startswith("banner_")}
    for module in modules
}
common = {"banner_mode", "banner_kicker", "banner_icon"}
for key, options in fields.items():
    expected = common if key in {"M07", "M14", "M16", "M28"} else set()
    if key == "M14":
        expected = expected | {"banner_description"}
    if key == "M28":
        expected = expected | {"banner_helper"}
    assert options.keys() == expected, f"Unexpected banner fields in {key}"
    for name, field in options.items():
        assert not field["required"]
        if name == "banner_mode":
            assert field["type"] == "boolean" and field["default"] is False
        elif name == "banner_icon":
            assert field["type"] == "icon_ref" and field["default"] is None
        else:
            assert field["type"] == "localized_string" and field["default"] is None
            assert field["limits"]["max_chars"] == (240 if name == "banner_description" else 80)

count = 0
for path in sorted(root.glob("*.schema.json")):
    original = path.read_text()
    schema = json.loads(original)
    defs = schema.get("$defs", {})
    if "ModuleNode" not in defs:
        continue
    count += 1
    # Reuse this document's draft or publication rules for nullable fields.
    payment = defs["M07Content"]["properties"]
    defs["BannerLabel"] = payment["heading"]
    for key, options in fields.items():
        content = defs[key + "Content"]
        properties = content["properties"]
        for name in options:
            if name == "banner_mode":
                properties[name] = defs["M03Content"]["properties"]["autoplay"]
            elif name == "banner_icon":
                properties[name] = defs["M10Content"]["properties"]["icon"]
            elif name == "banner_description":
                properties[name] = payment["supporting_text"]
            else:
                properties[name] = {"$ref": "#/$defs/BannerLabel"}
        assert not options.keys() & set(content.get("required", [])), path.name
        assert {k for k in properties if k.startswith("banner_")} == options.keys(), path.name
    if schema != json.loads(original):
        if args.check:
            raise SystemExit(f"{path.name} is out of sync. Run python3 scripts/sync-banner-fields.py")
        path.write_text(json.dumps(schema, ensure_ascii=False, indent=2) + "\n")
assert count == 9, f"Unexpected module schema count {count}"
print(f"Verified optional banner fields in {count} module schemas")
