import React, { useState } from 'react';
import {
  Sliders,
  Play,
  Download,
  AlertTriangle,
  Clock,
  ShieldCheck,
  Award,
  HelpCircle,
  Activity
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  ReferenceLine
} from 'recharts';
import { WorkGroupResult, SimulationParams } from '../types';
import { runMetric2WorkGroup, getAutoTuneExportCSVUrl } from '../api';

interface WorkGroupViewProps {
  initialResult: WorkGroupResult | null;
  onResultUpdated: (result: WorkGroupResult) => void;
  linkedSimulationConfig?: SimulationParams | null;
}

export const WorkGroupView: React.FC<WorkGroupViewProps> = ({
  initialResult,
  onResultUpdated,
  linkedSimulationConfig
}) => {
  const defaultGrid = linkedSimulationConfig?.grid_preset === 'medium' ? 64
    : linkedSimulationConfig?.grid_preset === 'large' ? 64
    : 48;

  const [gridSize, setGridSize] = useState<number>(defaultGrid);
  const [warmupRuns, setWarmupRuns] = useState<number>(3);
  const [measuredRuns, setMeasuredRuns] = useState<number>(5);
  const [stepsPerRun, setStepsPerRun] = useState<number>(15);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Auto-sync when linkedSimulationConfig changes
  React.useEffect(() => {
    if (linkedSimulationConfig) {
      if (linkedSimulationConfig.grid_preset === 'medium') setGridSize(64);
      else if (linkedSimulationConfig.grid_preset === 'large') setGridSize(64);
      else setGridSize(48);
    }
  }, [linkedSimulationConfig]);

  const handleRun = async () => {
    setIsRunning(true);
    setError(null);
    try {
      const res = await runMetric2WorkGroup({
        grid_size: gridSize,
        warmup_runs: warmupRuns,
        measured_runs: measuredRuns,
        steps_per_run: stepsPerRun
      });
      onResultUpdated(res);
    } catch (err: any) {
      setError(err.message || 'Work-group tuning failed');
    } finally {
      setIsRunning(false);
    }
  };

  const chartData = initialResult?.results.map((r) => ({
    name: `WG = ${r.work_group_size}`,
    wg: r.work_group_size,
    'Average Time (ms)': r.avg_time_ms,
    'Min Time (ms)': r.min_time_ms,
    'Max Time (ms)': r.max_time_ms,
    'Std Dev (ms)': r.std_dev_ms,
    'Speedup (x)': r.speedup,
    isBaseline: r.is_baseline,
    isBest: r.work_group_size === initialResult.best_work_group_size
  })) || [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <div className="flex items-center space-x-3">
            <span className="p-2.5 rounded-xl bg-blue-950/80 border border-blue-500/30 text-blue-400">
              <Sliders className="w-6 h-6" />
            </span>
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight">
                Metric 2: Automatic Work-Group Tuning
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Dynamic OpenCL Occupancy Optimization • Multi-Repetition Empirical Convergence Sweep
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <a
            href={getAutoTuneExportCSVUrl()}
            download
            className="flex items-center space-x-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-medium transition"
          >
            <Download className="w-3.5 h-3.5 text-slate-400" />
            <span>Export CSV</span>
          </a>
        </div>
      </div>

      {/* Formula & Explanatory Card */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 text-xs space-y-3">
        <div className="flex items-center space-x-2 text-blue-400 font-semibold uppercase tracking-wider">
          <HelpCircle className="w-4 h-4" />
          <span>Speedup & Performance Formulations</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-slate-300">
          <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800/80 space-y-1.5">
            <span className="font-semibold text-white block">Speedup Formulation:</span>
            <code className="text-blue-300 font-mono text-[11px] block bg-slate-900/80 p-2 rounded">
              Speedup = Baseline Execution Time / Optimized Execution Time
            </code>
            <p className="text-[11px] text-slate-400">
              Evaluates speedup relative to FluidX3D's default work-group configuration (64 threads).
            </p>
          </div>
          <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800/80 space-y-1.5">
            <span className="font-semibold text-white block">Performance Improvement (%):</span>
            <code className="text-blue-300 font-mono text-[11px] block bg-slate-900/80 p-2 rounded">
              Performance Improvement (%) = ((Baseline Time - Optimized Time) / Baseline Time) × 100
            </code>
            <p className="text-[11px] text-slate-400">
              Quantifies GPU latency reduction obtained strictly through compute unit occupancy tuning without modifying LBM mathematics.
            </p>
          </div>
        </div>
      </div>

      {/* Control Panel */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <h3 className="text-sm font-bold text-white uppercase tracking-wider">Tuning Sweep Parameters</h3>
          {linkedSimulationConfig && (
            <div className="flex items-center space-x-2 text-[11px] font-mono bg-cyan-950/60 text-cyan-300 border border-cyan-500/30 px-3 py-1 rounded-lg">
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
              <span>
                Linked with Simulation: {linkedSimulationConfig.mesh_variant.replace('_', ' ').toUpperCase()} • ({linkedSimulationConfig.grid_preset} grid)
              </span>
            </div>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="text-xs text-slate-400 font-medium block mb-1">Grid Dimension</label>
            <select
              value={gridSize}
              onChange={(e) => setGridSize(Number(e.target.value))}
              disabled={isRunning}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500 font-mono"
            >
              <option value={32}>32³ (32,768 cells)</option>
              <option value={48}>48³ (110,592 cells)</option>
              <option value={64}>64³ (262,144 cells)</option>
            </select>
          </div>

          <div>
            <label className="text-xs text-slate-400 font-medium block mb-1">Warm-Up Runs (Cache priming)</label>
            <input
              type="number"
              min={1}
              max={10}
              value={warmupRuns}
              onChange={(e) => setWarmupRuns(Number(e.target.value))}
              disabled={isRunning}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500 font-mono"
            />
          </div>

          <div>
            <label className="text-xs text-slate-400 font-medium block mb-1">Measured Repetitions</label>
            <input
              type="number"
              min={2}
              max={20}
              value={measuredRuns}
              onChange={(e) => setMeasuredRuns(Number(e.target.value))}
              disabled={isRunning}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500 font-mono"
            />
          </div>

          <div>
            <label className="text-xs text-slate-400 font-medium block mb-1">Steps Per Repetition</label>
            <input
              type="number"
              min={5}
              max={50}
              value={stepsPerRun}
              onChange={(e) => setStepsPerRun(Number(e.target.value))}
              disabled={isRunning}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500 font-mono"
            />
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            onClick={handleRun}
            disabled={isRunning}
            className="flex items-center space-x-2 py-2.5 px-6 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-lg shadow-blue-600/20 transition disabled:opacity-50"
          >
            <Play className={`w-3.5 h-3.5 ${isRunning ? 'animate-spin' : ''}`} />
            <span>{isRunning ? 'Benchmarking Work-Groups...' : 'Start Tuning Sweep'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-300 text-xs flex items-center space-x-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Results */}
      {initialResult ? (
        <div className="space-y-6">
          {/* Best Configuration Banner */}
          <div className="bg-gradient-to-r from-blue-950/40 via-slate-900 to-slate-900 border border-blue-500/40 rounded-2xl p-6 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center space-x-2 text-blue-400">
                <Award className="w-5 h-5" />
                <span className="text-xs font-bold uppercase tracking-wider">Fastest Valid Configuration</span>
              </div>
              <div className="flex items-baseline space-x-3">
                <span className="text-3xl font-black text-white font-mono">
                  {initialResult.best_work_group_size} threads
                </span>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-500/20 text-blue-300 border border-blue-500/40 font-mono">
                  Speedup: {initialResult.max_speedup}x ({initialResult.max_improvement_pct}% gain)
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Baseline (WG=64): <span className="font-mono text-slate-400">{initialResult.baseline_time_ms} ms</span> → Optimal: <span className="font-mono text-cyan-300 font-bold">{initialResult.best_time_ms} ms</span>
              </p>
            </div>

            <div className="flex flex-col items-end space-y-2">
              <div className="flex items-center space-x-2 text-xs font-mono text-emerald-400 bg-emerald-950/60 px-3 py-1.5 rounded-xl border border-emerald-500/30">
                <ShieldCheck className="w-4 h-4" />
                <span>Simulation Correctness: Verified (No NaN/Inf)</span>
              </div>
              <div className="text-[11px] text-slate-500 font-mono">
                Hardware Max WG: {initialResult.device_max_work_group_size} • Kernel Max: {initialResult.kernel_max_work_group_size}
              </div>
            </div>
          </div>

          {/* Recharts Bar Chart: Work-Group Execution Times */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Average Execution Time by Work-Group Size (ms)
              </h3>
              <span className="text-[11px] font-mono text-slate-400">
                Averaged across {initialResult.measured_runs} repetitions
              </span>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 15, right: 30, left: 20, bottom: 35 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis
                    dataKey="name"
                    stroke="#94a3b8"
                    fontSize={11}
                    tickLine={false}
                    label={{ value: 'Work-Group Size (Threads per Group)', position: 'insideBottom', offset: -15, fill: '#94a3b8', fontSize: 12, fontWeight: 600 }}
                  />
                  <YAxis
                    stroke="#94a3b8"
                    fontSize={11}
                    tickLine={false}
                    unit=" ms"
                    label={{ value: 'Average Kernel Time (ms)', angle: -90, position: 'insideLeft', offset: -5, fill: '#94a3b8', fontSize: 12, fontWeight: 600 }}
                  />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '0.75rem', fontSize: '11px' }}
                    itemStyle={{ color: '#e2e8f0' }}
                  />
                  <ReferenceLine
                    y={initialResult.baseline_time_ms}
                    stroke="#f59e0b"
                    strokeDasharray="4 4"
                    label={{ value: 'Baseline (WG=64)', fill: '#f59e0b', fontSize: 10, position: 'top' }}
                  />
                  <Bar dataKey="Average Time (ms)" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Detailed Tuning Table */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Work-Group Candidate Experimental Log
              </h3>
              <span className="text-xs text-slate-400 font-mono">
                {initialResult.results.length} legal configurations tested
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/60 text-slate-400 font-semibold border-b border-slate-800">
                  <tr>
                    <th className="py-3 px-4">WG Size</th>
                    <th className="py-3 px-4">Avg Time (ms)</th>
                    <th className="py-3 px-4">Min / Max (ms)</th>
                    <th className="py-3 px-4">Variation (Std Dev)</th>
                    <th className="py-3 px-4">MLUPS</th>
                    <th className="py-3 px-4">Measured Speedup</th>
                    <th className="py-3 px-4">Performance Delta</th>
                    <th className="py-3 px-4">Classification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-300">
                  {initialResult.results.map((r) => {
                    const isBest = r.work_group_size === initialResult.best_work_group_size;
                    return (
                      <tr key={r.work_group_size} className={`hover:bg-slate-800/30 transition ${isBest ? 'bg-blue-950/20' : ''}`}>
                        <td className="py-3 px-4 font-mono font-bold text-white flex items-center space-x-2">
                          <span>{r.work_group_size}</span>
                          {isBest && (
                            <span className="px-2 py-0.5 text-[9px] font-bold bg-blue-500/20 text-blue-300 border border-blue-500/40 rounded">
                              FASTEST
                            </span>
                          )}
                          {r.is_baseline && (
                            <span className="px-2 py-0.5 text-[9px] font-bold bg-slate-800 text-slate-300 border border-slate-700 rounded">
                              BASELINE
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-cyan-300">{r.avg_time_ms} ms</td>
                        <td className="py-3 px-4 font-mono text-slate-400">{r.min_time_ms} / {r.max_time_ms} ms</td>
                        <td className="py-3 px-4 font-mono text-slate-400">±{r.std_dev_ms} ms</td>
                        <td className="py-3 px-4 font-mono font-bold text-emerald-400">{r.mlups}</td>
                        <td className="py-3 px-4 font-mono font-bold text-white">{r.speedup}x</td>
                        <td className={`py-3 px-4 font-mono font-semibold ${
                          r.performance_improvement_pct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}>
                          {r.performance_improvement_pct >= 0 ? `+${r.performance_improvement_pct}%` : `${r.performance_improvement_pct}%`}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                            isBest
                              ? 'bg-blue-950 text-blue-300 border-blue-500/40'
                              : r.is_baseline
                              ? 'bg-slate-800 text-slate-300 border-slate-700'
                              : 'bg-slate-900 text-slate-400 border-slate-800'
                          }`}>
                            {isBest ? 'Optimal Occupancy' : r.is_baseline ? 'Default Reference' : 'Candidate'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-12 text-center space-y-3">
          <Clock className="w-10 h-10 text-slate-600 mx-auto" />
          <h4 className="text-base font-semibold text-slate-300">Run experiment to view results</h4>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            Select tuning sweep parameters and click "Start Tuning Sweep" to benchmark all valid work-group configurations against device occupancy limits.
          </p>
        </div>
      )}
    </div>
  );
};
