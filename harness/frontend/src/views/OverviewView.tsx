import React, { useState } from 'react';
import {
  Cpu,
  Zap,
  Sliders,
  Database,
  CheckCircle2,
  Play,
  RotateCcw,
  Download,
  AlertTriangle,
  ArrowRight,
  TrendingUp,
  Layers,
  Sparkles
} from 'lucide-react';
import { AutoTuneOverview } from '../types';
import {
  runAutoTuneBaseline,
  runCompleteAutoTuneExperiment,
  clearAutoTuneResults,
  getAutoTuneExportCSVUrl,
  getAutoTuneExportJSONUrl
} from '../api';

interface OverviewViewProps {
  overview: AutoTuneOverview | null;
  onRefresh: () => void;
  onNavigateTab: (tab: string) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  overview,
  onRefresh,
  onNavigateTab
}) => {
  const [isRunningBaseline, setIsRunningBaseline] = useState(false);
  const [isRunningComplete, setIsRunningComplete] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const device = overview?.device;
  const statuses = overview?.metric_statuses || {
    metric1_bottleneck: 'not_run',
    metric2_workgroup: 'not_run',
    metric3_memory: 'not_run',
    metric4_accuracy: 'not_run'
  };

  const handleRunBaseline = async () => {
    setIsRunningBaseline(true);
    setActionError(null);
    try {
      await runAutoTuneBaseline();
      onRefresh();
    } catch (err: any) {
      setActionError(err.message || 'Failed to run baseline');
    } finally {
      setIsRunningBaseline(false);
    }
  };

  const handleRunComplete = async () => {
    setIsRunningComplete(true);
    setActionError(null);
    try {
      await runCompleteAutoTuneExperiment();
      onRefresh();
    } catch (err: any) {
      setActionError(err.message || 'Complete experiment execution failed');
    } finally {
      setIsRunningComplete(false);
    }
  };

  const handleClear = async () => {
    setActionError(null);
    try {
      await clearAutoTuneResults();
      setShowClearConfirm(false);
      onRefresh();
    } catch (err: any) {
      setActionError(err.message || 'Failed to clear results');
    }
  };

  const rec = overview?.final_recommendation;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top Banner & Control Actions */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-850 to-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center space-x-3">
            <span className="p-2.5 rounded-xl bg-cyan-950/80 border border-cyan-500/30 text-cyan-400">
              <Sparkles className="w-6 h-6" />
            </span>
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight">AutoTune-FX System Overview</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Evaluator Cockpit • Dynamic OpenCL Profiling, Work-Group Optimization & Precision Analysis
              </p>
            </div>
          </div>
        </div>

        {/* Global Experiment Actions */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={handleRunBaseline}
            disabled={isRunningBaseline || isRunningComplete}
            className="flex items-center space-x-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold shadow-md transition disabled:opacity-50"
          >
            <Play className={`w-3.5 h-3.5 ${isRunningBaseline ? 'animate-spin text-cyan-400' : 'text-slate-400'}`} />
            <span>{isRunningBaseline ? 'Running Baseline...' : 'Run Baseline Simulation'}</span>
          </button>

          <button
            onClick={handleRunComplete}
            disabled={isRunningBaseline || isRunningComplete}
            className="flex items-center space-x-2 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-xs font-bold shadow-lg shadow-cyan-600/20 transition disabled:opacity-50"
          >
            <TrendingUp className={`w-3.5 h-3.5 ${isRunningComplete ? 'animate-spin' : ''}`} />
            <span>{isRunningComplete ? 'Executing Suite...' : 'Run Complete Experiment'}</span>
          </button>

          <button
            onClick={() => setShowClearConfirm(true)}
            disabled={isRunningBaseline || isRunningComplete}
            className="flex items-center space-x-2 px-3.5 py-2 rounded-xl bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-800/40 text-xs font-medium transition"
          >
            <RotateCcw className="w-3.5 h-3.5 text-rose-400" />
            <span>Clear Results</span>
          </button>

          <a
            href={getAutoTuneExportCSVUrl()}
            download
            className="flex items-center space-x-2 px-3.5 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-medium transition"
          >
            <Download className="w-3.5 h-3.5 text-slate-400" />
            <span>Export CSV</span>
          </a>

          <a
            href={getAutoTuneExportJSONUrl()}
            target="_blank"
            rel="noreferrer"
            className="flex items-center space-x-2 px-3.5 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-medium transition"
          >
            <Database className="w-3.5 h-3.5 text-slate-400" />
            <span>JSON</span>
          </a>
        </div>
      </div>

      {actionError && (
        <div className="p-4 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-300 text-xs flex items-center space-x-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Clear Confirmation Modal */}
      {showClearConfirm && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-white flex items-center space-x-2">
              <AlertTriangle className="w-5 h-5 text-amber-400" />
              <span>Confirm Clear Results</span>
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Are you sure you want to clear all measured experimental data? All recorded timings, work-group comparisons, profiling metrics, and numerical error evaluations will be cleared.
            </p>
            <div className="flex justify-end space-x-3 pt-2">
              <button
                onClick={() => setShowClearConfirm(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleClear}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-lg shadow-rose-600/30"
              >
                Yes, Clear All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Real GPU Hardware Specs Grid */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl">
        <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
          <div className="flex items-center space-x-2.5">
            <Cpu className="w-5 h-5 text-cyan-400" />
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">Detected GPU & OpenCL Platform</h3>
          </div>
          <span className="text-xs font-mono px-2.5 py-1 rounded bg-slate-800 text-cyan-300 border border-slate-700">
            Real Hardware Query
          </span>
        </div>

        {device ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800/80">
              <span className="text-[11px] text-slate-400 block font-medium">Device Model</span>
              <span className="text-sm font-bold text-white mt-1 block truncate" title={device.name}>
                {device.name}
              </span>
              <span className="text-[10px] text-slate-500 font-mono mt-0.5 block">{device.vendor}</span>
            </div>

            <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800/80">
              <span className="text-[11px] text-slate-400 block font-medium">Global Memory (VRAM)</span>
              <span className="text-sm font-bold text-cyan-300 font-mono mt-1 block">
                {device.vram_total_mb ? `${device.vram_total_mb} MB` : 'Unavailable'}
              </span>
              <span className="text-[10px] text-slate-500 font-mono mt-0.5 block">
                Max Alloc: {device.max_buffer_mb || 'N/A'} MB
              </span>
            </div>

            <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800/80">
              <span className="text-[11px] text-slate-400 block font-medium">Compute Units & Clock</span>
              <span className="text-sm font-bold text-white font-mono mt-1 block">
                {device.compute_units ? `${device.compute_units} CUs` : 'Unavailable'}
                {device.clock_mhz ? ` @ ${device.clock_mhz} MHz` : ''}
              </span>
              <span className="text-[10px] text-slate-500 font-mono mt-0.5 block">
                Max WG Size: {device.max_work_group_size || 'N/A'} threads
              </span>
            </div>

            <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800/80">
              <span className="text-[11px] text-slate-400 block font-medium">Driver & OpenCL Version</span>
              <span className="text-sm font-bold text-emerald-400 font-mono mt-1 block">
                {device.opencl_version}
              </span>
              <span className="text-[10px] text-slate-500 font-mono mt-0.5 block">
                Driver: {device.driver_version || 'Vendor default'}
              </span>
            </div>
          </div>
        ) : (
          <div className="text-xs text-amber-300 bg-amber-950/30 p-4 rounded-xl border border-amber-800/40">
            No OpenCL GPU detected. Please ensure graphics drivers supporting OpenCL are installed.
          </div>
        )}
      </div>

      {/* Key Metric Summary Cards (Section 3 Requirement: Never hardcode) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Baseline Time */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-xl relative overflow-hidden">
          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Baseline Execution Time</div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-black text-white font-mono">
              {overview?.baseline_time_ms !== null && overview?.baseline_time_ms !== undefined
                ? `${overview.baseline_time_ms.toFixed(3)} ms`
                : 'Not measured'}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono">
            {overview?.baseline ? `${overview.baseline.grid_size} • WG=${overview.baseline.work_group_size}` : 'Standard reference config'}
          </div>
        </div>

        {/* Latest Optimized Time */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-xl relative overflow-hidden">
          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Optimized Execution Time</div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-black text-cyan-400 font-mono">
              {overview?.latest_optimized_time_ms !== null && overview?.latest_optimized_time_ms !== undefined
                ? `${overview.latest_optimized_time_ms.toFixed(3)} ms`
                : 'Not measured'}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono">
            {overview?.latest_workgroup ? `Best WG=${overview.latest_workgroup.best_work_group_size}` : 'From work-group tuning'}
          </div>
        </div>

        {/* Latest Measured MLUPS */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-xl relative overflow-hidden">
          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Latest Measured MLUPS</div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-black text-emerald-400 font-mono">
              {overview?.latest_mlups !== null && overview?.latest_mlups !== undefined
                ? `${overview.latest_mlups.toFixed(2)}`
                : 'Not measured'}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Mega Lattice Updates Per Second
          </div>
        </div>

        {/* Latest Measured Speedup */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-xl relative overflow-hidden">
          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Latest Measured Speedup</div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-black text-indigo-400 font-mono">
              {overview?.latest_speedup !== null && overview?.latest_speedup !== undefined
                ? `${overview.latest_speedup.toFixed(3)}x`
                : 'Not measured'}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono">
            Baseline Time / Tuned Time
          </div>
        </div>
      </div>

      {/* Final Recommendation Card (Section 8 Requirement) */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 border border-indigo-500/30 rounded-2xl p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center text-indigo-400">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Automated Optimization Recommendation (Section 8)
              </h3>
              <span className="text-xs text-indigo-300 font-medium">
                Synthesized across Profiling, Work-Group Tuning, Memory Bounds & Accuracy Tolerance
              </span>
            </div>
          </div>

          {rec && (
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 font-mono">
              {rec.status}
            </span>
          )}
        </div>

        {rec ? (
          <div className="space-y-3 pt-2">
            <p className="text-xs text-slate-200 leading-relaxed bg-slate-950/60 p-4 rounded-xl border border-slate-800">
              {rec.text}
            </p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div className="bg-slate-950/40 p-2.5 rounded-lg border border-slate-800">
                <span className="text-slate-400 block text-[11px]">Recommended WG Size</span>
                <span className="font-bold text-cyan-400 font-mono">{rec.recommended_work_group} threads</span>
              </div>
              <div className="bg-slate-950/40 p-2.5 rounded-lg border border-slate-800">
                <span className="text-slate-400 block text-[11px]">Recommended Precision</span>
                <span className="font-bold text-emerald-400 font-mono">{rec.recommended_precision}</span>
              </div>
              <div className="bg-slate-950/40 p-2.5 rounded-lg border border-slate-800">
                <span className="text-slate-400 block text-[11px]">Identified Slowest Kernel</span>
                <span className="font-bold text-amber-400 font-mono truncate block" title={rec.slowest_kernel_identified}>
                  {rec.slowest_kernel_identified}
                </span>
              </div>
              <div className="bg-slate-950/40 p-2.5 rounded-lg border border-slate-800">
                <span className="text-slate-400 block text-[11px]">Combined Measured Speedup</span>
                <span className="font-bold text-indigo-400 font-mono">{rec.projected_speedup}x</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="text-xs text-slate-400 bg-slate-950/40 p-4 rounded-xl border border-slate-800/80 italic">
            Run individual experiments in Tabs 2, 3, 4, 5 or click "Run Complete Experiment" to generate a verified, constraint-checked optimization recommendation.
          </div>
        )}
      </div>

      {/* Four Metric Status & Deep Dive Navigation Cards */}
      <div className="space-y-4">
        <div className="flex items-center space-x-2">
          <Layers className="w-4 h-4 text-cyan-400" />
          <h3 className="text-sm font-bold text-white uppercase tracking-wider">Module Status & Dedicated Views</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Card 1: Metric 1 */}
          <div className="bg-slate-900/80 border border-slate-800 hover:border-slate-700 rounded-2xl p-5 shadow-xl flex flex-col justify-between transition">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center space-x-2.5">
                  <span className="p-2 rounded-lg bg-cyan-950/80 text-cyan-400 border border-cyan-500/30">
                    <Zap className="w-4 h-4" />
                  </span>
                  <div>
                    <h4 className="text-sm font-bold text-white">Metric 1: Bottleneck Detection</h4>
                    <span className="text-[11px] text-slate-400">OpenCL Event Profiling</span>
                  </div>
                </div>
                <span className={`text-[11px] font-mono px-2 py-0.5 rounded-full border ${
                  statuses.metric1_bottleneck === 'completed'
                    ? 'bg-emerald-950/60 text-emerald-400 border-emerald-500/30'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}>
                  {statuses.metric1_bottleneck === 'completed' ? 'Completed' : 'Run experiment to view results'}
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Measures individual kernel execution times via GPU events, calculates percentage of total compute time, and isolates slowest kernel operations.
              </p>
              {overview?.latest_bottleneck && (
                <div className="mt-3 p-2.5 rounded-lg bg-slate-950/60 border border-slate-800 text-xs">
                  <span className="text-slate-400">Slowest Kernel: </span>
                  <span className="font-bold text-cyan-300 font-mono">{overview.latest_bottleneck.slowest_kernel}</span>
                  <span className="text-slate-500 ml-2">({overview.latest_bottleneck.slowest_kernel_pct}%)</span>
                </div>
              )}
            </div>
            <button
              onClick={() => onNavigateTab('metric1')}
              className="mt-4 flex items-center justify-center space-x-2 py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition"
            >
              <span>Inspect Metric 1 Tab</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Card 2: Metric 2 */}
          <div className="bg-slate-900/80 border border-slate-800 hover:border-slate-700 rounded-2xl p-5 shadow-xl flex flex-col justify-between transition">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center space-x-2.5">
                  <span className="p-2 rounded-lg bg-blue-950/80 text-blue-400 border border-blue-500/30">
                    <Sliders className="w-4 h-4" />
                  </span>
                  <div>
                    <h4 className="text-sm font-bold text-white">Metric 2: Work-Group Tuning</h4>
                    <span className="text-[11px] text-slate-400">Multi-repetition Empirical Sweep</span>
                  </div>
                </div>
                <span className={`text-[11px] font-mono px-2 py-0.5 rounded-full border ${
                  statuses.metric2_workgroup === 'completed'
                    ? 'bg-emerald-950/60 text-emerald-400 border-emerald-500/30'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}>
                  {statuses.metric2_workgroup === 'completed' ? 'Completed' : 'Run experiment to view results'}
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Queries device and kernel hardware limits, tests valid candidate work-group sizes across warmups and measured repetitions, and identifies the peak configuration.
              </p>
              {overview?.latest_workgroup && (
                <div className="mt-3 p-2.5 rounded-lg bg-slate-950/60 border border-slate-800 text-xs">
                  <span className="text-slate-400">Optimal Configuration: </span>
                  <span className="font-bold text-blue-300 font-mono">WG = {overview.latest_workgroup.best_work_group_size}</span>
                  <span className="text-slate-500 ml-2">(Speedup: {overview.latest_workgroup.max_speedup}x)</span>
                </div>
              )}
            </div>
            <button
              onClick={() => onNavigateTab('metric2')}
              className="mt-4 flex items-center justify-center space-x-2 py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition"
            >
              <span>Inspect Metric 2 Tab</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Card 3: Metric 3 */}
          <div className="bg-slate-900/80 border border-slate-800 hover:border-slate-700 rounded-2xl p-5 shadow-xl flex flex-col justify-between transition">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center space-x-2.5">
                  <span className="p-2 rounded-lg bg-indigo-950/80 text-indigo-400 border border-indigo-500/30">
                    <Database className="w-4 h-4" />
                  </span>
                  <div>
                    <h4 className="text-sm font-bold text-white">Metric 3: Memory & Precision Advisor</h4>
                    <span className="text-[11px] text-slate-400">FP32 vs FP16S vs FP16C Bounds</span>
                  </div>
                </div>
                <span className={`text-[11px] font-mono px-2 py-0.5 rounded-full border ${
                  statuses.metric3_memory === 'completed'
                    ? 'bg-emerald-950/60 text-emerald-400 border-emerald-500/30'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}>
                  {statuses.metric3_memory === 'completed' ? 'Completed' : 'Run experiment to view results'}
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Evaluates cell counts, models FluidX3D allocation structures (93B/cell vs 55B/cell), and warns against exceeding VRAM or maximum buffer limits.
              </p>
              {overview?.latest_memory && (
                <div className="mt-3 p-2.5 rounded-lg bg-slate-950/60 border border-slate-800 text-xs">
                  <span className="text-slate-400">FP16 Memory Saving: </span>
                  <span className="font-bold text-indigo-300 font-mono">{overview.latest_memory.memory_saving_pct}%</span>
                  <span className="text-slate-500 ml-2">({overview.latest_memory.total_cells.toLocaleString()} cells)</span>
                </div>
              )}
            </div>
            <button
              onClick={() => onNavigateTab('metric3')}
              className="mt-4 flex items-center justify-center space-x-2 py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition"
            >
              <span>Inspect Metric 3 Tab</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Card 4: Metric 4 */}
          <div className="bg-slate-900/80 border border-slate-800 hover:border-slate-700 rounded-2xl p-5 shadow-xl flex flex-col justify-between transition">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center space-x-2.5">
                  <span className="p-2 rounded-lg bg-emerald-950/80 text-emerald-400 border border-emerald-500/30">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                  <div>
                    <h4 className="text-sm font-bold text-white">Metric 4: Accuracy & Performance</h4>
                    <span className="text-[11px] text-slate-400">MAE & Relative Error Analysis</span>
                  </div>
                </div>
                <span className={`text-[11px] font-mono px-2 py-0.5 rounded-full border ${
                  statuses.metric4_accuracy === 'completed'
                    ? 'bg-emerald-950/60 text-emerald-400 border-emerald-500/30'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}>
                  {statuses.metric4_accuracy === 'completed' ? 'Completed' : 'Run experiment to view results'}
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Executes FP32 reference against reduced precision, computes MAE and Relative Error across simulated velocity fields, and verifies tolerance thresholds.
              </p>
              {overview?.latest_accuracy && (
                <div className="mt-3 p-2.5 rounded-lg bg-slate-950/60 border border-slate-800 text-xs">
                  <span className="text-slate-400">Relative Error: </span>
                  <span className="font-bold text-emerald-300 font-mono">{overview.latest_accuracy.tested.relative_error_pct}%</span>
                  <span className={`ml-2 font-bold ${overview.latest_accuracy.passed_tolerance ? 'text-emerald-400' : 'text-rose-400'}`}>
                    ({overview.latest_accuracy.passed_tolerance ? 'PASSED' : 'FAILED'} tolerance)
                  </span>
                </div>
              )}
            </div>
            <button
              onClick={() => onNavigateTab('metric4')}
              className="mt-4 flex items-center justify-center space-x-2 py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition"
            >
              <span>Inspect Metric 4 Tab</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
