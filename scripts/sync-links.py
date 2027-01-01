"""Keep the addresses that a link accepts identical in the self-contained JSON schemas.

App\\SiteLink holds the pattern of a short link such as /en/promotions. With --check
nothing is written, and a difference is an error.
"""

import json
import re
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
source = (ROOT / "app/SiteLink.php").read_text()
short = re.search(r"const PATTERN = '(\^.+\$)';", source)[1]
script = (ROOT / "resources/js/site-links.ts").read_text()
assert "const short = /" + short.replace("/", r"\/") + "/;" in script, "site-links.ts has another pattern."

action = {
    "type": "string",
    "maxLength": 2048,
    "anyOf": [{"format": "uri", "pattern": "^https://"}, {"pattern": short}],
}
full = "^https://[^\\s\"'<>\\\\]+$"
changed = []
for path in sorted((ROOT / "contracts").glob("*.schema.json")):
    original = path.read_text()
    schema = json.loads(original)
    defs = schema.get("$defs", {})
    for rule in defs.get("Action", {}).get("allOf", []):
        payload = rule["then"].get("properties", {}).get("payload", {}).get("properties", {})
        if "url" in payload:
            payload["url"] = action
    if path.name == "promo.schema.json":
        run = defs["Announcement"]["properties"]["note"]["items"]["properties"]["runs"]["items"]
        run["properties"]["a"]["pattern"] = f"{full}|{short}"
        for name in ("Announcement", "Redeem", "Feature"):
            defs[name]["properties"]["url"]["pattern"] = f"^$|{full}|{short}"
    updated = json.dumps(schema, ensure_ascii=False, indent=2) + "\n"
    if updated != original:
        changed.append(path.name)
        if "--check" not in sys.argv:
            path.write_text(updated)
print("\n".join(changed))
if changed and "--check" in sys.argv:
    sys.exit("Run python3 scripts/sync-links.py.")
