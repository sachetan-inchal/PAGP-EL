import {
  SystemInfo,
  SimulationParams,
  Experiment,
  BenchmarkBatch,
  BenchmarkRequest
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
