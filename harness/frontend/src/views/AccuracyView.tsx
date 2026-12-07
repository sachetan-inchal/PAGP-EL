import React, { useState } from 'react';
import {
  CheckCircle2,
  Play,
  Download,
  AlertTriangle,
  Clock,
  HelpCircle,
  TrendingUp,
  Percent,
  CheckCircle,
  XCircle,
  Award,
  Cpu,
  Layers,
  Zap
} from 'lucide-react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from 'recharts';
import { AccuracyResult, SimulationParams } from '../types';
import { runMetric4Accuracy, getAutoTuneExportCSVUrl } from '../api';

interface AccuracyViewProps {
  initialResult: AccuracyResult | null;
  onResultUpdated: (result: AccuracyResult) => void;
  linkedSimulationConfig?: SimulationParams | null;
}

export const AccuracyView: React.FC<AccuracyViewProps> = ({
  initialResult,
  onResultUpdated,
  linkedSimulationConfig
}) => {
  // Map simulation grid preset to grid size (small: 48, medium: 64, large: 96)
  const defaultGrid = linkedSimulationConfig?.grid_preset === 'medium' ? 64
    : linkedSimulationConfig?.grid_preset === 'large' ? 96
    : 48;

  const [gridSize, setGridSize] = useState<number>(defaultGrid);
  const [timesteps, setTimesteps] = useState<number>(linkedSimulationConfig?.timesteps ? Math.min(linkedSimulationConfig.timesteps, 500) : 30);
  const [tolerancePct, setTolerancePct] = useState<number>(0.50);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = React.useRef<number>(0);

  // Auto-sync when linkedSimulationConfig changes
  React.useEffect(() => {
    if (linkedSimulationConfig) {
      if (linkedSimulationConfig.grid_preset === 'medium') setGridSize(64);
      else if (linkedSimulationConfig.grid_preset === 'large') setGridSize(96);
      else setGridSize(48);

      if (linkedSimulationConfig.timesteps) {
        setTimesteps(linkedSimulationConfig.timesteps);
      }
    }
  }, [linkedSimulationConfig]);

  const handleRun = async () => {
    const currentReqId = ++requestIdRef.current;
    setIsRunning(true);
    setError(null);
    try {
      const res = await runMetric4Accuracy({
        grid_size: gridSize,
        timesteps,
        tolerance_pct: tolerancePct
      });
      if (currentReqId === requestIdRef.current) {
        onResultUpdated(res);
      }
    } catch (err: any) {
      if (currentReqId === requestIdRef.current) {
        setError(err.message || 'Accuracy test failed');
      }
    } finally {
      if (currentReqId === requestIdRef.current) {
        setIsRunning(false);
      }
    }
  };

  const chartData = initialResult ? [
    {
      name: 'FP32 Reference',
      'Throughput (MLUPS)': initialResult.reference.mlups,
      'Time (s)': initialResult.reference.execution_time_s
    },
    {
      name: initialResult.tested.precision.split(' ')[0],
      'Throughput (MLUPS)': initialResult.tested.mlups,
      'Time (s)': initialResult.tested.execution_time_s
    }
  ] : [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <div className="flex items-center space-x-3">
            <span className="p-2.5 rounded-xl bg-emerald-950/80 border border-emerald-500/30 text-emerald-400">
              <CheckCircle2 className="w-6 h-6" />
            </span>
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight">
                Metric 4: Numerical Accuracy and Performance
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Physical LBM Field Verification • MAE, Relative Error & MLUPS Throughput Comparison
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
        <div className="flex items-center space-x-2 text-emerald-400 font-semibold uppercase tracking-wider">
          <HelpCircle className="w-4 h-4" />
          <span>Numerical Error & Simulation Throughput Formulations</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-slate-300">
          <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800/80 space-y-1">
            <span className="font-semibold text-white block">Mean Absolute Error (MAE):</span>
            <code className="text-emerald-300 font-mono text-[11px] block bg-slate-900/80 p-2 rounded">
              MAE = (1/N) × Σ|u_ref - u_test|
            </code>
            <p className="text-[11px] text-slate-400">
              Absolute magnitude difference averaged over all 3D lattice spatial nodes.
            </p>
          </div>

          <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800/80 space-y-1">
            <span className="font-semibold text-white block">Relative Error (%):</span>
            <code className="text-emerald-300 font-mono text-[11px] block bg-slate-900/80 p-2 rounded">
              Rel Error % = (|u_ref - u_test| / (|u_ref| + ε)) × 100
            </code>
            <p className="text-[11px] text-slate-400">
              Normalized percentage deviation from ground-truth FP32 floating-point calculations.
            </p>
          </div>

          <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800/80 space-y-1">
            <span className="font-semibold text-white block">MLUPS Throughput:</span>
            <code className="text-emerald-300 font-mono text-[11px] block bg-slate-900/80 p-2 rounded">
              MLUPS = (Cells × Steps) / (Time_s × 1,000,000)
            </code>
            <p className="text-[11px] text-slate-400">
              Gold standard parallel CFD metric: Millions of Lattice Site Updates Per Second.
            </p>
          </div>
        </div>
      </div>

      {/* Control Panel */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <h3 className="text-sm font-bold text-white uppercase tracking-wider">Accuracy Verification Parameters</h3>
          {linkedSimulationConfig && (
            <div className="flex items-center space-x-2 text-[11px] font-mono bg-cyan-950/60 text-cyan-300 border border-cyan-500/30 px-3 py-1 rounded-lg">
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
              <span>
                Linked with Simulation: {linkedSimulationConfig.mesh_variant.replace('_', ' ').toUpperCase()} • {linkedSimulationConfig.timesteps} timesteps ({linkedSimulationConfig.grid_preset} grid)
              </span>
            </div>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <label className="text-xs text-slate-400 font-medium block mb-1">Grid Dimension</label>
            <select
              value={gridSize}
              onChange={(e) => setGridSize(Number(e.target.value))}
              disabled={isRunning}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500 font-mono"
            >
              <option value={32}>32³ (32,768 cells)</option>
              <option value={48}>48³ (110,592 cells)</option>
              <option value={64}>64³ (262,144 cells)</option>
            </select>
          </div>

          <div>
            <label className="text-xs text-slate-400 font-medium block mb-1">Iterations (Timesteps)</label>
            <input
              type="number"
              step="any"
              min={1}
              value={timesteps}
              onChange={(e) => {
                const val = Number(e.target.value);
                setTimesteps(isNaN(val) ? 25 : val);
              }}
              disabled={isRunning}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500 font-mono"
            />
            <span className="text-[10px] text-slate-500 mt-1 block">Uncapped (enter any step count)</span>
          </div>

          <div>
            <label className="text-xs text-slate-400 font-medium block mb-1">Accuracy Tolerance (%)</label>
            <input
              type="number"
              step="any"
              min={0.001}
              value={tolerancePct}
              onChange={(e) => {
                const val = Number(e.target.value);
                setTolerancePct(isNaN(val) ? 0.50 : val);
              }}
              disabled={isRunning}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500 font-mono"
            />
            <span className="text-[10px] text-slate-500 mt-1 block">Default 0.5% (any value accepted)</span>
          </div>

          <div className="flex items-end">
            <button
              onClick={handleRun}
              disabled={isRunning}
              className="w-full flex items-center justify-center space-x-2 py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg shadow-emerald-600/20 transition disabled:opacity-50"
            >
              <Play className={`w-3.5 h-3.5 ${isRunning ? 'animate-spin' : ''}`} />
              <span>{isRunning ? 'Simulating & Comparing...' : initialResult ? 'Re-run Accuracy Test' : 'Run Accuracy Test'}</span>
            </button>
          </div>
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
          {/* Tolerance Evaluation Card */}
          <div className={`rounded-2xl p-6 shadow-xl border flex flex-col md:flex-row items-start md:items-center justify-between gap-6 ${
            initialResult.passed_tolerance
              ? 'bg-gradient-to-r from-emerald-950/40 via-slate-900 to-slate-900 border-emerald-500/40'
              : 'bg-gradient-to-r from-rose-950/40 via-slate-900 to-slate-900 border-rose-500/40'
          }`}>
            <div className="space-y-2">
              <div className="flex items-center space-x-2">
                {initialResult.passed_tolerance ? (
                  <CheckCircle className="w-5 h-5 text-emerald-400" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-400" />
                )}
                <span className={`text-xs font-bold uppercase tracking-wider ${
                  initialResult.passed_tolerance ? 'text-emerald-400' : 'text-rose-400'
                }`}>
                  Tolerance Evaluation: {initialResult.passed_tolerance ? 'PASSED (Safe for Simulation)' : 'FAILED (Exceeds Error Limit)'}
                </span>
              </div>
              <div className="flex items-baseline space-x-3">
                <span className="text-3xl font-black text-white font-mono">
                  {initialResult.tested.relative_error_pct}%
                </span>
                <span className="text-xs text-slate-400">
                  mean relative error vs <span className="font-bold text-white font-mono">{initialResult.tolerance_pct}%</span> threshold
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Tested <span className="font-semibold text-white">{initialResult.tested.precision}</span> delivers <span className="font-bold text-emerald-300 font-mono">{initialResult.tested.speedup}x</span> speedup ({initialResult.tested.performance_improvement_pct}% execution time reduction).
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs font-mono">
              <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                <span className="text-slate-400 block text-[10px]">MAE (Mean Abs Error)</span>
                <span className="font-bold text-emerald-400 text-sm mt-0.5 block">{initialResult.tested.mae}</span>
              </div>
              <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                <span className="text-slate-400 block text-[10px]">Speedup Achieved</span>
                <span className="font-bold text-cyan-400 text-sm mt-0.5 block">{initialResult.tested.speedup}x</span>
              </div>
            </div>
          </div>

          {/* Side-by-Side Reference vs Tested Card */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Reference FP32 */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Reference Baseline</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                  Ground Truth
                </span>
              </div>
              <div className="text-lg font-extrabold text-white font-mono">
                {initialResult.reference.precision}
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                  <span className="text-slate-400 block text-[11px]">Execution Time</span>
                  <span className="text-base font-bold text-cyan-300 font-mono mt-0.5 block">
                    {initialResult.reference.execution_time_s} s
                  </span>
                </div>
                <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                  <span className="text-slate-400 block text-[11px]">Throughput</span>
                  <span className="text-base font-bold text-emerald-400 font-mono mt-0.5 block">
                    {initialResult.reference.mlups} MLUPS
                  </span>
                </div>
              </div>
            </div>

            {/* Tested Reduced Precision */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Optimized Candidate</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-950 text-blue-300 border border-blue-500/40">
                  {initialResult.tested.speedup}x Speedup
                </span>
              </div>
              <div className="text-lg font-extrabold text-white font-mono">
                {initialResult.tested.precision}
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                  <span className="text-slate-400 block text-[11px]">Execution Time</span>
                  <span className="text-base font-bold text-cyan-300 font-mono mt-0.5 block">
                    {initialResult.tested.execution_time_s} s
                  </span>
                </div>
                <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                  <span className="text-slate-400 block text-[11px]">Throughput</span>
                  <span className="text-base font-bold text-emerald-400 font-mono mt-0.5 block">
                    {initialResult.tested.mlups} MLUPS
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Recharts Bar Chart: MLUPS Comparison */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Simulation Throughput Comparison (MLUPS)
              </h3>
              <span className="text-[11px] font-mono text-slate-400">
                Higher is Better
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
                    label={{ value: 'Floating-Point Precision Mode', position: 'insideBottom', offset: -15, fill: '#94a3b8', fontSize: 12, fontWeight: 600 }}
                  />
                  <YAxis
                    stroke="#94a3b8"
                    fontSize={11}
                    tickLine={false}
                    unit=" MLUPS"
                    label={{ value: 'Throughput (Million Lattice Site Updates/s)', angle: -90, position: 'insideLeft', offset: -5, fill: '#94a3b8', fontSize: 12, fontWeight: 600 }}
                  />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '0.75rem', fontSize: '11px' }}
                    itemStyle={{ color: '#e2e8f0' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                  <Bar dataKey="Throughput (MLUPS)" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Detailed Accuracy & Performance Comparison Table */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Full Precision Comparison Table
              </h3>
              <span className="text-xs text-slate-400 font-mono">
                Physical LBM Field Evaluation
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/60 text-slate-400 font-semibold border-b border-slate-800">
                  <tr>
                    <th className="py-3 px-4">Precision Mode</th>
                    <th className="py-3 px-4">Execution Time (s)</th>
                    <th className="py-3 px-4">MLUPS</th>
                    <th className="py-3 px-4">Speedup</th>
                    <th className="py-3 px-4">MAE</th>
                    <th className="py-3 px-4">Relative Error (%)</th>
                    <th className="py-3 px-4">Configured Tolerance</th>
                    <th className="py-3 px-4">Verification Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-300">
                  <tr className="hover:bg-slate-800/30 transition">
                    <td className="py-3 px-4 font-mono font-bold text-white">FP32 (Reference)</td>
                    <td className="py-3 px-4 font-mono text-cyan-300">{initialResult.reference.execution_time_s} s</td>
                    <td className="py-3 px-4 font-mono text-emerald-400">{initialResult.reference.mlups}</td>
                    <td className="py-3 px-4 font-mono text-slate-400">1.000x</td>
                    <td className="py-3 px-4 font-mono text-slate-400">0.0 (Ref)</td>
                    <td className="py-3 px-4 font-mono text-slate-400">0.0% (Ref)</td>
                    <td className="py-3 px-4 font-mono text-slate-400">—</td>
                    <td className="py-3 px-4">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                        BASELINE
                      </span>
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-800/30 transition bg-emerald-950/10">
                    <td className="py-3 px-4 font-mono font-bold text-emerald-300">{initialResult.tested.precision}</td>
                    <td className="py-3 px-4 font-mono text-cyan-300">{initialResult.tested.execution_time_s} s</td>
                    <td className="py-3 px-4 font-mono font-bold text-emerald-400">{initialResult.tested.mlups}</td>
                    <td className="py-3 px-4 font-mono font-bold text-cyan-400">{initialResult.tested.speedup}x</td>
                    <td className="py-3 px-4 font-mono text-white">{initialResult.tested.mae}</td>
                    <td className="py-3 px-4 font-mono font-bold text-emerald-300">{initialResult.tested.relative_error_pct}%</td>
                    <td className="py-3 px-4 font-mono text-slate-400">{initialResult.tolerance_pct}%</td>
                    <td className="py-3 px-4">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                        initialResult.passed_tolerance
                          ? 'bg-emerald-950/80 text-emerald-400 border-emerald-500/40'
                          : 'bg-rose-950/80 text-rose-400 border-rose-500/40'
                      }`}>
                        {initialResult.passed_tolerance ? 'PASSED TOLERANCE' : 'FAILED TOLERANCE'}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Amdahl's Law & Sequential vs Parallel Analysis Card */}
          {initialResult.amdahls_law && (
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div className="flex items-center space-x-3">
                  <div className="p-2.5 rounded-xl bg-purple-950/80 border border-purple-500/30 text-purple-400">
                    <Zap className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                      Amdahl's Law: Sequential vs Parallel Usage Application
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      PAGB Evaluation: Theoretical vs Measured Speedup on {initialResult.amdahls_law.compute_units} GPU Compute Units
                    </p>
                  </div>
                </div>
                <div className="flex items-center space-x-2 font-mono text-xs">
                  <span className="px-2.5 py-1 rounded bg-purple-950 text-purple-300 border border-purple-500/30">
                    Parallel Fraction (p): {initialResult.amdahls_law.parallel_fraction_pct}%
                  </span>
                  <span className="px-2.5 py-1 rounded bg-slate-800 text-slate-300 border border-slate-700">
                    Sequential (s): {initialResult.amdahls_law.sequential_fraction_pct}%
                  </span>
                </div>
              </div>

              {/* 4 Stat Badges */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs font-mono">
                <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-1">
                  <span className="text-slate-400 block text-[11px] font-sans">Single-Core Sequential CPU Time</span>
                  <span className="text-xl font-bold text-amber-400 block">
                    {initialResult.amdahls_law.sequential_cpu_estimated_time_s} s
                  </span>
                  <p className="text-[10px] text-slate-500 font-sans">
                    Unparallelized serial execution baseline
                  </p>
                </div>

                <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-1">
                  <span className="text-slate-400 block text-[11px] font-sans">Parallel GPU Execution Time</span>
                  <span className="text-xl font-bold text-cyan-400 block">
                    {initialResult.amdahls_law.parallel_gpu_measured_time_s} s
                  </span>
                  <p className="text-[10px] text-slate-500 font-sans">
                    Measured OpenCL parallel runtime
                  </p>
                </div>

                <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-1">
                  <span className="text-slate-400 block text-[11px] font-sans">Amdahl's Predicted Speedup S(N)</span>
                  <span className="text-xl font-bold text-purple-400 block">
                    {initialResult.amdahls_law.predicted_amdahl_speedup}x
                  </span>
                  <p className="text-[10px] text-slate-500 font-sans">
                    S(N) = 1 / ((1 - p) + p / N)
                  </p>
                </div>

                <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-1">
                  <span className="text-slate-400 block text-[11px] font-sans">Theoretical Max Speedup Limit</span>
                  <span className="text-xl font-bold text-emerald-400 block">
                    {initialResult.amdahls_law.theoretical_max_speedup}x
                  </span>
                  <p className="text-[10px] text-slate-500 font-sans">
                    As N → ∞: 1 / (1 - p)
                  </p>
                </div>
              </div>

              {/* Formula & Explanation Callout */}
              <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-4 text-xs space-y-2">
                <div className="text-slate-300 font-medium">
                  <span className="font-bold text-purple-400">Amdahl's Law Formula & Application to LBM CFD:</span>
                </div>
                <div className="bg-slate-900/90 p-3 rounded-lg border border-slate-800 font-mono text-[11px] text-purple-200">
                  Speedup = 1 / [ (1 - p) + (p / N) ]
                </div>
                <p className="text-slate-400 text-[11px] leading-relaxed">
                  In our 3D FluidX3D LBM simulation, the <strong className="text-slate-200">parallel fraction ({initialResult.amdahls_law.parallel_fraction_pct}%)</strong> corresponds to the independent stream-and-collide operations across lattice sites. The remaining <strong className="text-slate-200">sequential fraction ({initialResult.amdahls_law.sequential_fraction_pct}%)</strong> comprises host memory allocation, OpenCL command queue synchronization barriers, and host-device PCI data transfers. This strictly bounds maximum asymptotic speedup to <strong className="text-emerald-400">{initialResult.amdahls_law.theoretical_max_speedup}x</strong>, in strict agreement with Amdahl's Law.
                </p>
              </div>

              {/* Scaling Curve Chart */}
              {initialResult.amdahls_law.scaling_curve && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                      Amdahl's Law Scaling Curve (Predicted vs Linear Ideal)
                    </h4>
                    <span className="text-[10px] font-mono text-slate-500">
                      Calculated across 1 to 128 Parallel Units
                    </span>
                  </div>

                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={initialResult.amdahls_law.scaling_curve}
                        margin={{ top: 15, right: 30, left: 20, bottom: 35 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis
                          dataKey="units"
                          stroke="#94a3b8"
                          fontSize={11}
                          unit=" units"
                          label={{ value: 'Number of Parallel Execution Units (N Compute Units / Cores)', position: 'insideBottom', offset: -15, fill: '#94a3b8', fontSize: 12, fontWeight: 600 }}
                        />
                        <YAxis
                          stroke="#94a3b8"
                          fontSize={11}
                          unit="x"
                          label={{ value: 'Speedup Factor S(N)', angle: -90, position: 'insideLeft', offset: -5, fill: '#94a3b8', fontSize: 12, fontWeight: 600 }}
                        />
                        <Tooltip
                          contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '0.75rem', fontSize: '11px' }}
                          itemStyle={{ color: '#e2e8f0' }}
                        />
                        <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                        <Line
                          type="monotone"
                          dataKey="speedup"
                          name="Amdahl's Law S(N)"
                          stroke="#a855f7"
                          strokeWidth={2.5}
                          dot={{ r: 3, fill: '#a855f7' }}
                        />
                        <Line
                          type="monotone"
                          dataKey="ideal_speedup"
                          name="Ideal Linear Speedup"
                          stroke="#64748b"
                          strokeWidth={1.5}
                          strokeDasharray="4 4"
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-12 text-center space-y-3">
          <Clock className="w-10 h-10 text-slate-600 mx-auto" />
          <h4 className="text-base font-semibold text-slate-300">Run experiment to view results</h4>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            Configure grid resolution and accuracy tolerance above, then click "Run Accuracy Test" to execute physical LBM simulations across FP32 and reduced precision modes.
          </p>
        </div>
      )}
    </div>
  );
};
