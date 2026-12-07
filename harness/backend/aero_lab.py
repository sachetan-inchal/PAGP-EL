"""
Aerodynamic Fan Benchmarking Laboratory — Backend Orchestrator, Ranking & Insights Engine
"""

import asyncio
import json
import math
import uuid
import shutil
from datetime import datetime
from pathlib import Path
from typing import Dict, Any, List, Optional, Literal
from pydantic import BaseModel, Field

from aero_mesh import (
    AERO_MODELS_DIR,
    ensure_canonical_sdf_models,
    load_mesh_file,
    inspect_and_validate_mesh,
    normalize_mesh_to_binary_stl,
    extract_preview_data,
)
from simulation_runner import runner, PROJECT_ROOT, BIN_DIR, EXE_PATH
from database import (
    create_aero_benchmark,
    update_aero_progress,
    save_aero_results,
    get_aero_benchmark,
    list_aero_benchmarks,
)

AERO_EXPERIMENTS_DIR = PROJECT_ROOT / "harness" / "experiments" / "aero"
AERO_RESULTS_DIR = PROJECT_ROOT / "harness" / "results" / "aero"
AERO_EXPERIMENTS_DIR.mkdir(parents=True, exist_ok=True)
AERO_RESULTS_DIR.mkdir(parents=True, exist_ok=True)

# Active working fan catalog (starts with canonical SDF fans A, B, C; slots can be overridden by user upload)
_ACTIVE_MODELS_FILE = AERO_MODELS_DIR / "active_slots.json"


def get_active_models() -> Dict[str, Dict[str, Any]]:
    canonical = ensure_canonical_sdf_models()
    if _ACTIVE_MODELS_FILE.exists():
        try:
            saved = json.loads(_ACTIVE_MODELS_FILE.read_text(encoding="utf-8"))
            if set(saved.keys()) == {"fan_a", "fan_b", "fan_c"}:
                return saved
        except Exception:
            pass
    _ACTIVE_MODELS_FILE.write_text(json.dumps(canonical, indent=2), encoding="utf-8")
    return canonical


def save_active_models(models: Dict[str, Dict[str, Any]]):
    _ACTIVE_MODELS_FILE.write_text(json.dumps(models, indent=2), encoding="utf-8")


def reset_slot_to_canonical(slot_key: str) -> Dict[str, Dict[str, Any]]:
    canonical = ensure_canonical_sdf_models()
    if slot_key not in canonical:
        raise ValueError(f"Invalid fan slot '{slot_key}'")
    active = get_active_models()
    active[slot_key] = canonical[slot_key]
    save_active_models(active)
    return active


class AeroBenchmarkConfig(BaseModel):
    name: str = Field(default="Controlled 3-Fan Aerodynamic Comparison", max_length=120)
    ref_diameter_mm: float = Field(default=100.0, ge=20.0, le=500.0)
    fluid_density: float = Field(default=1.225, ge=0.1, le=2000.0)
    kinematic_viscosity: float = Field(default=1.48e-5, ge=1e-7, le=1e-1)
    inlet_velocity_ms: float = Field(default=1.5, ge=0.0, le=50.0)
    outlet_pressure_pa: float = Field(default=0.0, ge=-5000.0, le=5000.0)
    comparison_mode: Literal["same_rpm", "same_tip_speed"] = Field(default="same_rpm")
    rpm: float = Field(default=3000.0, ge=100.0, le=20000.0)
    target_tip_speed_ms: float = Field(default=15.708, ge=1.0, le=120.0)
    vram_mb: int = Field(default=110, ge=60, le=600)
    timesteps: int = Field(default=800, ge=200, le=5000)
    dt: int = Field(default=8, ge=1, le=32)
    shroud_enabled: bool = Field(default=False)
    device_id: int = Field(default=0, ge=0, le=7)
    export_frames: bool = Field(default=True)
    export_video_s: float = Field(default=0.6, ge=0.2, le=5.0)
    weights: Dict[str, float] = Field(
        default_factory=lambda: {
            "volumetric_flow_cfm": 0.40,
            "total_pressure_rise_pa": 0.25,
            "velocity_uniformity": 0.20,
            "turbulence_intensity_pct": 0.15,
        }
    )


class AeroRankingWeights(BaseModel):
    weights: Dict[str, float]


def generate_aero_run_id() -> str:
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    return f"aero_{ts}_{uuid.uuid4().hex[:6]}"


def compute_normalization_table(models: Dict[str, Dict[str, Any]], ref_diameter_mm: float) -> List[Dict[str, Any]]:
    rows = []
    for slot_key in ["fan_a", "fan_b", "fan_c"]:
        m = models[slot_key]
        val = m.get("validation", {})
        orig_d = float(val.get("original_diameter_mm") or ref_diameter_mm)
        scale = ref_diameter_mm / orig_d if orig_d > 0 else 1.0
        rows.append({
            "slot_key": slot_key,
            "slot": m["slot"],
            "name": m["name"],
            "model_id": m.get("model_id", "custom_mesh"),
            "source_type": m.get("source_type", "custom_upload"),
            "original_diameter_mm": round(orig_d, 2),
            "normalized_diameter_mm": round(ref_diameter_mm, 2),
            "scale_factor": round(scale, 4),
            "hub_to_tip_ratio": val.get("hub_to_tip_ratio", 0.25),
            "blade_count": val.get("blade_count"),
            "axial_height_normalized_mm": round(float(val.get("axial_height_mm", 20.0)) * scale, 2),
            "is_watertight": val.get("is_watertight", True),
            "blade_geometry": m.get("blade_geometry", ""),
        })
    return rows


# Metrics definition: (key, label, unit, goal ['max'|'min'])
RANKABLE_METRICS = [
    ("volumetric_flow_cfm", "Volumetric Airflow", "CFM", "max"),
    ("total_pressure_rise_pa", "Total Pressure Rise", "Pa", "max"),
    ("static_pressure_rise_pa", "Static Pressure Rise", "Pa", "max"),
    ("mean_axial_velocity_ms", "Mean Axial Velocity", "m/s", "max"),
    ("velocity_uniformity", "Velocity Uniformity", "0-1", "max"),
    ("turbulence_intensity_pct", "Turbulence Intensity", "%", "min"),
    ("air_power_w", "Aerodynamic Fluid Power", "W", "max"),
    ("efficiency_pct", "Fan Efficiency", "%", "max"),
]


def compute_rankings_and_insights(
    fan_results: Dict[str, Dict[str, Any]],
    weights: Dict[str, float],
    comparison_mode: str,
    rpm_used: float,
    tip_speed_used: float,
) -> Dict[str, Any]:
    """
    Computes:
      - Ranking A: Independent ranking per measurable metric (marking unavailable metrics clearly)
      - Ranking B: Weighted normalized multi-objective composite score (excluding unavailable metrics)
      - Data-backed experimental insights strictly derived from observed simulation results
    """
    slots = ["fan_a", "fan_b", "fan_c"]
    individual_rankings: Dict[str, Any] = {}

    for m_key, m_label, m_unit, goal in RANKABLE_METRICS:
        valid_entries = []
        unavailable_entries = []
        for sk in slots:
            fr = fan_results.get(sk, {})
            val = fr.get("metrics", {}).get(m_key)
            # Check valid numeric value (turbulence_intensity_pct == -1 means <2 samples -> unavailable)
            if val is None or (m_key == "turbulence_intensity_pct" and val < 0):
                unavailable_entries.append({
                    "slot_key": sk,
                    "name": fr.get("name", sk),
                    "reason": fr.get("metrics", {}).get("efficiency_unavailable_reason", "Not measurable by current solver configuration"),
                })
            else:
                valid_entries.append({
                    "slot_key": sk,
                    "name": fr.get("name", sk),
                    "value": float(val),
                })

        if not valid_entries:
            individual_rankings[m_key] = {
                "metric": m_key,
                "label": m_label,
                "unit": m_unit,
                "goal": goal,
                "goal_explanation": "Higher is better" if goal == "max" else "Lower is better",
                "available": False,
                "reason": unavailable_entries[0]["reason"] if unavailable_entries else "Metric unavailable",
                "ranking": [],
            }
            continue

        sorted_entries = sorted(
            valid_entries,
            key=lambda x: x["value"],
            reverse=(goal == "max"),
        )
        for rank_idx, item in enumerate(sorted_entries, start=1):
            item["rank"] = rank_idx

        individual_rankings[m_key] = {
            "metric": m_key,
            "label": m_label,
            "unit": m_unit,
            "goal": goal,
            "goal_explanation": "Higher is better" if goal == "max" else "Lower is better",
            "available": True,
            "ranking": sorted_entries,
        }

    # Multi-objective weighted ranking (Ranking B) — excludes unavailable metrics and renormalizes weights
    active_weights: Dict[str, float] = {}
    excluded_metrics: List[str] = []
    for m_key, raw_w in weights.items():
        if raw_w <= 0:
            continue
        if m_key in individual_rankings and individual_rankings[m_key]["available"]:
            active_weights[m_key] = float(raw_w)
        else:
            excluded_metrics.append(m_key)

    weight_sum = sum(active_weights.values())
    norm_weights = {k: (v / weight_sum) for k, v in active_weights.items()} if weight_sum > 0 else {}

    composite_scores: List[Dict[str, Any]] = []
    for sk in slots:
        fr = fan_results.get(sk, {})
        metric_scores: Dict[str, float] = {}
        total_score = 0.0
        for m_key, w in norm_weights.items():
            meta = next(m for m in RANKABLE_METRICS if m[0] == m_key)
            goal = meta[3]
            vals = [e["value"] for e in individual_rankings[m_key]["ranking"]]
            v_min, v_max = min(vals), max(vals)
            val = float(fr["metrics"][m_key])
            if abs(v_max - v_min) < 1e-12:
                norm_val = 1.0
            elif goal == "max":
                norm_val = (val - v_min) / (v_max - v_min)
            else:
                norm_val = (v_max - val) / (v_max - v_min)
            metric_scores[m_key] = round(norm_val * 100.0, 1)
            total_score += w * norm_val * 100.0

        composite_scores.append({
            "slot_key": sk,
            "name": fr.get("name", sk),
            "composite_score": round(total_score, 2),
            "metric_scores": metric_scores,
        })

    composite_scores.sort(key=lambda x: x["composite_score"], reverse=True)
    for idx, c in enumerate(composite_scores, start=1):
        c["rank"] = idx

    # Experimental Insights (strictly supported by measured values)
    insights: List[str] = []
    if individual_rankings["volumetric_flow_cfm"]["available"]:
        top_q = individual_rankings["volumetric_flow_cfm"]["ranking"][0]
        insights.append(
            f"{top_q['name']} delivered the highest volumetric airflow at {top_q['value']:.2f} CFM "
            f"({fan_results[top_q['slot_key']]['metrics']['volumetric_flow_m3s']:.5f} m^3/s)."
        )
    if individual_rankings["total_pressure_rise_pa"]["available"]:
        top_p = individual_rankings["total_pressure_rise_pa"]["ranking"][0]
        insights.append(
            f"{top_p['name']} achieved the highest total pressure rise across the rotor control surface at {top_p['value']:.2f} Pa."
        )
    if individual_rankings["velocity_uniformity"]["available"]:
        top_u = individual_rankings["velocity_uniformity"]["ranking"][0]
        insights.append(
            f"{top_u['name']} produced the most spatially uniform downstream velocity field (Uniformity Index = {top_u['value']:.3f})."
        )
    if individual_rankings["turbulence_intensity_pct"]["available"]:
        low_ti = individual_rankings["turbulence_intensity_pct"]["ranking"][0]
        high_ti = individual_rankings["turbulence_intensity_pct"]["ranking"][-1]
        insights.append(
            f"{low_ti['name']} exhibited the lowest time-resolved wake turbulence intensity at {low_ti['value']:.2f}%, "
            f"whereas {high_ti['name']} recorded {high_ti['value']:.2f}%."
        )
    if not individual_rankings["efficiency_pct"]["available"]:
        insights.append(
            "Mechanical shaft power and aerodynamic fan efficiency (eta) were marked UNAVAILABLE because FluidX3D's stock "
            "update_force_field() omits surface-only moving-wall Ladd momentum exchange; excluded cleanly from multi-objective ranking."
        )

    if composite_scores:
        winner = composite_scores[0]
        mode_desc = f"Same RPM ({rpm_used:.0f} RPM)" if comparison_mode == "same_rpm" else f"Same Tip Speed ({tip_speed_used:.2f} m/s)"
        insights.append(
            f"Under identical {mode_desc} operating and grid conditions across these three tested geometries, "
            f"{winner['name']} ranked #1 overall with a composite weighted score of {winner['composite_score']:.1f}/100."
        )

    return {
        "individual_rankings": individual_rankings,
        "multi_objective_ranking": {
            "normalized_weights": {k: round(v * 100.0, 1) for k, v in norm_weights.items()},
            "excluded_unavailable_metrics": excluded_metrics,
            "ranking": composite_scores,
        },
        "insights": insights,
    }


def _sdf_type_for_model(model_meta: Dict[str, Any]) -> int:
    mid = model_meta.get("model_id", "")
    if mid == "sdf_swept_axial":
        return 1
    if mid == "sdf_toroidal":
        return 2
    if mid == "sdf_centrifugal":
        return 3
    return 0


def _sign_rpm_for_model(model_meta: Dict[str, Any], rpm_mag: float) -> float:
    """
    Matches each canonical SDF rotor's forward-pitch drive direction so all three fans
    draw intake air naturally from the +Z chamber side at identical |RPM|.
    """
    mid = model_meta.get("model_id", "")
    if mid in ("sdf_swept_axial", "sdf_toroidal"):
        return -abs(rpm_mag)
    return abs(rpm_mag)


async def run_aero_benchmark_task(run_id: str, cfg: AeroBenchmarkConfig):
    """Runs all 3 normalized fans sequentially on GPU under identical operating conditions."""
    models = get_active_models()
    run_dir = AERO_RESULTS_DIR / run_id
    run_dir.mkdir(parents=True, exist_ok=True)
    log_lines: List[str] = []

    def add_log(msg: str):
        log_lines.append(msg)

    async with runner.lock:
        runner.current_exp_id = run_id
        runner.status = "running"
        try:
            # Verify binary exists
            if not EXE_PATH.exists():
                raise RuntimeError("bin/FluidX3D.exe not found. Build Solution in Release x64 first.")

            norm_table = compute_normalization_table(models, cfg.ref_diameter_mm)
            ref_d_m = cfg.ref_diameter_mm * 1e-3

            # Calculate RPM & tip speed based on comparison mode
            if cfg.comparison_mode == "same_rpm":
                rpm_mag = cfg.rpm
                tip_speed_ms = math.pi * ref_d_m * (rpm_mag / 60.0)
            else:
                tip_speed_ms = cfg.target_tip_speed_ms
                rpm_mag = (60.0 * tip_speed_ms) / (math.pi * ref_d_m)

            fan_results: Dict[str, Dict[str, Any]] = {}
            slots = ["fan_a", "fan_b", "fan_c"]

            for idx, slot_key in enumerate(slots):
                m = models[slot_key]
                fan_name = m["name"]
                stage_msg = f"Simulating {fan_name} ({idx + 1}/3)..."
                add_log(f"[AERO LAB] {stage_msg}")
                update_aero_progress(run_id, "running", stage_msg, idx, "\n".join(log_lines[-80:]))

                fan_export_dir = run_dir / slot_key
                fan_export_dir.mkdir(parents=True, exist_ok=True)

                # Normalize mesh to ref_diameter_mm
                norm_stl = fan_export_dir / f"normalized_{slot_key}.stl"
                norm_info = normalize_mesh_to_binary_stl(Path(m["stl_path"]), norm_stl, cfg.ref_diameter_mm)

                sdf_type = _sdf_type_for_model(m)
                signed_rpm = _sign_rpm_for_model(m, rpm_mag)

                cfg_path = AERO_EXPERIMENTS_DIR / f"{run_id}_{slot_key}.cfg"
                cfg_lines = [
                    "aero_mode = true",
                    f"sdf_type = {sdf_type}",
                    f"vram_mb = {cfg.vram_mb}",
                    f"mesh_path = {norm_stl.as_posix()}",
                    f"ref_diameter_mm = {cfg.ref_diameter_mm}",
                    f"fluid_density = {cfg.fluid_density}",
                    f"kinematic_viscosity = {cfg.kinematic_viscosity}",
                    f"inlet_velocity_ms = {cfg.inlet_velocity_ms}",
                    f"outlet_pressure_pa = {cfg.outlet_pressure_pa}",
                    f"rpm = {signed_rpm:.4f}",
                    f"timesteps = {cfg.timesteps}",
                    f"dt = {cfg.dt}",
                    f"shroud_enabled = {'true' if cfg.shroud_enabled else 'false'}",
                    f"aero_export_dir = {fan_export_dir.as_posix()}/",
                    "headless = true",
                    f"export_frames = {'true' if cfg.export_frames else 'false'}",
                    f"export_video_s = {cfg.export_video_s}",
                ]
                cfg_path.write_text("\n".join(cfg_lines) + "\n", encoding="utf-8")

                cmd = [str(EXE_PATH), str(cfg.device_id), "--config", str(cfg_path)]
                proc = await asyncio.create_subprocess_exec(
                    *cmd,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.STDOUT,
                    stdin=asyncio.subprocess.PIPE,
                    cwd=str(PROJECT_ROOT),
                    limit=10 * 1024 * 1024,
                )
                if proc.stdin:
                    try:
                        proc.stdin.write(b"\n")
                        await proc.stdin.drain()
                        proc.stdin.close()
                    except Exception:
                        pass

                while True:
                    try:
                        line = await proc.stdout.readline()
                    except ValueError:
                        line = await proc.stdout.read(65536)
                    if not line:
                        break
                    decoded = line.decode("utf-8", errors="replace").rstrip()
                    if decoded:
                        add_log(f"[{m['slot']}] {decoded}")

                await proc.wait()
                if proc.returncode != 0:
                    raise RuntimeError(f"FluidX3D failed for {fan_name} with exit code {proc.returncode}.")

                aero_json = fan_export_dir / "aero_results.json"
                if not aero_json.exists():
                    raise RuntimeError(f"Missing solver output {aero_json} for {fan_name}.")

                metrics = json.loads(aero_json.read_text(encoding="utf-8"))
                metrics["rpm_magnitude"] = round(rpm_mag, 2)
                metrics["tip_speed_ms"] = round(tip_speed_ms, 3)

                # Collect exported PNG frames if generated
                png_files = sorted([p.name for p in fan_export_dir.glob("image-*.png")])

                fan_results[slot_key] = {
                    "slot_key": slot_key,
                    "slot": m["slot"],
                    "name": fan_name,
                    "normalization": norm_info,
                    "sdf_type": sdf_type,
                    "metrics": metrics,
                    "slice_available": (fan_export_dir / "slice_mid_y.json").exists(),
                    "png_frames": png_files,
                }

                update_aero_progress(run_id, "running", f"Completed {fan_name}", idx + 1, "\n".join(log_lines[-80:]))

            # Compute comparative rankings & insights
            ranking_data = compute_rankings_and_insights(
                fan_results,
                cfg.weights,
                cfg.comparison_mode,
                rpm_mag,
                tip_speed_ms,
            )

            full_results = {
                "run_id": run_id,
                "timestamp": datetime.now().isoformat(),
                "solver_version": "FluidX3D v3.9 (D3Q19 SRT FP16S + MOVING_BOUNDARIES + EQUILIBRIUM_BOUNDARIES + SUBGRID)",
                "comparison_mode": cfg.comparison_mode,
                "rpm_magnitude": round(rpm_mag, 2),
                "tip_speed_ms": round(tip_speed_ms, 3),
                "normalization_table": norm_table,
                "fans": fan_results,
                "ranking_and_insights": ranking_data,
            }

            # Save reproducible summary JSON
            (run_dir / "benchmark_summary.json").write_text(json.dumps(full_results, indent=2), encoding="utf-8")
            save_aero_results(run_id, "completed", full_results, "\n".join(log_lines[-100:]))
            runner.status = "completed"

        except Exception as e:
            err_msg = str(e)
            add_log(f"[ERROR] {err_msg}")
            save_aero_results(run_id, "failed", {}, "\n".join(log_lines[-100:]), error_message=err_msg)
            runner.status = "failed"
        finally:
            runner.current_exp_id = None
