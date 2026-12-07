import asyncio
import sys
from pathlib import Path
from typing import Dict, Any, List

# Ensure harness/backend is in sys.path
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi import FastAPI, HTTPException, BackgroundTasks, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
import csv
import io
import json
from pydantic import BaseModel, Field
from fastapi.responses import FileResponse, Response

from database import (
    init_db,
    create_experiment,
    get_experiment,
    list_experiments,
    delete_experiment,
    get_batch,
    list_batches,
    save_autotune_run,
    get_latest_autotune_run,
    get_all_autotune_runs,
    clear_all_autotune_runs,
    create_aero_benchmark,
    get_aero_benchmark,
    list_aero_benchmarks,
    save_aero_results,
)
from aero_mesh import (
    AERO_MODELS_DIR,
    load_mesh_file,
    inspect_and_validate_mesh,
    extract_preview_data,
    write_binary_stl,
)
from aero_lab import (
    AERO_RESULTS_DIR,
    AeroBenchmarkConfig,
    AeroRankingWeights,
    get_active_models,
    save_active_models,
    reset_slot_to_canonical,
    compute_normalization_table,
    compute_rankings_and_insights,
    generate_aero_run_id,
    run_aero_benchmark_task,
)
from gpu_engine import gpu_engine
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
    """Returns REAL detected OpenCL hardware specifications without hardcoding."""
    real_devices = gpu_engine.get_devices()
    return {
        "devices": real_devices,
        "default_device_id": gpu_engine.active_device_id if real_devices else None,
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

# =============================================================================
# AutoTune-FX Dedicated Endpoints (Separate Tabs & Genuine GPU Execution)
# =============================================================================

class BottleneckRequest(BaseModel):
    grid_size: int = Field(default=48, ge=16, le=128)
    timesteps: int = Field(default=10, ge=1, le=100)

class WorkGroupTuningRequest(BaseModel):
    grid_size: int = Field(default=48, ge=16, le=128)
    warmup_runs: int = Field(default=3, ge=1, le=10)
    measured_runs: int = Field(default=5, ge=2, le=20)
    steps_per_run: int = Field(default=15, ge=5, le=50)

class MemoryAdvisorRequest(BaseModel):
    nx: int = Field(default=128, ge=16, le=1024)
    ny: int = Field(default=128, ge=16, le=1024)
    nz: int = Field(default=128, ge=16, le=1024)

class AccuracyRequest(BaseModel):
    grid_size: int = Field(default=48, ge=16, le=256)
    timesteps: int = Field(default=25, ge=1, le=10000)
    tolerance_pct: float = Field(default=0.50, ge=0.01, le=100.0)

@app.get("/api/autotune/system-info")
def get_autotune_system_info():
    """Returns detected GPU hardware, driver, OpenCL version, and buffer limits."""
    return {
        "devices": gpu_engine.get_devices(),
        "active_device": gpu_engine.get_active_device(),
        "status": "ready" if gpu_engine.devices else "no_opencl_devices"
    }

@app.post("/api/autotune/metric1/bottleneck")
def run_metric1_bottleneck(req: BottleneckRequest):
    """TAB 2: Metric 1 - GPU Bottleneck Detection via OpenCL Event Profiling."""
    try:
        results = gpu_engine.profile_bottleneck(grid_size=req.grid_size, timesteps=req.timesteps)
        active_dev = gpu_engine.get_active_device()
        dev_name = active_dev["name"] if active_dev else "Unknown GPU"
        run_id = save_autotune_run("bottleneck", dev_name, req.model_dump(), results)
        results["run_id"] = run_id
        return results
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/autotune/metric2/workgroup-tuning")
def run_metric2_workgroup(req: WorkGroupTuningRequest):
    """TAB 3: Metric 2 - Automatic Work-Group Tuning with warmups and repetitions."""
    try:
        results = gpu_engine.tune_workgroup(
            grid_size=req.grid_size,
            warmup_runs=req.warmup_runs,
            measured_runs=req.measured_runs,
            steps_per_run=req.steps_per_run
        )
        active_dev = gpu_engine.get_active_device()
        dev_name = active_dev["name"] if active_dev else "Unknown GPU"
        run_id = save_autotune_run("workgroup", dev_name, req.model_dump(), results)
        results["run_id"] = run_id
        return results
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/autotune/metric3/memory-advisor")
def run_metric3_memory(req: MemoryAdvisorRequest):
    """TAB 4: Metric 3 - GPU Memory and Precision Advisor (FP32 vs FP16S vs FP16C)."""
    try:
        results = gpu_engine.memory_advisor(nx=req.nx, ny=req.ny, nz=req.nz)
        active_dev = gpu_engine.get_active_device()
        dev_name = active_dev["name"] if active_dev else "Unknown GPU"
        run_id = save_autotune_run("memory", dev_name, req.model_dump(), results)
        results["run_id"] = run_id
        return results
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/autotune/metric4/accuracy")
def run_metric4_accuracy(req: AccuracyRequest):
    """TAB 5: Metric 4 - Numerical Accuracy and Performance Comparison."""
    try:
        results = gpu_engine.compare_accuracy(
            grid_size=req.grid_size,
            timesteps=req.timesteps,
            tolerance_pct=req.tolerance_pct
        )
        active_dev = gpu_engine.get_active_device()
        dev_name = active_dev["name"] if active_dev else "Unknown GPU"
        run_id = save_autotune_run("accuracy", dev_name, req.model_dump(), results)
        results["run_id"] = run_id
        return results
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/autotune/baseline")
def run_autotune_baseline():
    """Runs baseline simulation configuration to record ground-truth performance."""
    try:
        # Standard baseline: 48^3 grid, WG=64, FP32
        res = gpu_engine.profile_bottleneck(grid_size=48, timesteps=10)
        active_dev = gpu_engine.get_active_device()
        dev_name = active_dev["name"] if active_dev else "Unknown GPU"
        
        # Calculate baseline MLUPS
        N_cells = 48 * 48 * 48
        total_time_s = res["total_gpu_time_ms"] * 1e-3
        mlups = (N_cells * 10) / (total_time_s * 1e6) if total_time_s > 0 else 0.0

        baseline_data = {
            "execution_time_ms": res["total_gpu_time_ms"],
            "execution_time_s": round(total_time_s, 4),
            "mlups": round(mlups, 2),
            "grid_size": "48x48x48",
            "total_cells": N_cells,
            "timesteps": 10,
            "precision": "FP32 (Baseline)",
            "work_group_size": 64
        }
        run_id = save_autotune_run("baseline", dev_name, {"grid_size": 48, "timesteps": 10}, baseline_data)
        baseline_data["run_id"] = run_id
        return baseline_data
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/autotune/complete-experiment")
def run_complete_experiment():
    """Runs all 4 metrics sequentially and synthesizes final recommendation."""
    try:
        active_dev = gpu_engine.get_active_device()
        dev_name = active_dev["name"] if active_dev else "Unknown GPU"

        # Baseline
        base_res = gpu_engine.profile_bottleneck(grid_size=48, timesteps=10)
        N_cells = 48 * 48 * 48
        total_time_s = base_res["total_gpu_time_ms"] * 1e-3
        base_mlups = (N_cells * 10) / (total_time_s * 1e6) if total_time_s > 0 else 0.0
        baseline_data = {
            "execution_time_ms": base_res["total_gpu_time_ms"],
            "mlups": round(base_mlups, 2),
            "grid_size": "48x48x48",
            "work_group_size": 64
        }
        save_autotune_run("baseline", dev_name, {"grid_size": 48}, baseline_data)

        # Metric 1
        m1 = gpu_engine.profile_bottleneck(grid_size=48, timesteps=10)
        save_autotune_run("bottleneck", dev_name, {"grid_size": 48, "timesteps": 10}, m1)

        # Metric 2
        m2 = gpu_engine.tune_workgroup(grid_size=48, warmup_runs=2, measured_runs=3, steps_per_run=15)
        save_autotune_run("workgroup", dev_name, {"grid_size": 48}, m2)

        # Metric 3
        m3 = gpu_engine.memory_advisor(nx=128, ny=128, nz=128)
        save_autotune_run("memory", dev_name, {"nx": 128, "ny": 128, "nz": 128}, m3)

        # Metric 4
        m4 = gpu_engine.compare_accuracy(grid_size=48, timesteps=25, tolerance_pct=0.50)
        save_autotune_run("accuracy", dev_name, {"grid_size": 48, "timesteps": 25}, m4)

        return get_autotune_overview()
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/autotune/overview")
def get_autotune_overview():
    """TAB 1: Overview - Aggregates status, baseline, and latest metrics across all 4 modules."""
    active_dev = gpu_engine.get_active_device()
    all_devs = gpu_engine.get_devices()

    r_baseline = get_latest_autotune_run("baseline")
    r_bottleneck = get_latest_autotune_run("bottleneck")
    r_workgroup = get_latest_autotune_run("workgroup")
    r_memory = get_latest_autotune_run("memory")
    r_accuracy = get_latest_autotune_run("accuracy")

    # Status of each metric
    metric_statuses = {
        "metric1_bottleneck": "completed" if r_bottleneck else "not_run",
        "metric2_workgroup": "completed" if r_workgroup else "not_run",
        "metric3_memory": "completed" if r_memory else "not_run",
        "metric4_accuracy": "completed" if r_accuracy else "not_run"
    }

    # Extract performance metrics
    baseline_time_ms = r_baseline["results"].get("execution_time_ms") if r_baseline else None
    baseline_mlups = r_baseline["results"].get("mlups") if r_baseline else None

    latest_optimized_time_ms = None
    latest_speedup = None
    latest_mlups = None

    if r_workgroup and r_workgroup["results"].get("best_time_ms"):
        latest_optimized_time_ms = r_workgroup["results"]["best_time_ms"]
        latest_speedup = r_workgroup["results"].get("max_speedup")
        # MLUPS of best candidate
        for c in r_workgroup["results"].get("results", []):
            if c["work_group_size"] == r_workgroup["results"].get("best_work_group_size"):
                latest_mlups = c.get("mlups")
                break

    # Synthesize Final Recommendation (Section 8)
    final_recommendation = None
    if r_workgroup or r_accuracy or r_memory or r_bottleneck:
        best_wg = r_workgroup["results"].get("best_work_group_size") if r_workgroup else 64
        speedup_wg = r_workgroup["results"].get("max_speedup") if r_workgroup else 1.0
        acc_passed = r_accuracy["results"].get("passed_tolerance") if r_accuracy else None
        tested_precision = r_accuracy["results"].get("tested", {}).get("precision") if r_accuracy else "FP16S"
        prec_speedup = r_accuracy["results"].get("tested", {}).get("speedup") if r_accuracy else 1.0
        slowest_k = r_bottleneck["results"].get("slowest_kernel") if r_bottleneck else "kernel_stream_collide"

        if acc_passed is False:
            rec_text = f"Accuracy tolerance ({r_accuracy['results'].get('tolerance_pct')}%) was NOT met by {tested_precision}. Retain FP32 precision with tuned work-group size {best_wg}."
            rec_status = "Caution: Precision Accuracy Warning"
        else:
            combined_speedup = round(speedup_wg * (prec_speedup if acc_passed else 1.0), 2)
            rec_text = f"Recommended Configuration: Work-Group Size = {best_wg}, Precision = {'FP16S' if acc_passed else 'FP32'}. Slowest operation identified as '{slowest_k}'. Measured performance improvement up to {combined_speedup}x over baseline while maintaining numerical stability."
            rec_status = "Optimal Configuration Verified"

        final_recommendation = {
            "status": rec_status,
            "text": rec_text,
            "recommended_work_group": best_wg,
            "recommended_precision": "FP16S" if acc_passed else "FP32",
            "slowest_kernel_identified": slowest_k,
            "projected_speedup": round(speedup_wg * (prec_speedup if acc_passed else 1.0), 2)
        }

    return {
        "device": active_dev,
        "all_devices": all_devs,
        "baseline": r_baseline["results"] if r_baseline else None,
        "baseline_time_ms": baseline_time_ms,
        "latest_optimized_time_ms": latest_optimized_time_ms,
        "latest_mlups": latest_mlups or baseline_mlups,
        "latest_speedup": latest_speedup,
        "metric_statuses": metric_statuses,
        "latest_bottleneck": r_bottleneck["results"] if r_bottleneck else None,
        "latest_workgroup": r_workgroup["results"] if r_workgroup else None,
        "latest_memory": r_memory["results"] if r_memory else None,
        "latest_accuracy": r_accuracy["results"] if r_accuracy else None,
        "final_recommendation": final_recommendation
    }

@app.post("/api/autotune/clear")
def clear_autotune_results():
    """Clears all AutoTune experiment results with confirmation."""
    clear_all_autotune_runs()
    return {"message": "All experimental results cleared successfully."}

@app.get("/api/autotune/export/csv")
def export_autotune_csv():
    """Exports all actual experimental results as CSV for college evaluation."""
    runs = get_all_autotune_runs()
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "Run ID", "Metric Type", "Timestamp", "GPU Device",
        "Parameters", "Execution Time (ms)", "MLUPS", "Speedup", "Key Findings"
    ])

    for r in runs:
        m_type = r["metric_type"]
        res = r["results"]
        time_ms = res.get("total_gpu_time_ms") or res.get("best_time_ms") or res.get("execution_time_ms") or ""
        mlups = ""
        speedup = res.get("max_speedup") or res.get("tested", {}).get("speedup") or ""
        
        findings = ""
        if m_type == "bottleneck":
            findings = f"Bottleneck: {res.get('slowest_kernel')} ({res.get('slowest_kernel_pct')}%)"
        elif m_type == "workgroup":
            findings = f"Best WG: {res.get('best_work_group_size')} (Speedup: {res.get('max_speedup')}x)"
        elif m_type == "memory":
            findings = f"Grid: {res.get('total_cells')} cells, FP16 saving: {res.get('memory_saving_pct')}%"
        elif m_type == "accuracy":
            findings = f"MAE: {res.get('tested', {}).get('mae')}, Relative Err: {res.get('tested', {}).get('relative_error_pct')}%, Passed: {res.get('passed_tolerance')}"
        elif m_type == "baseline":
            findings = f"Baseline WG=64, FP32, MLUPS: {res.get('mlups')}"

        writer.writerow([
            r["id"], m_type, r["created_at"], r["device_name"],
            json.dumps(r["parameters"]), time_ms, mlups, speedup, findings
        ])

    return Response(
        content=output.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=autotune_fx_results.csv"}
    )

@app.get("/api/autotune/export/json")
def export_autotune_json():
    """Exports full structured experimental history as JSON."""
    runs = get_all_autotune_runs()
    overview = get_autotune_overview()
    return {
        "system": overview.get("device"),
        "overview": overview,
        "runs": runs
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

# =============================================================================
# Aerodynamic Fan Benchmarking Laboratory Endpoints
# =============================================================================

@app.get("/api/aero/models")
def get_aero_models():
    """Returns active Fan A, B, C models with validation metadata and 3D mesh preview geometry."""
    models = get_active_models()
    out = {}
    for sk in ["fan_a", "fan_b", "fan_c"]:
        m = dict(models[sk])
        try:
            verts, tris, _ = load_mesh_file(Path(m["stl_path"]))
            m["preview"] = extract_preview_data(verts, tris, max_tris=2500)
        except Exception as e:
            m["preview"] = None
            m["preview_error"] = str(e)
        out[sk] = m
    return {"models": out, "normalization_100mm": compute_normalization_table(models, 100.0)}


@app.post("/api/aero/models/{slot_key}/upload")
async def upload_aero_model(
    slot_key: str,
    file: UploadFile = File(...),
    name: str = Form(""),
    manufacturer_model: str = Form("Custom Imported CAD Model"),
    source_url: str = Form("Local User Upload"),
):
    """Imports and validates a custom STL or OBJ mesh into Fan A, B, or C."""
    if slot_key not in ("fan_a", "fan_b", "fan_c"):
        raise HTTPException(status_code=400, detail="slot_key must be fan_a, fan_b, or fan_c")

    orig_name = file.filename or f"{slot_key}.stl"
    upload_dir = AERO_MODELS_DIR / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)
    raw_path = upload_dir / f"{slot_key}_{orig_name}"

    content = await file.read()
    raw_path.write_bytes(content)

    try:
        verts, tris, load_warns = load_mesh_file(raw_path)
        validation = inspect_and_validate_mesh(verts, tris)
        validation["warnings"] = list(dict.fromkeys(load_warns + validation.get("warnings", [])))
        if not validation["valid"]:
            raise HTTPException(status_code=422, detail="; ".join(validation["errors"]))

        # Store standardized binary STL copy
        bin_path = upload_dir / f"{slot_key}_converted.stl"
        write_binary_stl(bin_path, verts, tris, f"Uploaded {orig_name}")

        models = get_active_models()
        slot_letter = {"fan_a": "A", "fan_b": "B", "fan_c": "C"}[slot_key]
        models[slot_key] = {
            "slot": slot_letter,
            "model_id": "custom_upload",
            "name": name.strip() or f"Fan {slot_letter}: {Path(orig_name).stem}",
            "manufacturer_model": manufacturer_model,
            "source_url": source_url,
            "blade_geometry": f"Imported {Path(orig_name).suffix.upper()} ({validation['triangle_count']} triangles)",
            "stl_path": str(bin_path),
            "filename": bin_path.name,
            "source_type": "custom_upload",
            "validation": validation,
        }
        save_active_models(models)
        resp_model = dict(models[slot_key])
        resp_model["preview"] = extract_preview_data(verts, tris, max_tris=2500)
        return {"model": resp_model}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=422, detail=str(e))


@app.post("/api/aero/models/{slot_key}/reset")
def reset_aero_model(slot_key: str):
    """Restores a fan slot back to its canonical SDF design."""
    try:
        models = reset_slot_to_canonical(slot_key)
        m = dict(models[slot_key])
        verts, tris, _ = load_mesh_file(Path(m["stl_path"]))
        m["preview"] = extract_preview_data(verts, tris, max_tris=2500)
        return {"model": m}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/aero/normalize")
def preview_aero_normalization(payload: Dict[str, Any]):
    """Computes uniform scaling normalization table for the specified reference diameter."""
    ref_d = float(payload.get("ref_diameter_mm", 100.0))
    if ref_d < 20.0 or ref_d > 500.0:
        raise HTTPException(status_code=422, detail="ref_diameter_mm must be between 20 and 500 mm.")
    models = get_active_models()
    return {"ref_diameter_mm": ref_d, "table": compute_normalization_table(models, ref_d)}


@app.post("/api/aero/run")
async def start_aero_benchmark(cfg: AeroBenchmarkConfig, background_tasks: BackgroundTasks):
    """Queues and executes a controlled 3-fan FluidX3D aerodynamic comparison."""
    if runner.lock.locked():
        raise HTTPException(
            status_code=409,
            detail=f"GPU engine is busy ({runner.current_exp_id}). Sequential execution protects benchmark integrity."
        )
    models = get_active_models()
    run_id = generate_aero_run_id()
    create_aero_benchmark(run_id, cfg.name, cfg.model_dump(), models)
    background_tasks.add_task(run_aero_benchmark_task, run_id, cfg)
    return {"run_id": run_id, "status": "pending", "message": f"Aerodynamic benchmark {run_id} queued."}


@app.get("/api/aero/runs")
def get_aero_runs():
    return list_aero_benchmarks()


@app.get("/api/aero/runs/{run_id}")
def get_aero_run_detail(run_id: str):
    rec = get_aero_benchmark(run_id)
    if not rec:
        raise HTTPException(status_code=404, detail="Aerodynamic benchmark run not found.")
    return rec


@app.post("/api/aero/runs/{run_id}/rank")
def recompute_aero_ranking(run_id: str, payload: AeroRankingWeights):
    """Recomputes multi-objective composite ranking dynamically with user weights."""
    rec = get_aero_benchmark(run_id)
    if not rec or rec.get("status") != "completed":
        raise HTTPException(status_code=400, detail="Completed aerodynamic benchmark required.")
    res = rec["results"]
    updated_rank = compute_rankings_and_insights(
        res["fans"],
        payload.weights,
        res["comparison_mode"],
        res["rpm_magnitude"],
        res["tip_speed_ms"],
    )
    res["ranking_and_insights"] = updated_rank
    save_aero_results(run_id, "completed", res, rec.get("log_tail", ""))
    return updated_rank


@app.get("/api/aero/runs/{run_id}/slice/{slot_key}")
def get_aero_slice(run_id: str, slot_key: str):
    """Serves 2D mid-plane XZ velocity/pressure/vorticity slice data from FluidX3D."""
    if slot_key not in ("fan_a", "fan_b", "fan_c"):
        raise HTTPException(status_code=400, detail="Invalid slot key.")
    slice_file = (AERO_RESULTS_DIR / run_id / slot_key / "slice_mid_y.json").resolve()
    if not str(slice_file).startswith(str(AERO_RESULTS_DIR.resolve())) or not slice_file.exists():
        raise HTTPException(status_code=404, detail="Slice data not found.")
    return FileResponse(slice_file, media_type="application/json")


@app.get("/api/aero/runs/{run_id}/files/{slot_key}/{filename}")
def get_aero_file(run_id: str, slot_key: str, filename: str):
    if slot_key not in ("fan_a", "fan_b", "fan_c"):
        raise HTTPException(status_code=400, detail="Invalid slot key.")
    target = (AERO_RESULTS_DIR / run_id / slot_key / filename).resolve()
    if not str(target).startswith(str(AERO_RESULTS_DIR.resolve())) or not target.exists():
        raise HTTPException(status_code=404, detail="File not found.")
    media = "image/png" if target.suffix.lower() == ".png" else "application/octet-stream"
    return FileResponse(target, media_type=media)


@app.get("/api/aero/runs/{run_id}/export/csv")
def export_aero_csv(run_id: str):
    rec = get_aero_benchmark(run_id)
    if not rec or not rec.get("results"):
        raise HTTPException(status_code=404, detail="Completed results not found.")
    res = rec["results"]
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "Slot", "Fan Name", "Original D (mm)", "Normalized D (mm)", "Scale Factor",
        "RPM", "Tip Speed (m/s)", "Mean Axial Vel (m/s)", "Volumetric Flow (m3/s)",
        "Volumetric Flow (CFM)", "Static dP (Pa)", "Total dP (Pa)", "Uniformity (0-1)",
        "Recirculation (%)", "Turbulence Intensity (%)", "Mean Vorticity (1/s)",
        "Air Power (W)", "Torque / Shaft Power / Efficiency", "Compute Time (s)"
    ])
    fans = res.get("fans", {})
    norm_map = {r["slot_key"]: r for r in res.get("normalization_table", [])}
    for sk in ["fan_a", "fan_b", "fan_c"]:
        if sk not in fans:
            continue
        f = fans[sk]
        m = f["metrics"]
        n = norm_map.get(sk, {})
        writer.writerow([
            f["slot"], f["name"], n.get("original_diameter_mm"), n.get("normalized_diameter_mm"),
            n.get("scale_factor"), m.get("rpm_magnitude"), m.get("tip_speed_ms"),
            round(m.get("mean_axial_velocity_ms", 0), 4), round(m.get("volumetric_flow_m3s", 0), 6),
            round(m.get("volumetric_flow_cfm", 0), 2), round(m.get("static_pressure_rise_pa", 0), 3),
            round(m.get("total_pressure_rise_pa", 0), 3), round(m.get("velocity_uniformity", 0), 4),
            round(m.get("recirculation_pct", 0), 2),
            round(m.get("turbulence_intensity_pct", 0), 2) if m.get("turbulence_intensity_pct", -1) >= 0 else "Unavailable",
            round(m.get("mean_vorticity_s", 0), 2), round(m.get("air_power_w", 0), 4),
            "Unavailable (moving-boundary Ladd force extension needed)",
            round(m.get("compute_time_s", 0), 3),
        ])
    return Response(
        content=output.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={run_id}_aerodynamic_comparison.csv"}
    )


# Mount frontend production build if available
FRONTEND_DIST = PROJECT_ROOT / "harness" / "frontend" / "dist"
if FRONTEND_DIST.exists():
    from fastapi.staticfiles import StaticFiles
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="frontend")


