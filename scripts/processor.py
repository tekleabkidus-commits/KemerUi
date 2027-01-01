"""Linux media subprocess supervisor. Run inside the isolated worker, never in a request."""
import ctypes
import os
import resource
import signal
import subprocess
import sys
import time
from pathlib import Path

worker = os.getppid()
cpu, memory, seconds = map(int, sys.argv[1:4])
# Reap descendants even if their direct parent exits first (PR_SET_CHILD_SUBREAPER).
if ctypes.CDLL(None).prctl(36, 1, 0, 0, 0):
    raise RuntimeError("Cannot supervise media children")


def limits():
    resource.setrlimit(resource.RLIMIT_CPU, (cpu, cpu + 1))
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    resource.setrlimit(resource.RLIMIT_FSIZE, (128 << 20, 128 << 20))


def resident(group):
    # Some kernels omit task/children. Only read memory from this new
    # processor group. Sampling complements the worker's cgroup ceiling.
    pages = 0
    for root in Path("/proc").iterdir():
        if not root.name.isdecimal():
            continue
        try:
            if os.getpgid(int(root.name)) == group:
                pages += int((root / "statm").read_text().split()[1])
        except (FileNotFoundError, ProcessLookupError):
            continue
    return pages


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
        # PHP can die without signalling us. Stop writing into scratch
        # before the replacement worker reclaims it.
        if os.getppid() != worker or time.monotonic() >= deadline:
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
