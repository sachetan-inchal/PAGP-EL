import asyncio
import os
import time
import subprocess
from pathlib import Path
from typing import Optional, List, Dict, Any
from datetime import datetime

from database import update_status, update_results
from config_manager import SimulationParams, write_config_file
from results_collector import collect_experiment_results

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
BIN_DIR = PROJECT_ROOT / "bin"
EXE_PATH = BIN_DIR / "FluidX3D.exe"
SLN_PATH = PROJECT_ROOT / "FluidX3D.sln"

class SimulationRunner:
    def __init__(self):
        self.lock = asyncio.Lock()
        self.current_exp_id: Optional[str] = None
        self.status: str = "idle"  # idle, building, running, completed, failed
        self.logs: List[str] = []
        self.error_message: Optional[str] = None
        self.start_time: float = 0.0

    def get_status_summary(self) -> Dict[str, Any]:
        return {
            "current_exp_id": self.current_exp_id,
            "status": self.status,
            "error_message": self.error_message,
            "logs_count": len(self.logs),
            "recent_logs": self.logs[-50:] if self.logs else []
        }

    def _find_msbuild(self) -> Optional[str]:
        # Known VS 18 BuildTools path
        p1 = Path(os.environ.get("ProgramFiles(x86)", "C:/Program Files (x86)")) / "Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/amd64/MSBuild.exe"
        if p1.exists():
            return str(p1)
        p2 = Path(os.environ.get("ProgramFiles", "C:/Program Files")) / "Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/amd64/MSBuild.exe"
        if p2.exists():
            return str(p2)
        # Check PATH
        try:
            res = subprocess.run(["where.exe", "msbuild.exe"], capture_output=True, text=True)
            if res.returncode == 0 and res.stdout.strip():
                return res.stdout.strip().splitlines()[0]
        except Exception:
            pass
        return None

    async def _build_if_needed(self) -> float:
        """Builds FluidX3D if binary is missing. Returns build duration in seconds."""
        if EXE_PATH.exists():
            return 0.0

        self.status = "building"
        update_status(self.current_exp_id, "building")
        self.logs.append("[BUILD] bin/FluidX3D.exe not found. Starting MSBuild compilation...")

        msbuild = self._find_msbuild()
        if not msbuild:
            raise RuntimeError("MSBuild.exe not found on system. Ensure Visual Studio Build Tools are installed.")

        cmd = [
            msbuild,
            str(SLN_PATH),
            "/p:Configuration=Release",
            "/p:Platform=x64",
            "/p:PlatformToolset=v145",
            "/p:WindowsTargetPlatformVersion=10.0.26100.0",
            "/nologo",
            "/m"
        ]

        t0 = time.perf_counter()
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.STDOUT,
            cwd=str(PROJECT_ROOT)
        )

        stdout, _ = await proc.communicate()
        build_time = time.perf_counter() - t0

        if stdout:
            for line in stdout.decode("utf-8", errors="replace").splitlines():
                self.logs.append(f"[BUILD] {line}")

        if proc.returncode != 0:
            raise RuntimeError(f"MSBuild compilation failed with code {proc.returncode}.")

        self.logs.append(f"[BUILD] Build completed successfully in {build_time:.2f}s.")
        return build_time

    async def run(self, exp_id: str, params: SimulationParams):
        async with self.lock:
            self.current_exp_id = exp_id
            self.status = "starting"
            self.logs = []
            self.error_message = None
            self.start_time = time.perf_counter()

            try:
                # 1. Generate config file
                cfg_path = write_config_file(exp_id, params)
                self.logs.append(f"[SETUP] Created experiment configuration at {cfg_path.name}")

                # 2. Check / trigger build if necessary
                build_time_s = await self._build_if_needed()

                # 3. Clean bin/export before run to isolate frames
                export_dir = BIN_DIR / "export"
                if export_dir.exists():
                    for f in export_dir.glob("image-*.png"):
                        try:
                            f.unlink()
                        except Exception:
                            pass

                # Also remove old experiment_results.json
                res_json = BIN_DIR / "experiment_results.json"
                if res_json.exists():
                    try:
                        res_json.unlink()
                    except Exception:
                        pass

                # 4. Launch simulation process
                self.status = "running"
                update_status(exp_id, "running")
                self.logs.append(f"[SIMULATION] Launching FluidX3D with device {params.device_id}...")

                cmd = [
                    str(EXE_PATH),
                    str(params.device_id),
                    "--config",
                    str(cfg_path)
                ]

                proc = await asyncio.create_subprocess_exec(
                    *cmd,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.STDOUT,
                    stdin=asyncio.subprocess.PIPE,
                    cwd=str(PROJECT_ROOT),
                    limit=10 * 1024 * 1024  # 10MB buffer limit to prevent 'Separator is not found, and chunk exceed the limit'
                )

                # Send a newline to satisfy any wait() call
                if proc.stdin:
                    try:
                        proc.stdin.write(b"\n")
                        await proc.stdin.drain()
                        proc.stdin.close()
                    except Exception:
                        pass

                stdout_lines = []
                while True:
                    try:
                        line = await proc.stdout.readline()
                    except ValueError:
                        # Fallback if a chunk exceeds limit or lacks newline
                        line = await proc.stdout.read(65536)
                    if not line:
                        break
                    decoded = line.decode("utf-8", errors="replace").rstrip()
                    stdout_lines.append(decoded)
                    self.logs.append(decoded)

                await proc.wait()

                if proc.returncode != 0:
                    raise RuntimeError(f"FluidX3D terminated with exit code {proc.returncode}.")

                full_stdout = "\n".join(stdout_lines)

                # 5. Collect outputs and performance metrics
                self.logs.append("[COLLECT] Collecting simulation outputs and performance metrics...")
                metrics, timings, output_files = collect_experiment_results(exp_id, full_stdout, build_time_s)

                self.status = "completed"
                log_tail = "\n".join(self.logs[-100:])
                update_results(exp_id, "completed", metrics, timings, output_files, log_tail)
                self.logs.append(f"[SUCCESS] Experiment {exp_id} finished successfully.")

            except Exception as e:
                self.status = "failed"
                self.error_message = str(e)
                self.logs.append(f"[ERROR] {self.error_message}")
                log_tail = "\n".join(self.logs[-100:])
                update_results(exp_id, "failed", {}, {}, [], log_tail, error_message=self.error_message)

runner = SimulationRunner()
