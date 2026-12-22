"""Linux media subprocess supervisor. Run inside the isolated worker, never in a request."""
import ctypes
import os
import resource
import signal
import subprocess
import sys
import time
from pathlib import Path

cpu, memory, seconds = map(int, sys.argv[1:4])
# Reap descendants even if their direct parent exits first (PR_SET_CHILD_SUBREAPER).
if ctypes.CDLL(None).prctl(36, 1, 0, 0, 0):
    raise RuntimeError("Cannot supervise media children")


def limits():
    resource.setrlimit(resource.RLIMIT_CPU, (cpu, cpu + 1))
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    resource.setrlimit(resource.RLIMIT_FSIZE, (128 << 20, 128 << 20))


def resident(pid):
    # Count child processes as well as threads of the main converter. RSS
    # sampling complements, and cannot replace, the worker's cgroup ceiling.
    root = Path("/proc") / str(pid)
    try:
        pages = int((root / "statm").read_text().split()[1])
        for task in (root / "task").iterdir():
            for child in (task / "children").read_text().split():
                pages += resident(child)
        return pages
    except (FileNotFoundError, ProcessLookupError):
        return 0


def interrupted(*_):
    raise SystemExit(124)


# No inherited database, storage or application credentials.
env = {k: os.environ[k] for k in ("PATH", "TMPDIR", "LD_LIBRARY_PATH") if k in os.environ}
process = subprocess.Popen(sys.argv[4:], start_new_session=True, preexec_fn=limits,
                           stdin=subprocess.DEVNULL, env=env)
signal.signal(signal.SIGTERM, interrupted)
deadline = time.monotonic() + seconds
try:
    while process.poll() is None:
        if time.monotonic() >= deadline:
            sys.exit(124)
        if resident(process.pid) * os.sysconf("SC_PAGE_SIZE") > memory << 20:
            sys.exit(125)
        time.sleep(0.025)
    if process.returncode == -signal.SIGXCPU:
        sys.exit(126)
    sys.exit(1 if process.returncode else 0)
finally:
    signal.signal(signal.SIGTERM, signal.SIG_IGN)
    try:
        os.killpg(process.pid, signal.SIGKILL)
    except ProcessLookupError:
        pass
    process.wait()
    try:
        while True:
            os.wait()
    except ChildProcessError:
        pass
