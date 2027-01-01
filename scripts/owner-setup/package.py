"""Refresh CSP hashes and the Windows download after editing the offline file."""

import argparse
import base64
import hashlib
from pathlib import Path
import re
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parent
page = root / "KemerUi-Set-Password.html"
archive = page.with_suffix(".zip")


def render(source):
    # bcryptjs 3.0.3 npm package/umd/index.js with trailing whitespace stripped.
    library, app = re.findall(r"<script>(.*?)</script>", source, re.S)
    vendor = library.split("\n", 1)[1]
    if hashlib.sha256(vendor.encode()).hexdigest() != (
        "e885a5f1c415a68f2b4578bf52875cc79d9a077af0e88cb33cd88cabfa7763c7"
    ):
        raise ValueError("Review the pinned bcryptjs bundle before updating it.")
    style, = re.findall(r"<style>(.*?)</style>", source, re.S)
    blocks = iter((library, app, style))

    def digest(_):
        sha = hashlib.sha256(next(blocks).encode()).digest()
        return "'sha256-" + base64.b64encode(sha).decode("ascii") + "'"

    output, count = re.subn(r"'sha256-[^']+'", digest, source)
    if count != 3:
        raise ValueError("Expected two scripts and one stylesheet")
    return output.encode()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Compare without writing")
    args = parser.parse_args()
    expected = render(page.read_text(encoding="utf-8"))
    if not args.check:
        page.write_bytes(expected)
        with ZipFile(archive, "w") as bundle:
            member = ZipInfo(page.name)
            member.create_system = 3
            member.external_attr = 0o100644 << 16
            bundle.writestr(member, expected, compress_type=ZIP_DEFLATED)
    if page.read_bytes() != expected:
        raise ValueError("Stale page integrity hashes")
    with ZipFile(archive) as bundle:
        if bundle.namelist() != [page.name] or bundle.read(page.name) != expected:
            raise ValueError("Download differs from the reviewed HTML")
    print("Offline HTML and ZIP match.")


if __name__ == "__main__":
    main()
