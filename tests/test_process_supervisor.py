import os
import signal
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from process_supervisor import ProcessSupervisor

PY = sys.executable


def wait_pid_gone(pid, timeout=2.0):
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        try:
            os.kill(pid, 0)
        except ProcessLookupError:
            return True
        time.sleep(0.025)
    return False


class ProcessSupervisorTests(unittest.TestCase):
    def test_normal_exception_idempotence_and_unrelated_process(self):
        supervisor = ProcessSupervisor()
        unrelated = subprocess.Popen([PY, "-c", "import time; time.sleep(20)"], start_new_session=True)
        try:
            with supervisor.managed([PY, "-c", "pass"]) as proc:
                self.assertEqual(proc.wait(timeout=2), 0)
            with self.assertRaisesRegex(RuntimeError, "synthetic"):
                with supervisor.managed([PY, "-c", "import time; time.sleep(20)"]):
                    raise RuntimeError("synthetic")
            self.assertIsNone(unrelated.poll())
            supervisor.shutdown()
        finally:
            unrelated.terminate()
            unrelated.wait(timeout=2)

    def test_timeout_and_term_ignoring_child_escalates_and_reaps(self):
        supervisor = ProcessSupervisor()
        timed = supervisor.spawn([PY, "-c", "import time; time.sleep(20)"])
        with self.assertRaises(subprocess.TimeoutExpired):
            timed.wait(timeout=0.1)
        supervisor.stop(timed, grace=0.5)
        self.assertIsNotNone(timed.returncode)
        proc = supervisor.spawn([PY, "-c", "import signal,time; signal.signal(signal.SIGTERM, signal.SIG_IGN); time.sleep(20)"])
        time.sleep(0.1)
        supervisor.stop(proc, grace=0.1)
        self.assertIsNotNone(proc.returncode)
        self.assertFalse(supervisor._group_alive(proc.pid))

    def test_leader_exit_does_not_leave_descendant(self):
        supervisor = ProcessSupervisor()
        with tempfile.TemporaryDirectory(prefix="sjt-supervisor-") as temp:
            pidfile = Path(temp) / "child.pid"
            code = "import subprocess,sys; p=subprocess.Popen([sys.executable,'-c','import time; time.sleep(20)']); open(sys.argv[1],'w').write(str(p.pid))"
            proc = supervisor.spawn([PY, "-c", code, str(pidfile)])
            self.assertEqual(proc.wait(timeout=2), 0)
            child_pid = int(pidfile.read_text())
            self.assertTrue(supervisor._group_alive(proc.pid))
            supervisor.stop(proc, grace=0.1)
            self.assertTrue(wait_pid_gone(child_pid))

    def test_sigint_and_sigterm_handlers_clean_children(self):
        for sig in (signal.SIGINT, signal.SIGTERM):
            supervisor = ProcessSupervisor()
            with tempfile.TemporaryDirectory(prefix="sjt-supervisor-") as temp:
                pidfile = Path(temp) / "child.pid"
                worker = """import sys,time
from process_supervisor import ProcessSupervisor
s=ProcessSupervisor(); s.install_signal_handlers()
p=s.spawn([sys.executable,'-c','import time; time.sleep(20)'])
open(sys.argv[1],'w').write(str(p.pid))
time.sleep(20)
"""
                env = dict(os.environ, PYTHONPATH=str(Path(__file__).resolve().parents[1] / "scripts"))
                proc = supervisor.spawn([PY, "-c", worker, str(pidfile)], env=env)
                end = time.monotonic() + 2
                while not pidfile.exists() and time.monotonic() < end:
                    time.sleep(0.02)
                self.assertTrue(pidfile.exists())
                child_pid = int(pidfile.read_text())
                os.kill(proc.pid, sig)
                self.assertEqual(proc.wait(timeout=4), 128 + sig)
                supervisor.stop(proc)
                self.assertTrue(wait_pid_gone(child_pid))


if __name__ == "__main__":
    unittest.main(verbosity=2)
