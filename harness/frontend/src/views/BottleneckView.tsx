import React, { useState } from 'react';
import {
  Zap,
  Play,
  RotateCcw,
  Download,
  AlertTriangle,
  Clock,
  Layers,
  ArrowDownCircle,
  HelpCircle
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from 'recharts';
import { BottleneckResult, SimulationParams } from '../types';
import { runMetric1Bottleneck, getAutoTuneExportCSVUrl } from '../api';

interface BottleneckViewProps {
  initialResult: BottleneckResult | null;
  onResultUpdated: (result: BottleneckResult) => void;
  linkedSimulationConfig?: SimulationParams | null;
}

export const BottleneckView: React.FC<BottleneckViewProps> = ({
  initialResult,
  onResultUpdated,
  linkedSimulationConfig
}) => {
  const defaultGrid = linkedSimulationConfig?.grid_preset === 'medium' ? 64
    : linkedSimulationConfig?.grid_preset === 'large' ? 64
    : 48;

  const [gridSize, setGridSize] = useState<number>(defaultGrid);
  const [timesteps, setTimesteps] = useState<number>(linkedSimulationConfig?.timesteps ? Math.min(linkedSimulationConfig.timesteps, 50) : 10);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Auto-sync when linkedSimulationConfig changes
  React.useEffect(() => {
    if (linkedSimulationConfig) {
      if (linkedSimulationConfig.grid_preset === 'medium') setGridSize(64);
      else if (linkedSimulationConfig.grid_preset === 'large') setGridSize(64);
      else setGridSize(48);

      if (linkedSimulationConfig.timesteps) {
        setTimesteps(Math.min(linkedSimulationConfig.timesteps, 50));
      }
    }
  }, [linkedSimulationConfig]);

  const handleRun = async () => {
    setIsRunning(true);
    setError(null);
    try {
      const res = await runMetric1Bottleneck({ grid_size: gridSize, timesteps });
      onResultUpdated(res);
    } catch (err: any) {
      setError(err.message || 'Profiling failed');
    } finally {
      setIsRunning(false);
    }
  };

  const chartData = initialResult?.kernels.map((k) => ({
    name: k.name.replace('kernel_', '').replace('clEnqueue', ''),
    fullName: k.name,
    'GPU Execution Time (ms)': k.execution_time_ms,
    'CPU Enqueue Time (ms)': k.cpu_enqueue_ms,
    percentage: k.percentage
  })) || [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Title & Introduction */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <div className="flex items-center space-x-3">
            <span className="p-2.5 rounded-xl bg-cyan-950/80 border border-cyan-500/30 text-cyan-400">
              <Zap className="w-6 h-6" />
            </span>
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight">
                Metric 1: GPU Bottleneck Detection
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Hardware-Level OpenCL Event Profiling • Nanosecond-Accurate Kernel Timing Analysis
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

      {/* Formula & College Evaluation Explanatory Card */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 text-xs space-y-3">
        <div className="flex items-center space-x-2 text-cyan-400 font-semibold uppercase tracking-wider">
          <HelpCircle className="w-4 h-4" />
          <span>Theoretical Formula & Profiling Methodology</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-slate-300">
          <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800/80 space-y-1.5">
            <span className="font-semibold text-white block">Kernel Time Percentage Formula:</span>
            <code className="text-cyan-300 font-mono text-[11px] block bg-slate-900/80 p-2 rounded">
              Kernel Time % = (Individual Kernel Time / Total Measured Kernel Time) × 100
            </code>
            <p className="text-[11px] text-slate-400">
              Identifies the primary compute and memory transfer hotspots across the Lattice Boltzmann execution pipeline.
            </p>
          </div>
          <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800/80 space-y-1.5">
            <span className="font-semibold text-white block">GPU Execution vs CPU Enqueue Latency:</span>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              OpenCL events record <span className="text-cyan-300 font-mono">CL_PROFILING_COMMAND_START</span> to <span className="text-cyan-300 font-mono">END</span> (pure hardware GPU execution) separately from <span className="text-cyan-300 font-mono">QUEUED</span> to <span className="text-cyan-300 font-mono">START</span> (driver dispatch & enqueue overhead).
            </p>
          </div>
        </div>
      </div>

      {/* Control Panel */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <h3 className="text-sm font-bold text-white uppercase tracking-wider">Profiling Configuration</h3>
          {linkedSimulationConfig && (
            <div className="flex items-center space-x-2 text-[11px] font-mono bg-cyan-950/60 text-cyan-300 border border-cyan-500/30 px-3 py-1 rounded-lg">
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
              <span>
                Linked with Simulation: {linkedSimulationConfig.mesh_variant.replace('_', ' ').toUpperCase()} • {linkedSimulationConfig.timesteps} timesteps ({linkedSimulationConfig.grid_preset} grid)
              </span>
            </div>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="text-xs text-slate-400 font-medium block mb-1">Lattice Grid Size (N × N × N)</label>
            <select
              value={gridSize}
              onChange={(e) => setGridSize(Number(e.target.value))}
              disabled={isRunning}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500 font-mono"
            >
              <option value={32}>32³ (32,768 cells) - Rapid Profiling</option>
              <option value={48}>48³ (110,592 cells) - Standard Benchmark</option>
              <option value={64}>64³ (262,144 cells) - Deep Pipeline Analysis</option>
            </select>
          </div>

          <div>
            <label className="text-xs text-slate-400 font-medium block mb-1">Measured Iterations (Timesteps)</label>
            <input
              type="number"
              min={1}
              max={100}
              value={timesteps}
              onChange={(e) => setTimesteps(Math.max(1, Math.min(100, Number(e.target.value))))}
              disabled={isRunning}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500 font-mono"
            />
          </div>

          <div className="flex items-end space-x-2">
            <button
              onClick={handleRun}
              disabled={isRunning}
              className="flex-1 flex items-center justify-center space-x-2 py-2 px-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold shadow-lg shadow-cyan-600/20 transition disabled:opacity-50"
            >
              <Play className={`w-3.5 h-3.5 ${isRunning ? 'animate-spin' : ''}`} />
              <span>{isRunning ? 'Profiling GPU...' : initialResult ? 'Repeat Profiling' : 'Run Profiling'}</span>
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

      {/* Experimental Results or Unexecuted State */}
      {initialResult ? (
        <div className="space-y-6">
          {/* Slowest Kernel Banner */}
          <div className="bg-gradient-to-r from-cyan-950/40 via-slate-900 to-slate-900 border border-cyan-500/40 rounded-2xl p-5 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-400 block">
                Primary Identified Bottleneck
              </span>
              <div className="flex items-center space-x-3">
                <span className="text-lg font-extrabold text-white font-mono">
                  {initialResult.slowest_kernel}
                </span>
                <span className="px-2.5 py-0.5 text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded-full font-mono">
                  {initialResult.slowest_kernel_pct}% of total GPU time
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Consumes {initialResult.slowest_kernel_time_ms} ms out of {initialResult.total_gpu_time_ms} ms measured across {initialResult.timesteps} iterations.
              </p>
            </div>

            <div className="text-right">
              <span className="text-[11px] text-slate-400 block">Total Measured GPU Time</span>
              <span className="text-2xl font-black text-cyan-300 font-mono">
                {initialResult.total_gpu_time_ms} ms
              </span>
            </div>
          </div>

          {/* Recharts Bar Chart: GPU Execution vs CPU Enqueue Time */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Measured Kernel Execution & Enqueue Time (ms)
              </h3>
              <span className="text-[11px] font-mono text-slate-400">
                Hardware Event Timestamps
              </span>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 30, left: 20, bottom: 35 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis
                    dataKey="name"
                    stroke="#94a3b8"
                    fontSize={11}
                    tickLine={false}
                    label={{ value: 'OpenCL Kernel / Operation', position: 'insideBottom', offset: -15, fill: '#94a3b8', fontSize: 12, fontWeight: 600 }}
                  />
                  <YAxis
                    stroke="#94a3b8"
                    fontSize={11}
                    tickLine={false}
                    unit=" ms"
                    label={{ value: 'Execution Time (ms)', angle: -90, position: 'insideLeft', offset: -5, fill: '#94a3b8', fontSize: 12, fontWeight: 600 }}
                  />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '0.75rem', fontSize: '11px' }}
                    itemStyle={{ color: '#e2e8f0' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                  <Bar dataKey="GPU Execution Time (ms)" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="CPU Enqueue Time (ms)" fill="#6366f1" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Detailed Ranked Results Table */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Ranked Kernel Performance Breakdown
              </h3>
              <span className="text-xs text-slate-400 font-mono">
                {initialResult.kernels.length} operations measured
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/60 text-slate-400 font-semibold border-b border-slate-800">
                  <tr>
                    <th className="py-3 px-4">Rank</th>
                    <th className="py-3 px-4">Kernel / Operation Name</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">GPU Time (ms)</th>
                    <th className="py-3 px-4">CPU Enqueue (ms)</th>
                    <th className="py-3 px-4">Invocations</th>
                    <th className="py-3 px-4">Time Share (%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-300">
                  {initialResult.kernels.map((k) => (
                    <tr key={k.name} className="hover:bg-slate-800/30 transition">
                      <td className="py-3 px-4 font-mono font-bold text-slate-400">#{k.rank}</td>
                      <td className="py-3 px-4 font-mono font-semibold text-white flex items-center space-x-2">
                        <span>{k.name}</span>
                        {k.rank === 1 && (
                          <span className="px-2 py-0.5 text-[9px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded">
                            BOTTLENECK
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-400">{k.type}</td>
                      <td className="py-3 px-4 font-mono font-bold text-cyan-300">{k.execution_time_ms} ms</td>
                      <td className="py-3 px-4 font-mono text-indigo-300">{k.cpu_enqueue_ms} ms</td>
                      <td className="py-3 px-4 font-mono text-slate-400">{k.invocations}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center space-x-2">
                          <div className="w-24 bg-slate-950 rounded-full h-2 overflow-hidden border border-slate-800">
                            <div
                              className="bg-cyan-500 h-full rounded-full"
                              style={{ width: `${Math.min(100, k.percentage)}%` }}
                            />
                          </div>
                          <span className="font-mono text-xs font-bold text-slate-200">{k.percentage}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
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
            Configure the grid size and timestep iterations above, then click "Run Profiling" to capture nanosecond-accurate OpenCL event timings from the physical GPU.
          </p>
        </div>
      )}
    </div>
  );
};
