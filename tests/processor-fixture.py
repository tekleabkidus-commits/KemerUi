#!/usr/bin/python3
"""Only invoked by queue-drill in a disposable worker's private PATH."""
import os
import subprocess
import sys
import time
from pathlib import Path

root = Path(os.environ["TMPDIR"])
mode = (root / "mode").read_text()
assert root.name.startswith("drill.") and "DB_PASSWORD" not in os.environ
child = subprocess.Popen(["sleep", "6"])
(root / "pids").write_text(f"{os.getpid()} {child.pid}")
Path(sys.argv[2] + ".320").write_bytes(b"partial")
if mode == "memory":
    buf = bytearray(32 << 20)
if mode == "cpu":
    end = time.monotonic() + 4
    while time.monotonic() < end:
        pass
else:
    time.sleep(4)
