import asyncio
import sys
from pathlib import Path
from typing import Dict, Any, List

# Ensure harness/backend is in sys.path
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from database import (
    init_db,
    create_experiment,
    get_experiment,
    list_experiments,
    delete_experiment,
    get_batch,
    list_batches
)
from config_manager import (
    SimulationParams,
    generate_experiment_id,
    FAN_VARIANTS,
    GRID_PRESETS
)
from simulation_runner import runner
from benchmark import BenchmarkRequest, generate_batch_id, run_benchmark_batch

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
RESULTS_DIR = PROJECT_ROOT / "harness" / "results"

app = FastAPI(
    title="FluidX3D Fan Simulation Test Harness & Performance Analyzer",
    description="REST API for experiment configuration, GPU simulation orchestration, and parallel performance analysis",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
def on_startup():
    init_db()

@app.get("/api/system-info")
def get_system_info():
    """Returns detected OpenCL hardware specifications, valid parameter bounds, and presets."""
    return {
        "devices": [
            {
                "id": 0,
                "name": "NVIDIA GeForce RTX 3050 6GB Laptop GPU",
                "vendor": "NVIDIA Corporation",
                "opencl_version": "OpenCL C 3.0",
                "driver_version": "610.60 (Windows)",
                "compute_units": 20,
                "cores": 2560,
                "clock_mhz": 1732,
                "peak_tflops": 8.868,
                "vram_total_mb": 6143,
                "max_buffer_mb": 1535,
                "is_gpu": True
            },
            {
                "id": 1,
                "name": "Intel(R) RaptorLake-S Mobile Graphics Controller",
                "vendor": "Intel Corporation",
                "opencl_version": "OpenCL C 3.0",
                "is_gpu": True
            }
        ],
        "default_device_id": 0,
        "fan_variants": [
            {
                "id": k,
                "name": v["name"],
                "description": v["description"]
            }
            for k, v in FAN_VARIANTS.items()
        ],
        "grid_presets": [
            {
                "id": k,
                "label": v["label"],
                "vram_mb": v["vram_mb"],
                "approx_cells": v["approx_cells"],
                "description": v["description"]
            }
            for k, v in GRID_PRESETS.items()
        ],
        "parameter_bounds": {
            "velocity": {"min": 0.01, "max": 0.35, "default": 0.10, "unit": "lattice velocity [u]"},
            "reynolds_number": {"min": 1000.0, "max": 2000000.0, "default": 100000.0, "unit": "dimensionless Re"},
            "timesteps": {"min": 50, "max": 50000, "default": 1000, "unit": "iterations"},
            "dt": {"min": 1, "max": 50, "default": 10, "unit": "steps/rotation"},
            "vram_mb": {"min": 40, "max": 1200, "default": 181, "unit": "MB VRAM"}
        }
    }

@app.post("/api/experiments/run")
async def run_experiment(params: SimulationParams, background_tasks: BackgroundTasks):
    """Validates parameters, creates an experiment record, and triggers background simulation."""
    if runner.lock.locked():
        raise HTTPException(
            status_code=409,
            detail=f"Another simulation ({runner.current_exp_id}) is currently in progress. Concurrent execution is prevented to protect GPU benchmark integrity."
        )

    exp_id = generate_experiment_id()
    create_experiment(exp_id, params.name, params.model_dump())

    # Spawn background simulation task
    background_tasks.add_task(runner.run, exp_id, params)

    return {
        "experiment_id": exp_id,
        "name": params.name,
        "status": "pending",
        "message": "Simulation experiment queued and starting."
    }

@app.get("/api/experiments/{exp_id}/status")
def get_experiment_status(exp_id: str):
    """Returns real-time execution status, live logs, and errors."""
    exp = get_experiment(exp_id)
    if not exp:
        raise HTTPException(status_code=404, detail="Experiment not found.")

    is_active = (runner.current_exp_id == exp_id and runner.lock.locked())
    current_status = runner.status if is_active else exp["status"]
    live_logs = runner.logs if is_active else (exp["log_tail"].splitlines() if exp["log_tail"] else [])

    return {
        "experiment_id": exp_id,
        "status": current_status,
        "error_message": runner.error_message if is_active else exp["error_message"],
        "logs": live_logs[-100:],
        "is_active": is_active
    }

@app.get("/api/experiments")
def get_all_experiments():
    """Returns history list of all completed and previous experiments."""
    return list_experiments()

@app.get("/api/experiments/{exp_id}")
def get_single_experiment(exp_id: str):
    """Returns full details, parameters, parsed metrics, and output files for a single experiment."""
    exp = get_experiment(exp_id)
    if not exp:
        raise HTTPException(status_code=404, detail="Experiment not found.")
    return exp

@app.delete("/api/experiments/{exp_id}")
def delete_single_experiment(exp_id: str):
    """Deletes an experiment record and its stored files."""
    if runner.current_exp_id == exp_id and runner.lock.locked():
        raise HTTPException(status_code=400, detail="Cannot delete an experiment that is currently running.")

    exp = get_experiment(exp_id)
    if not exp:
        raise HTTPException(status_code=404, detail="Experiment not found.")

    delete_experiment(exp_id)

    # Delete results directory if it exists
    exp_dir = RESULTS_DIR / exp_id
    if exp_dir.exists():
        import shutil
        shutil.rmtree(exp_dir, ignore_errors=True)

    return {"message": f"Experiment {exp_id} deleted successfully."}

@app.get("/api/experiments/{exp_id}/files/{filename:path}")
def get_experiment_file(exp_id: str, filename: str):
    """Serves generated visual outputs, animation GIF, frames, CSV, or JSON exports."""
    target_path = (RESULTS_DIR / exp_id / filename).resolve()

    # Prevent path traversal outside of RESULTS_DIR
    if not str(target_path).startswith(str(RESULTS_DIR.resolve())):
        raise HTTPException(status_code=403, detail="Access denied.")

    if not target_path.exists():
        raise HTTPException(status_code=404, detail=f"File {filename} not found.")

    # Determine media type
    suffix = target_path.suffix.lower()
    media_types = {
        ".png": "image/png",
        ".gif": "image/gif",
        ".json": "application/json",
        ".csv": "text/csv",
        ".vtk": "application/octet-stream"
    }
    media_type = media_types.get(suffix, "application/octet-stream")

    return FileResponse(target_path, media_type=media_type)

# --- Benchmark Suite Endpoints ---

@app.post("/api/benchmarks/run")
async def run_benchmark(request: BenchmarkRequest, background_tasks: BackgroundTasks):
    """Starts an automated, sequential benchmark suite (grid scaling, velocity sweep, device comparison)."""
    if runner.lock.locked():
        raise HTTPException(
            status_code=409,
            detail=f"Another simulation or benchmark is currently in progress ({runner.current_exp_id}). GPU runs are queued sequentially."
        )

    batch_id = generate_batch_id()
    background_tasks.add_task(run_benchmark_batch, batch_id, request)

    return {
        "batch_id": batch_id,
        "name": request.name,
        "benchmark_type": request.benchmark_type,
        "status": "pending",
        "message": f"Benchmark suite {batch_id} successfully queued."
    }

@app.get("/api/benchmarks/{batch_id}")
def get_benchmark_status(batch_id: str):
    """Returns the real-time progress, status, series runs, and calculated PAGP scaling metrics for a batch."""
    batch = get_batch(batch_id)
    if not batch:
        raise HTTPException(status_code=404, detail="Benchmark batch not found.")

    # Attach live experiment status if batch is running
    is_active = runner.lock.locked() and (runner.current_exp_id in batch.get("experiment_ids", []))
    batch["is_active"] = is_active
    batch["current_exp_id"] = runner.current_exp_id if is_active else None

    # Fetch individual experiment statuses
    runs_details = []
    for eid in batch.get("experiment_ids", []):
        exp = get_experiment(eid)
        if exp:
            runs_details.append({
                "id": exp["id"],
                "name": exp["name"],
                "status": exp["status"],
                "metrics": exp.get("metrics", {}),
                "timings": exp.get("timings", {})
            })
    batch["runs"] = runs_details

    return batch

@app.get("/api/benchmarks")
def get_all_benchmarks():
    """Returns history list of all automated benchmark suites."""
    return list_batches()

# Mount frontend production build if available
FRONTEND_DIST = PROJECT_ROOT / "harness" / "frontend" / "dist"
if FRONTEND_DIST.exists():
    from fastapi.staticfiles import StaticFiles
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="frontend")


