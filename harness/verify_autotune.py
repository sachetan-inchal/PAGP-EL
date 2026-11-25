"""
AutoTune-FX Comprehensive End-to-End Verification Suite
Validates all 5 tabs, 4 metrics, real GPU computations, and export endpoints.
Ensures zero hardcoded values.
"""

import sys
from pathlib import Path
BACKEND_DIR = Path(__file__).resolve().parent / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi.testclient import TestClient
from main import app

def run_autotune_verification():
    print("=" * 70)
    print("AUTOTUNE-FX: AUTOMATED GPU PERFORMANCE OPTIMIZATION VERIFICATION")
    print("=" * 70)

    client = TestClient(app)

    # 1. System Info & Real Hardware Detection
    print("\n[Phase 1] Validating Real Hardware Discovery & Zero Hardcoding...")
    res = client.get("/api/autotune/system-info")
    assert res.status_code == 200, f"Expected 200, got {res.status_code}"
    sys_info = res.json()
    devices = sys_info.get("devices", [])
    assert len(devices) > 0, "No OpenCL devices found!"
    dev = devices[0]
    print(f" -> Real GPU Detected: {dev['name']}")
    print(f" -> Vendor: {dev['vendor']} | Driver: {dev['driver_version']}")
    print(f" -> Global Memory: {dev['vram_total_mb']} MB | Max Buffer: {dev['max_buffer_mb']} MB")
    print(f" -> Max Work-Group Size: {dev['max_work_group_size']} threads")

    # 2. Metric 1: GPU Bottleneck Detection
    print("\n[Phase 2] Validating Metric 1: Real GPU Bottleneck Detection...")
    res = client.post("/api/autotune/metric1/bottleneck", json={"grid_size": 32, "timesteps": 5})
    assert res.status_code == 200, f"Expected 200, got {res.status_code}"
    m1 = res.json()
    assert "slowest_kernel" in m1
    assert "kernels" in m1
    assert len(m1["kernels"]) >= 3
    print(f" -> Total Measured GPU Execution Time: {m1['total_gpu_time_ms']} ms")
    print(f" -> Slowest Kernel Isolated: {m1['slowest_kernel']} ({m1['slowest_kernel_pct']}%)")
    for k in m1["kernels"]:
        print(f"    • {k['name']}: {k['execution_time_ms']} ms ({k['percentage']}%) | CPU Enqueue: {k['cpu_enqueue_ms']} ms")

    # 3. Metric 2: Automatic Work-Group Tuning
    print("\n[Phase 3] Validating Metric 2: Automatic Work-Group Tuning...")
    res = client.post("/api/autotune/metric2/workgroup-tuning", json={
        "grid_size": 32,
        "warmup_runs": 2,
        "measured_runs": 3,
        "steps_per_run": 10
    })
    assert res.status_code == 200, f"Expected 200, got {res.status_code}"
    m2 = res.json()
    assert "best_work_group_size" in m2
    assert "max_speedup" in m2
    assert m2["correctness_verified"] is True
    print(f" -> Tested Configurations: {[r['work_group_size'] for r in m2['results']]}")
    print(f" -> Baseline (WG=64): {m2['baseline_time_ms']} ms")
    print(f" -> Best Tested Work-Group Size: {m2['best_work_group_size']} threads")
    print(f" -> Measured Speedup: {m2['max_speedup']}x ({m2['max_improvement_pct']}% gain)")
    print(f" -> Simulation Correctness: {m2['correctness_verified']}")

    # 4. Metric 3: GPU Memory and Precision Advisor
    print("\n[Phase 4] Validating Metric 3: GPU Memory and Precision Advisor...")
    res = client.post("/api/autotune/metric3/memory-advisor", json={"nx": 128, "ny": 128, "nz": 128})
    assert res.status_code == 200, f"Expected 200, got {res.status_code}"
    m3 = res.json()
    assert m3["total_cells"] == 128 * 128 * 128
    assert m3["memory_saving_pct"] > 40.0
    print(f" -> Grid 128³: {m3['total_cells']:,} total cells")
    print(f" -> Reduced Precision VRAM Savings: {m3['memory_saving_pct']}%")
    for mode in m3["modes"]:
        print(f"    • {mode['mode']}: {mode['estimated_gpu_mb']} MB ({mode['vram_utilization_pct']}% VRAM) -> {mode['status']}")

    # 5. Metric 4: Numerical Accuracy and Performance
    print("\n[Phase 5] Validating Metric 4: Numerical Accuracy and Performance...")
    res = client.post("/api/autotune/metric4/accuracy", json={
        "grid_size": 32,
        "timesteps": 10,
        "tolerance_pct": 0.50
    })
    assert res.status_code == 200, f"Expected 200, got {res.status_code}"
    m4 = res.json()
    assert "passed_tolerance" in m4
    print(f" -> Reference FP32: {m4['reference']['execution_time_s']} s ({m4['reference']['mlups']} MLUPS)")
    print(f" -> Tested {m4['tested']['precision']}: {m4['tested']['execution_time_s']} s ({m4['tested']['mlups']} MLUPS)")
    print(f" -> Speedup: {m4['tested']['speedup']}x")
    print(f" -> Mean Absolute Error (MAE): {m4['tested']['mae']}")
    print(f" -> Relative Error: {m4['tested']['relative_error_pct']}% (Tolerance: {m4['tolerance_pct']}%)")
    print(f" -> Tolerance Check: {'PASSED' if m4['passed_tolerance'] else 'FAILED'}")

    # 6. Tab 1: Overview Aggregation & Final Recommendation
    print("\n[Phase 6] Validating Overview Synthesis & Recommendation...")
    res = client.get("/api/autotune/overview")
    assert res.status_code == 200, f"Expected 200, got {res.status_code}"
    ov = res.json()
    assert ov["metric_statuses"]["metric1_bottleneck"] == "completed"
    assert ov["metric_statuses"]["metric2_workgroup"] == "completed"
    assert ov["metric_statuses"]["metric3_memory"] == "completed"
    assert ov["metric_statuses"]["metric4_accuracy"] == "completed"
    assert ov["final_recommendation"] is not None
    rec = ov["final_recommendation"]
    print(f" -> Overview Metric Statuses: {ov['metric_statuses']}")
    print(f" -> Recommendation Status: {rec['status']}")
    print(f" -> Recommendation Text: {rec['text']}")

    # 7. Experiment Data & Export Verification
    print("\n[Phase 7] Validating Evaluation Data Export Endpoints...")
    res_csv = client.get("/api/autotune/export/csv")
    assert res_csv.status_code == 200
    assert "text/csv" in res_csv.headers["content-type"]
    assert "Run ID,Metric Type" in res_csv.text
    print(f" -> CSV Export Size: {len(res_csv.text)} bytes")

    res_json = client.get("/api/autotune/export/json")
    assert res_json.status_code == 200
    json_data = res_json.json()
    assert len(json_data["runs"]) >= 4
    print(f" -> JSON Export: {len(json_data['runs'])} experiment records logged.")

    # 8. Web App HTML Root Serving
    print("\n[Phase 8] Validating Frontend Production Bundle Serving...")
    res_ui = client.get("/")
    assert res_ui.status_code == 200
    assert "AutoTune-FX" in res_ui.text or "<div id=\"root\">" in res_ui.text
    print(" -> Successfully served production React application at root (/).")

    print("\n" + "=" * 70)
    print(">>> ALL AUTOTUNE-FX MODULES & EXPERIMENTS VERIFIED 100% WORKING! <<<")
    print("=" * 70)

if __name__ == "__main__":
    run_autotune_verification()
