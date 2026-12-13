"""Recorrido obligatorio en Chromium con el mismo aislamiento del smoke."""
import os
import sys
from pathlib import Path

if __name__ == "__main__":
    if not os.environ.get("SJT_CHROMIUM"):
        raise SystemExit("Falta SJT_CHROMIUM")
    runner = Path(__file__).with_name("verify-phase1.py")
    os.execv(sys.executable, [sys.executable, str(runner), "--smoke", "--quotations", "false"])
