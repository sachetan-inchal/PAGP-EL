import asyncio
import uuid
from datetime import datetime
from typing import List, Dict, Any, Optional, Literal
from pydantic import BaseModel, Field

from config_manager import SimulationParams, generate_experiment_id, GRID_PRESETS
from simulation_runner import runner
from database import (
    create_experiment,
    get_experiment,
    create_batch,
    update_batch_progress,
    update_batch_results
)

class BenchmarkRequest(BaseModel):
    name: str = Field(default="Automated Benchmark Suite", max_length=100)
    benchmark_type: Literal["grid_scaling", "velocity_sweep", "device_comparison", "custom"] = Field(
        default="grid_scaling",
        description="Type of controlled parallel architecture experiment"
    )
    fan_geometry: Literal["radial_blower", "axial_propeller"] = Field(
        default="radial_blower",
        description="Fixed 3D fan geometry for the suite"
    )
    base_velocity: float = Field(
        default=0.10,
        ge=0.01,
        le=0.30,
        description="Airflow lattice velocity"
    )
    base_reynolds_number: float = Field(
        default=100000.0,
        ge=1000.0,
        le=1000000.0,
        description="Reynolds number"
    )
    timesteps_per_run: int = Field(
        default=200,
        ge=50,
        le=5000,
        description="Controlled time steps executed for each run"
    )
    device_id: int = Field(
        default=0,
        description="Primary execution device"
    )
    custom_runs: Optional[List[SimulationParams]] = None

def generate_batch_id() -> str:
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    short_hash = uuid.uuid4().hex[:6]
    return f"batch_{timestamp}_{short_hash}"

def build_experiment_plan(request: BenchmarkRequest) -> List[SimulationParams]:
    if request.custom_runs:
        return request.custom_runs

    plan: List[SimulationParams] = []

    if request.benchmark_type == "grid_scaling":
        # Controlled scaling across Small, Medium, Large grid presets
        for preset in ["small", "medium", "large"]:
            plan.append(SimulationParams(
                name=f"{request.name} - {preset.capitalize()} Grid",
                mesh_variant=request.fan_geometry,
                velocity=request.base_velocity,
                reynolds_number=request.base_reynolds_number,
                grid_preset=preset,
                timesteps=request.timesteps_per_run,
                dt=10,
                device_id=request.device_id,
                headless=True,
                export_frames=True,
                export_video_s=1.0
            ))

    elif request.benchmark_type == "velocity_sweep":
        # Vary velocity from 0.05 to 0.20 with fixed medium grid
        for vel in [0.05, 0.10, 0.15, 0.20]:
            plan.append(SimulationParams(
                name=f"{request.name} - u={vel:.2f}",
                mesh_variant=request.fan_geometry,
                velocity=vel,
                reynolds_number=request.base_reynolds_number,
                grid_preset="medium",
                timesteps=request.timesteps_per_run,
                dt=10,
                device_id=request.device_id,
                headless=True,
                export_frames=True,
                export_video_s=1.0
            ))

    elif request.benchmark_type == "device_comparison":
        # Compare Device 0 (NVIDIA RTX 3050) vs Device 1 (Intel iGPU)
        for dev_id in [0, 1]:
            plan.append(SimulationParams(
                name=f"{request.name} - Device {dev_id}",
                mesh_variant=request.fan_geometry,
                velocity=request.base_velocity,
                reynolds_number=request.base_reynolds_number,
                grid_preset="small",  # Use small preset for safe cross-device execution
                timesteps=request.timesteps_per_run,
                dt=10,
                device_id=dev_id,
                headless=True,
                export_frames=True,
                export_video_s=1.0
            ))

    elif request.benchmark_type == "custom" and request.custom_runs:
        plan = request.custom_runs

    return plan

def calculate_pagp_metrics(experiments: List[Dict[str, Any]], benchmark_type: str) -> Dict[str, Any]:
    series_data = []

    for exp in experiments:
        metrics = exp.get("metrics", {})
        timings = exp.get("timings", {})
        params = exp.get("parameters", {})

        compute_s = float(timings.get("compute_time_s", 0.0))
        cells = int(metrics.get("lattice_cells", 0))
        steps = int(metrics.get("timesteps", 0))

        # PAGP throughput: MLUPs/s = (cells * steps) / (compute_time_s * 1e6)
        mlups = (cells * steps) / (compute_s * 1e6) if compute_s > 0 else float(metrics.get("mlups_avg", 0.0))

        series_data.append({
            "experiment_id": exp["id"],
            "name": exp["name"],
            "grid_preset": params.get("grid_preset", "custom"),
            "device_name": metrics.get("device_name", "OpenCL Device"),
            "device_id": params.get("device_id", 0),
            "velocity": params.get("velocity", 0.1),
            "reynolds_number": params.get("reynolds_number", 100000.0),
            "lattice_cells": cells,
            "timesteps": steps,
            "compute_time_s": round(compute_s, 4),
            "init_time_s": round(float(timings.get("init_time_s", 0.0)), 4),
            "export_time_s": round(float(timings.get("export_time_s", 0.0)), 4),
            "total_time_s": round(float(timings.get("total_time_s", 0.0)), 4),
            "mlups_avg": round(mlups, 2),
            "vram_allocated_mb": metrics.get("vram_allocated_mb", 0),
            "estimated_bandwidth_gbs": round((mlups * 93.0) / 1000.0, 2)
        })

    # Speedup calculations (strictly using isolated compute_time_s)
    baseline_label = ""
    if series_data:
        if benchmark_type == "grid_scaling":
            # Baseline is the smallest grid run
            baseline_item = series_data[0]
            baseline_cells = baseline_item["lattice_cells"]
            baseline_compute = baseline_item["compute_time_s"]
            baseline_label = f"Baseline: Small Grid ({baseline_cells:,} cells, {baseline_compute:.4f}s compute)"

            for item in series_data:
                # Workload throughput ratio S_throughput = MLUPs(item) / MLUPs(baseline)
                s_throughput = item["mlups_avg"] / max(baseline_item["mlups_avg"], 1e-6)
                item["speedup"] = round(s_throughput, 2)
                item["speedup_interpretation"] = f"{item['speedup']}x throughput relative to Small grid (GPU warp saturation)"

        elif benchmark_type == "device_comparison" and len(series_data) >= 2:
            # Baseline is secondary device (e.g. Intel iGPU)
            baseline_item = series_data[-1]  # Device 1
            t_baseline = baseline_item["compute_time_s"]
            baseline_label = f"Baseline: {baseline_item['device_name']} ({t_baseline:.4f}s compute)"

            for item in series_data:
                s = t_baseline / max(item["compute_time_s"], 1e-6)
                item["speedup"] = round(s, 2)
                item["speedup_interpretation"] = f"{item['speedup']}x speedup relative to {baseline_item['device_name']}"

        else:
            # Generic baseline: first run in sequence
            baseline_item = series_data[0]
            t_baseline = baseline_item["compute_time_s"]
            baseline_label = f"Baseline: {baseline_item['name']}"

            for item in series_data:
                s = t_baseline / max(item["compute_time_s"], 1e-6)
                item["speedup"] = round(s, 2)
                item["speedup_interpretation"] = f"{item['speedup']}x relative to {baseline_item['name']}"

    return {
        "benchmark_type": benchmark_type,
        "baseline_label": baseline_label,
        "parallel_paradigm": "OpenCL 3.0 Massive Data Parallelism (1 Work-Item per Lattice Cell)",
        "workgroup_size": 1024,
        "efficiency_analysis": "Parallel efficiency E = S/P is only mathematically meaningful when comparing identical architectures with scaled core counts. For heterogeneous device and grid-size scaling, throughput (MLUPs/s) and VRAM bandwidth saturation are the primary PAGP metrics.",
        "series": series_data
    }

async def run_benchmark_batch(batch_id: str, request: BenchmarkRequest):
    plan = build_experiment_plan(request)
    exp_ids = []

    # Pre-generate experiment IDs and record in batch
    for p in plan:
        eid = generate_experiment_id()
        exp_ids.append(eid)
        create_experiment(eid, p.name, p.model_dump())

    create_batch(batch_id, request.name, request.benchmark_type, len(plan), exp_ids)

    try:
        completed = 0
        for p, eid in zip(plan, exp_ids):
            update_batch_progress(batch_id, completed, "running")
            # Execute simulation via runner sequentially to prevent GPU contention
            await runner.run(eid, p)
            completed += 1
            update_batch_progress(batch_id, completed, "running")

        # Gather completed experiments
        experiment_records = []
        for eid in exp_ids:
            rec = get_experiment(eid)
            if rec:
                experiment_records.append(rec)

        summary_metrics = calculate_pagp_metrics(experiment_records, request.benchmark_type)
        update_batch_results(batch_id, "completed", summary_metrics, exp_ids)

    except Exception as e:
        update_batch_results(batch_id, "failed", {"error": str(e)}, exp_ids)
