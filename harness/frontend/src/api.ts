import {
  SystemInfo,
  SimulationParams,
  Experiment,
  BenchmarkBatch,
  BenchmarkRequest,
  AutoTuneOverview,
  BottleneckResult,
  WorkGroupResult,
  MemoryAdvisorResult,
  AccuracyResult
} from './types';

const API_BASE = '/api';

export async function fetchSystemInfo(): Promise<SystemInfo> {
  const res = await fetch(`${API_BASE}/system-info`);
  if (!res.ok) throw new Error(`Failed to fetch system info: ${res.statusText}`);
  return res.json();
}

export async function runExperiment(params: SimulationParams): Promise<{ experiment_id: string; name: string; status: string; message: string }> {
  const res = await fetch(`${API_BASE}/experiments/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.detail || `Simulation launch failed (${res.status})`);
  }
  return res.json();
}

export async function fetchExperimentStatus(expId: string): Promise<{
  experiment_id: string;
  status: string;
  error_message: string | null;
  logs: string[];
  is_active: boolean;
}> {
  const res = await fetch(`${API_BASE}/experiments/${expId}/status`);
  if (!res.ok) throw new Error(`Failed to fetch status: ${res.statusText}`);
  return res.json();
}

export async function fetchExperiment(expId: string): Promise<Experiment> {
  const res = await fetch(`${API_BASE}/experiments/${expId}`);
  if (!res.ok) throw new Error(`Failed to fetch experiment ${expId}`);
  return res.json();
}

export async function fetchExperiments(): Promise<Experiment[]> {
  const res = await fetch(`${API_BASE}/experiments`);
  if (!res.ok) throw new Error(`Failed to fetch experiments list`);
  return res.json();
}

export async function deleteExperiment(expId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/experiments/${expId}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`Failed to delete experiment`);
}

export async function runBenchmark(req: BenchmarkRequest): Promise<{ batch_id: string; status: string }> {
  const res = await fetch(`${API_BASE}/benchmarks/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req)
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.detail || `Benchmark launch failed (${res.status})`);
  }
  return res.json();
}

export async function fetchBenchmark(batchId: string): Promise<BenchmarkBatch> {
  const res = await fetch(`${API_BASE}/benchmarks/${batchId}`);
  if (!res.ok) throw new Error(`Failed to fetch benchmark ${batchId}`);
  return res.json();
}

export async function fetchBenchmarks(): Promise<BenchmarkBatch[]> {
  const res = await fetch(`${API_BASE}/benchmarks`);
  if (!res.ok) throw new Error(`Failed to fetch benchmarks`);
  return res.json();
}

// ============================================================================
// AutoTune-FX Dedicated API Functions
// ============================================================================

export async function fetchAutoTuneOverview(): Promise<AutoTuneOverview> {
  const res = await fetch(`${API_BASE}/autotune/overview`);
  if (!res.ok) throw new Error(`Failed to fetch AutoTune overview: ${res.statusText}`);
  return res.json();
}

export async function runMetric1Bottleneck(params: { grid_size: number; timesteps: number }): Promise<BottleneckResult> {
  const res = await fetch(`${API_BASE}/autotune/metric1/bottleneck`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Bottleneck profiling failed');
  }
  return res.json();
}

export async function runMetric2WorkGroup(params: {
  grid_size: number;
  warmup_runs: number;
  measured_runs: number;
  steps_per_run: number;
}): Promise<WorkGroupResult> {
  const res = await fetch(`${API_BASE}/autotune/metric2/workgroup-tuning`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Work-group tuning failed');
  }
  return res.json();
}

export async function runMetric3MemoryAdvisor(params: {
  nx: number;
  ny: number;
  nz: number;
}): Promise<MemoryAdvisorResult> {
  const res = await fetch(`${API_BASE}/autotune/metric3/memory-advisor`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Memory advisor estimation failed');
  }
  return res.json();
}

export async function runMetric4Accuracy(params: {
  grid_size: number;
  timesteps: number;
  tolerance_pct: number;
}): Promise<AccuracyResult> {
  const res = await fetch(`${API_BASE}/autotune/metric4/accuracy`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Accuracy comparison failed');
  }
  return res.json();
}

export async function runAutoTuneBaseline(): Promise<any> {
  const res = await fetch(`${API_BASE}/autotune/baseline`, { method: 'POST' });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Baseline simulation failed');
  }
  return res.json();
}

export async function runCompleteAutoTuneExperiment(): Promise<AutoTuneOverview> {
  const res = await fetch(`${API_BASE}/autotune/complete-experiment`, { method: 'POST' });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Complete experiment execution failed');
  }
  return res.json();
}

export async function clearAutoTuneResults(): Promise<{ message: string }> {
  const res = await fetch(`${API_BASE}/autotune/clear`, { method: 'POST' });
  if (!res.ok) throw new Error('Failed to clear experiment results');
  return res.json();
}

export function getAutoTuneExportCSVUrl(): string {
  return `${API_BASE}/autotune/export/csv`;
}

export function getAutoTuneExportJSONUrl(): string {
  return `${API_BASE}/autotune/export/json`;
}
