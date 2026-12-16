"""Bounded supervision for process groups owned by synthetic test runners."""
from __future__ import annotations

import os
import signal
import subprocess
import time
from contextlib import contextmanager
from typing import Iterator


class ProcessSupervisor:
    def __init__(self) -> None:
        self._processes: dict[int, subprocess.Popen] = {}
        self._stopping = False
        self._spawning = False
        self._pending_signal: int | None = None

    def spawn(self, args, **kwargs) -> subprocess.Popen:
        if self._stopping:
            raise RuntimeError("Process supervisor is shutting down")
        # Defer a signal arriving during Popen until its child is registered.
        # Blocking signals around fork/exec would leak a blocked signal mask to
        # the child process.
        self._spawning = True
        try:
            proc = subprocess.Popen(args, start_new_session=True, **kwargs)
            self._processes[proc.pid] = proc
        finally:
            self._spawning = False
        if self._pending_signal is not None:
            signum = self._pending_signal
            self.shutdown()
            raise SystemExit(128 + signum)
        return proc

    @staticmethod
    def _group_alive(pgid: int) -> bool:
        try:
            os.killpg(pgid, 0)
            return True
        except ProcessLookupError:
            return False
        except PermissionError:
            return True

    def stop(self, proc: subprocess.Popen, grace: float = 3.0) -> None:
        pgid = proc.pid
        if pgid not in self._processes:
            return
        try:
            os.killpg(pgid, signal.SIGTERM)
        except ProcessLookupError:
            pass
        deadline = time.monotonic() + max(0.0, grace)
        while self._group_alive(pgid) and time.monotonic() < deadline:
            proc.poll()  # Reap the leader even when a descendant keeps the group alive.
            time.sleep(0.025)
        if self._group_alive(pgid):
            try:
                os.killpg(pgid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            deadline = time.monotonic() + 2.0
            while self._group_alive(pgid) and time.monotonic() < deadline:
                proc.poll()
                time.sleep(0.025)
        try:
            proc.wait(timeout=1.0)
        except subprocess.TimeoutExpired:
            try:
                os.killpg(pgid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            proc.wait(timeout=1.0)
        alive = self._group_alive(pgid)
        self._processes.pop(pgid, None)
        if alive:
            raise RuntimeError("Owned process group did not terminate")

    @contextmanager
    def managed(self, args, **kwargs) -> Iterator[subprocess.Popen]:
        proc = self.spawn(args, **kwargs)
        try:
            yield proc
        finally:
            self.stop(proc)

    def shutdown(self) -> None:
        self._stopping = True
        for proc in list(self._processes.values())[::-1]:
            self.stop(proc, grace=2.0)

    def install_signal_handlers(self) -> None:
        def handle(signum, _frame):
            if self._stopping:
                return
            self._pending_signal = signum
            if self._spawning:
                return
            self.shutdown()
            raise SystemExit(128 + signum)
        signal.signal(signal.SIGTERM, handle)
        signal.signal(signal.SIGINT, handle)
