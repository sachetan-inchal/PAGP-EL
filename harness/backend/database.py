import sqlite3
import json
from pathlib import Path
from typing import Optional, Dict, Any, List
from datetime import datetime

DB_PATH = Path(__file__).resolve().parent / "experiments.db"

def get_connection():
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS experiments (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        created_at TEXT NOT NULL,
        status TEXT NOT NULL,
        error_message TEXT,
        parameters TEXT NOT NULL,
        metrics TEXT,
        timings TEXT,
        output_files TEXT,
        log_tail TEXT
    )
    """)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS benchmark_batches (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        benchmark_type TEXT NOT NULL,
        created_at TEXT NOT NULL,
        status TEXT NOT NULL,
        total_runs INTEGER NOT NULL,
        completed_runs INTEGER NOT NULL DEFAULT 0,
        experiment_ids TEXT NOT NULL,
        summary_metrics TEXT
    )
    """)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS autotune_runs (
        id TEXT PRIMARY KEY,
        metric_type TEXT NOT NULL,
        created_at TEXT NOT NULL,
        device_name TEXT NOT NULL,
        parameters TEXT NOT NULL,
        results TEXT NOT NULL
    )
    """)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS aero_benchmarks (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        created_at TEXT NOT NULL,
        status TEXT NOT NULL,
        current_stage TEXT,
        completed_fans INTEGER NOT NULL DEFAULT 0,
        error_message TEXT,
        config TEXT NOT NULL,
        models TEXT NOT NULL,
        results TEXT,
        log_tail TEXT
    )
    """)
    conn.commit()
    conn.close()

# Ensure table exists on import
init_db()

def create_experiment(exp_id: str, name: str, params: Dict[str, Any]):
    conn = get_connection()
    cursor = conn.cursor()
    now = datetime.now().isoformat()
    cursor.execute("""
        INSERT INTO experiments (id, name, created_at, status, parameters)
        VALUES (?, ?, ?, 'pending', ?)
    """, (exp_id, name, now, json.dumps(params)))
    conn.commit()
    conn.close()

def update_status(exp_id: str, status: str, error_message: Optional[str] = None):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        UPDATE experiments
        SET status = ?, error_message = ?
        WHERE id = ?
    """, (status, error_message, exp_id))
    conn.commit()
    conn.close()

def update_results(exp_id: str, status: str, metrics: Dict[str, Any], timings: Dict[str, Any], output_files: List[str], log_tail: str, error_message: Optional[str] = None):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        UPDATE experiments
        SET status = ?,
            metrics = ?,
            timings = ?,
            output_files = ?,
            log_tail = ?,
            error_message = ?
        WHERE id = ?
    """, (status, json.dumps(metrics), json.dumps(timings), json.dumps(output_files), log_tail, error_message, exp_id))
    conn.commit()
    conn.close()

def get_experiment(exp_id: str) -> Optional[Dict[str, Any]]:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM experiments WHERE id = ?", (exp_id,))
    row = cursor.fetchone()
    conn.close()
    if not row:
        return None
    return {
        "id": row["id"],
        "name": row["name"],
        "created_at": row["created_at"],
        "status": row["status"],
        "error_message": row["error_message"],
        "parameters": json.loads(row["parameters"]) if row["parameters"] else {},
        "metrics": json.loads(row["metrics"]) if row["metrics"] else {},
        "timings": json.loads(row["timings"]) if row["timings"] else {},
        "output_files": json.loads(row["output_files"]) if row["output_files"] else [],
        "log_tail": row["log_tail"] or ""
    }

def list_experiments() -> List[Dict[str, Any]]:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, name, created_at, status, parameters, metrics, timings, output_files FROM experiments ORDER BY created_at DESC")
    rows = cursor.fetchall()
    conn.close()
    results = []
    for r in rows:
        results.append({
            "id": r["id"],
            "name": r["name"],
            "created_at": r["created_at"],
            "status": r["status"],
            "parameters": json.loads(r["parameters"]) if r["parameters"] else {},
            "metrics": json.loads(r["metrics"]) if r["metrics"] else {},
            "timings": json.loads(r["timings"]) if r["timings"] else {},
            "output_files": json.loads(r["output_files"]) if r["output_files"] else []
        })
    return results

def delete_experiment(exp_id: str) -> bool:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM experiments WHERE id = ?", (exp_id,))
    deleted = cursor.rowcount > 0
    conn.commit()
    conn.close()
    return deleted

def create_batch(batch_id: str, name: str, benchmark_type: str, total_runs: int, exp_ids: List[str]):
    conn = get_connection()
    cursor = conn.cursor()
    now = datetime.now().isoformat()
    cursor.execute("""
        INSERT INTO benchmark_batches (id, name, benchmark_type, created_at, status, total_runs, completed_runs, experiment_ids)
        VALUES (?, ?, ?, ?, 'pending', ?, 0, ?)
    """, (batch_id, name, benchmark_type, now, total_runs, json.dumps(exp_ids)))
    conn.commit()
    conn.close()

def update_batch_progress(batch_id: str, completed_runs: int, status: str = "running"):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        UPDATE benchmark_batches
        SET completed_runs = ?, status = ?
        WHERE id = ?
    """, (completed_runs, status, batch_id))
    conn.commit()
    conn.close()

def update_batch_results(batch_id: str, status: str, summary_metrics: Dict[str, Any], exp_ids: List[str]):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        UPDATE benchmark_batches
        SET status = ?, summary_metrics = ?, experiment_ids = ?
        WHERE id = ?
    """, (status, json.dumps(summary_metrics), json.dumps(exp_ids), batch_id))
    conn.commit()
    conn.close()

def get_batch(batch_id: str) -> Optional[Dict[str, Any]]:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM benchmark_batches WHERE id = ?", (batch_id,))
    row = cursor.fetchone()
    conn.close()
    if not row:
        return None
    return {
        "id": row["id"],
        "name": row["name"],
        "benchmark_type": row["benchmark_type"],
        "created_at": row["created_at"],
        "status": row["status"],
        "total_runs": row["total_runs"],
        "completed_runs": row["completed_runs"],
        "experiment_ids": json.loads(row["experiment_ids"]) if row["experiment_ids"] else [],
        "summary_metrics": json.loads(row["summary_metrics"]) if row["summary_metrics"] else {}
    }

def list_batches() -> List[Dict[str, Any]]:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM benchmark_batches ORDER BY created_at DESC")
    rows = cursor.fetchall()
    conn.close()
    return [
        {
            "id": r["id"],
            "name": r["name"],
            "benchmark_type": r["benchmark_type"],
            "created_at": r["created_at"],
            "status": r["status"],
            "total_runs": r["total_runs"],
            "completed_runs": r["completed_runs"],
            "experiment_ids": json.loads(r["experiment_ids"]) if r["experiment_ids"] else [],
            "summary_metrics": json.loads(r["summary_metrics"]) if r["summary_metrics"] else {}
        }
        for r in rows
    ]

# --- AutoTune-FX Database Helpers ---

def save_autotune_run(metric_type: str, device_name: str, parameters: Dict[str, Any], results: Dict[str, Any]) -> str:
    import uuid
    run_id = f"at_{metric_type}_{datetime.now().strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:4]}"
    conn = get_connection()
    cursor = conn.cursor()
    now = datetime.now().isoformat()
    cursor.execute("""
        INSERT INTO autotune_runs (id, metric_type, created_at, device_name, parameters, results)
        VALUES (?, ?, ?, ?, ?, ?)
    """, (run_id, metric_type, now, device_name, json.dumps(parameters), json.dumps(results)))
    conn.commit()
    conn.close()
    return run_id

def get_latest_autotune_run(metric_type: str) -> Optional[Dict[str, Any]]:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT * FROM autotune_runs WHERE metric_type = ? ORDER BY created_at DESC LIMIT 1
    """, (metric_type,))
    row = cursor.fetchone()
    conn.close()
    if not row:
        return None
    return {
        "id": row["id"],
        "metric_type": row["metric_type"],
        "created_at": row["created_at"],
        "device_name": row["device_name"],
        "parameters": json.loads(row["parameters"]) if row["parameters"] else {},
        "results": json.loads(row["results"]) if row["results"] else {}
    }

def get_all_autotune_runs() -> List[Dict[str, Any]]:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM autotune_runs ORDER BY created_at DESC")
    rows = cursor.fetchall()
    conn.close()
    return [
        {
            "id": r["id"],
            "metric_type": r["metric_type"],
            "created_at": r["created_at"],
            "device_name": r["device_name"],
            "parameters": json.loads(r["parameters"]) if r["parameters"] else {},
            "results": json.loads(r["results"]) if r["results"] else {}
        }
        for r in rows
    ]

def clear_all_autotune_runs():
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM autotune_runs")
    conn.commit()
    conn.close()


# --- Aerodynamic Fan Benchmarking Lab Database Helpers ---

def create_aero_benchmark(run_id: str, name: str, config: Dict[str, Any], models: Dict[str, Any]):
    conn = get_connection()
    cursor = conn.cursor()
    now = datetime.now().isoformat()
    cursor.execute("""
        INSERT INTO aero_benchmarks (id, name, created_at, status, current_stage, completed_fans, config, models)
        VALUES (?, ?, ?, 'pending', 'Queued', 0, ?, ?)
    """, (run_id, name, now, json.dumps(config), json.dumps(models)))
    conn.commit()
    conn.close()


def update_aero_progress(run_id: str, status: str, stage: str, completed_fans: int, log_tail: str = "", error_message: Optional[str] = None):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        UPDATE aero_benchmarks
        SET status = ?, current_stage = ?, completed_fans = ?, log_tail = ?, error_message = ?
        WHERE id = ?
    """, (status, stage, completed_fans, log_tail, error_message, run_id))
    conn.commit()
    conn.close()


def save_aero_results(run_id: str, status: str, results: Dict[str, Any], log_tail: str = "", error_message: Optional[str] = None):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        UPDATE aero_benchmarks
        SET status = ?, current_stage = ?, completed_fans = ?, results = ?, log_tail = ?, error_message = ?
        WHERE id = ?
    """, (
        status,
        "Completed" if status == "completed" else "Failed",
        3 if status == "completed" else 0,
        json.dumps(results),
        log_tail,
        error_message,
        run_id
    ))
    conn.commit()
    conn.close()


def get_aero_benchmark(run_id: str) -> Optional[Dict[str, Any]]:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM aero_benchmarks WHERE id = ?", (run_id,))
    row = cursor.fetchone()
    conn.close()
    if not row:
        return None
    return {
        "id": row["id"],
        "name": row["name"],
        "created_at": row["created_at"],
        "status": row["status"],
        "current_stage": row["current_stage"],
        "completed_fans": row["completed_fans"],
        "error_message": row["error_message"],
        "config": json.loads(row["config"]) if row["config"] else {},
        "models": json.loads(row["models"]) if row["models"] else {},
        "results": json.loads(row["results"]) if row["results"] else {},
        "log_tail": row["log_tail"] or ""
    }


def list_aero_benchmarks() -> List[Dict[str, Any]]:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, name, created_at, status, current_stage, completed_fans, config, models, results FROM aero_benchmarks ORDER BY created_at DESC")
    rows = cursor.fetchall()
    conn.close()
    return [
        {
            "id": r["id"],
            "name": r["name"],
            "created_at": r["created_at"],
            "status": r["status"],
            "current_stage": r["current_stage"],
            "completed_fans": r["completed_fans"],
            "config": json.loads(r["config"]) if r["config"] else {},
            "models": json.loads(r["models"]) if r["models"] else {},
            "results": json.loads(r["results"]) if r["results"] else {},
        }
        for r in rows
    ]


