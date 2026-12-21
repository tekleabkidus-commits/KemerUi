"""Validate the traceability of checked-in evidence without claiming acceptance."""
import csv
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def load_rows(filename, key, expected):
    with (ROOT / "validation" / filename).open(encoding="utf-8-sig") as source:
        rows = list(csv.DictReader(source))
    result = {key(row): row for row in rows}
    assert len(rows) == len(result) == expected, f"Incorrect inventory for {filename}"
    return result


def identifiers(value):
    return {key.strip() for key in value.split(";") if key.strip()}


cases = load_rows("ACCEPTANCE_TESTS.csv", lambda row: row["test_id"], 175)
requirements = load_rows(
    "Modular_CMS_Requirements.csv", lambda row: row["requirement_id"], 232
)
variants = load_rows(
    "VARIANTS.csv", lambda row: (row["family"], row["variant"]), 86
)
catalogue = json.loads((ROOT / "contracts/module_catalogue.json").read_text())["modules"]
expected = {
    (module["id"], layout["key"])
    for module in catalogue
    for layout in module["variants"]
}
assert len(catalogue) == 28 and set(variants) == expected
for key, case in cases.items():
    for field in ("requirement_ids", "implementation", "procedure", "environment",
                  "expected_result", "actual_result", "evidence", "tested_commit"):
        assert case[field].strip(), (key, field)
    covered = identifiers(case["requirement_ids"])
    assert covered and covered <= requirements.keys(), (key, covered - requirements.keys())
    assert case["status"] in {"PASS", "FAIL", "BLOCKED", "NOT RUN"}, key
    if case["status"] in {"PASS", "FAIL"}:
        assert re.fullmatch("[0-9a-f]{7,40}", case["tested_commit"]), key
        assert case["environment"] != "N/A", key
        logs = re.findall(r"validation/evidence/[\w./-]+\.txt", case["evidence"])
        assert logs, key
        for name in logs:
            location = (ROOT / name).resolve()
            assert location.is_relative_to(ROOT / "validation/evidence")
            assert location.is_file() and location.stat().st_size, (key, location)
for key, requirement in requirements.items():
    mapped = identifiers(requirement["acceptance_test_ids"])
    assert mapped <= cases.keys(), (key, mapped - cases.keys())
    if requirement["test_status"] == "PASS" and mapped:
        assert all(cases[item]["status"] == "PASS" for item in mapped), key
for (family, variant), row in variants.items():
    associated = {k for k, case in cases.items() if case["module_id"] == family}
    passed = {k for k in associated if cases[k]["status"] == "PASS"}
    assert identifiers(row["family_cases_passed"]) == passed, (family, variant)
    assert identifiers(row["family_cases_outstanding"]) == associated - passed
    if row["acceptance"] == "PASS":
        assert "T-" + family in passed and associated == passed
        assert row["implementation"] == "IMPLEMENTED"
        log = ROOT / row["variant_evidence"].split()[0]
        assert f"{row['type_key']} {variant} PASS" in log.read_text()
print("Verified 232 requirements, 175 cases, 28 families and 86 catalogue variants")
for label, entries, field in [
    ("Cases", cases, "status"), ("Variants", variants, "acceptance")
]:
    print(label, dict(Counter(row[field] for row in entries.values())))

