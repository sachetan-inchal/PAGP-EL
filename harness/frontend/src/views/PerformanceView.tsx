import React, { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from 'recharts';
import {
  Zap,
  Play,
  Activity,
  Layers,
  Cpu,
  TrendingUp,
  Award,
  CheckCircle2,
  Clock,
  Info,
  ShieldAlert
} from 'lucide-react';
import { fetchBenchmarks, fetchBenchmark, runBenchmark } from '../api';
import { BenchmarkBatch, BenchmarkRequest } from '../types';

export const PerformanceView: React.FC = () => {
  const [batches, setBatches] = useState<BenchmarkBatch[]>([]);
  const [selectedBatch, setSelectedBatch] = useState<BenchmarkBatch | null>(null);
  const [isLaunching, setIsLaunching] = useState<boolean>(false);
  const [suiteType, setSuiteType] = useState<'grid_scaling' | 'velocity_sweep' | 'device_comparison'>('grid_scaling');
  const [fanGeometry, setFanGeometry] = useState<'radial_blower' | 'axial_propeller'>('radial_blower');
  const [timestepsPerRun, setTimestepsPerRun] = useState<number>(200);

  useEffect(() => {
    loadBatches();
  }, []);

  const loadBatches = async () => {
    try {
      const list = await fetchBenchmarks();
      setBatches(list);
      if (list.length > 0 && !selectedBatch) {
        const full = await fetchBenchmark(list[0].id);
        setSelectedBatch(full);
      }
    } catch (err) {
      console.error('Failed to load batches', err);
    }
  };

  // Poll active batch if running
  useEffect(() => {
    if (!selectedBatch || selectedBatch.status === 'completed' || selectedBatch.status === 'failed') return;

    const interval = setInterval(async () => {
      try {
        const updated = await fetchBenchmark(selectedBatch.id);
        setSelectedBatch(updated);
        if (updated.status === 'completed' || updated.status === 'failed') {
          clearInterval(interval);
          loadBatches();
        }
      } catch (err) {
        console.error('Failed to poll batch', err);
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [selectedBatch]);

  const handleLaunchBenchmark = async () => {
    setIsLaunching(true);
    try {
      const req: BenchmarkRequest = {
        name: `PAGP ${suiteType === 'grid_scaling' ? 'Grid Scaling' : suiteType === 'velocity_sweep' ? 'Velocity Sweep' : 'Device Comparison'} Suite`,
        benchmark_type: suiteType,
        fan_geometry: fanGeometry,
        base_velocity: 0.10,
        base_reynolds_number: 100000.0,
        timesteps_per_run: timestepsPerRun,
        device_id: 0
      };

      const res = await runBenchmark(req);
      const batchData = await fetchBenchmark(res.batch_id);
      setSelectedBatch(batchData);
      loadBatches();
    } catch (err: any) {
      alert(err.message || 'Failed to start benchmark suite.');
    } finally {
      setIsLaunching(false);
    }
  };

  const handleSelectBatch = async (batchId: string) => {
    try {
      const full = await fetchBenchmark(batchId);
      setSelectedBatch(full);
    } catch (err) {
      console.error('Failed to select batch', err);
    }
  };

  const series = selectedBatch?.summary_metrics?.series || [];

  return (
    <div className="max-w-6xl mx-auto py-6 px-4 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-gray-800 gap-4">
        <div>
          <span className="text-xs font-semibold text-cyan-400 uppercase tracking-wider flex items-center">
            <Award className="w-4 h-4 mr-1.5" />
            Parallel Architecture & GPU Programming (PAGP) Analysis
          </span>
          <h2 className="text-xl font-bold text-white mt-1">
            GPU Scaling, Throughput (MLUPs/s) & Speedup Curves
          </h2>
          <p className="text-xs text-gray-400 mt-0.5">
            Empirical parallel performance analysis for D3Q19 Lattice Boltzmann OpenCL kernels.
          </p>
        </div>

        {/* Batch Selector Dropdown */}
        {batches.length > 0 && (
          <div className="flex items-center space-x-2">
            <span className="text-xs text-gray-400">Select Suite:</span>
            <select
              value={selectedBatch?.id || ''}
              onChange={(e) => handleSelectBatch(e.target.value)}
              className="bg-gray-900 border border-gray-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500"
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.completed_runs}/{b.total_runs} runs)
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Automated Suite Trigger Banner */}
      <div className="bg-gradient-to-r from-gray-900 via-gray-900/90 to-blue-950/40 p-5 rounded-xl border border-gray-800 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Zap className="w-5 h-5 text-amber-400" />
            <h3 className="text-sm font-bold text-white">Automated Benchmark Experiment Suite</h3>
          </div>
          <span className="text-xs text-gray-400">Sequential GPU execution • Zero contention</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-gray-400 mb-1">Benchmark Experiment</label>
            <select
              value={suiteType}
              onChange={(e) => setSuiteType(e.target.value as any)}
              className="w-full bg-gray-950 border border-gray-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-cyan-500"
            >
              <option value="grid_scaling">Grid Scaling (Small, Med, Large)</option>
              <option value="velocity_sweep">Velocity Sweep (0.05 → 0.20)</option>
              <option value="device_comparison">Device Comparison (RTX 3050 vs iGPU)</option>
            </select>
          </div>

          <div>
            <label className="block text-gray-400 mb-1">Fan Geometry</label>
            <select
              value={fanGeometry}
              onChange={(e) => setFanGeometry(e.target.value as any)}
              className="w-full bg-gray-950 border border-gray-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-cyan-500"
            >
              <option value="radial_blower">Radial Blower (11 blades)</option>
              <option value="axial_propeller">Axial Propeller (6 blades)</option>
            </select>
          </div>

          <div>
            <label className="block text-gray-400 mb-1">Time Steps / Run</label>
            <input
              type="number"
              min="50"
              max="2000"
              step="50"
              value={timestepsPerRun}
              onChange={(e) => setTimestepsPerRun(parseInt(e.target.value))}
              className="w-full bg-gray-950 border border-gray-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="flex items-end">
            <button
              onClick={handleLaunchBenchmark}
              disabled={isLaunching || selectedBatch?.status === 'running'}
              className="w-full py-2.5 px-4 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 text-white font-bold rounded-lg flex items-center justify-center space-x-2 shadow-lg transition"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{isLaunching ? 'Queueing...' : 'Launch Suite'}</span>
            </button>
          </div>
        </div>

        {/* Active Batch Progress Bar */}
        {selectedBatch && selectedBatch.status === 'running' && (
          <div className="pt-2 border-t border-gray-800 space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="text-cyan-300 font-semibold flex items-center">
                <span className="w-2 h-2 rounded-full bg-cyan-400 mr-2 animate-ping" />
                Executing Suite: {selectedBatch.name}
              </span>
              <span className="font-mono text-gray-300">
                {selectedBatch.completed_runs} / {selectedBatch.total_runs} runs completed
              </span>
            </div>
            <div className="w-full bg-gray-950 h-2 rounded-full overflow-hidden border border-gray-800">
              <div
                className="bg-cyan-500 h-full transition-all duration-500"
                style={{ width: `${(selectedBatch.completed_runs / selectedBatch.total_runs) * 100}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Primary Charts & Metrics Display */}
      {series.length > 0 ? (
        <div className="space-y-6">
          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart 1: Throughput MLUPs/s vs Lattice Cells */}
            <div className="bg-gray-900/60 p-5 rounded-xl border border-gray-800 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-gray-300 uppercase tracking-wider flex items-center">
                  <TrendingUp className="w-4 h-4 mr-2 text-cyan-400" />
                  1. Throughput Scaling (MLUPs/s)
                </h4>
                <span className="text-[11px] text-gray-500 font-mono">Higher is better</span>
              </div>
              <p className="text-xs text-gray-400">
                Lattice Updates Per Second ($10^6$ cell collisions/sec) as workload expands across GPU Streaming Multiprocessors.
              </p>

              <div className="h-64 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={series} margin={{ top: 10, right: 20, left: 0, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                    <XAxis dataKey="name" stroke="#9ca3af" tick={{ fontSize: 10 }} />
                    <YAxis stroke="#9ca3af" tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#111827', borderColor: '#374151', borderRadius: '8px' }}
                      formatter={(val: any) => [`${val} MLUPs/s`, 'Throughput']}
                    />
                    <Bar dataKey="mlups_avg" fill="#38bdf8" radius={[4, 4, 0, 0]} name="Throughput (MLUPs/s)" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: Speedup Curve S = T_baseline / T_parallel */}
            <div className="bg-gray-900/60 p-5 rounded-xl border border-gray-800 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-gray-300 uppercase tracking-wider flex items-center">
                  <Zap className="w-4 h-4 mr-2 text-emerald-400" />
                  2. Speedup Relative to Baseline
                </h4>
                <span className="text-[11px] text-emerald-400 font-mono font-semibold">
                  {selectedBatch?.summary_metrics?.baseline_label || 'Baseline'}
                </span>
              </div>
              <p className="text-xs text-gray-400">
                Speedup factor S = T_baseline / T_parallel calculated strictly using isolated GPU compute time T_compute.
              </p>

              <div className="h-64 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={series} margin={{ top: 10, right: 20, left: 0, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                    <XAxis dataKey="name" stroke="#9ca3af" tick={{ fontSize: 10 }} />
                    <YAxis stroke="#9ca3af" tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#111827', borderColor: '#374151', borderRadius: '8px' }}
                      formatter={(val: any) => [`${val}x`, 'Speedup']}
                    />
                    <Line
                      type="monotone"
                      dataKey="speedup"
                      stroke="#10b981"
                      strokeWidth={3}
                      dot={{ r: 5, fill: '#10b981' }}
                      name="Speedup Factor"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Detailed Series Table */}
          <div className="bg-gray-900/60 rounded-xl border border-gray-800 overflow-hidden shadow-xl">
            <div className="px-5 py-3 bg-gray-950 border-b border-gray-800 flex items-center justify-between">
              <span className="text-xs font-bold text-gray-300 uppercase tracking-wider">
                Benchmark Series Run Matrix
              </span>
              <span className="text-xs text-cyan-400 font-mono">
                {series.length} Experiments in Suite
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-950/80 text-gray-400 border-b border-gray-800 font-mono">
                  <tr>
                    <th className="py-2.5 px-4">Run Name</th>
                    <th className="py-2.5 px-4">Lattice Cells</th>
                    <th className="py-2.5 px-4">Compute (T_comp)</th>
                    <th className="py-2.5 px-4">Total Time</th>
                    <th className="py-2.5 px-4">Throughput</th>
                    <th className="py-2.5 px-4">Est. Bandwidth</th>
                    <th className="py-2.5 px-4">Speedup</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800/60 font-mono">
                  {series.map((item: any, idx: number) => (
                    <tr key={idx} className="hover:bg-gray-800/40 transition">
                      <td className="py-3 px-4 font-sans font-medium text-white">{item.name}</td>
                      <td className="py-3 px-4 text-gray-300">{item.lattice_cells.toLocaleString()}</td>
                      <td className="py-3 px-4 text-cyan-400 font-bold">{item.compute_time_s.toFixed(3)}s</td>
                      <td className="py-3 px-4 text-gray-400">{item.total_time_s.toFixed(3)}s</td>
                      <td className="py-3 px-4 text-emerald-400 font-bold">{item.mlups_avg.toFixed(1)} MLUPs/s</td>
                      <td className="py-3 px-4 text-purple-400">{item.estimated_bandwidth_gbs.toFixed(1)} GB/s</td>
                      <td className="py-3 px-4 font-bold text-white">
                        <span className="px-2 py-0.5 rounded bg-emerald-950/60 text-emerald-400 border border-emerald-500/30">
                          {item.speedup ? `${item.speedup.toFixed(2)}x` : '1.00x'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Academic PAGP Notes & Architecture Insights */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="bg-blue-950/20 p-4 rounded-xl border border-blue-500/30 space-y-2 text-gray-300">
              <div className="font-bold text-cyan-400 flex items-center">
                <Info className="w-4 h-4 mr-1.5" />
                Roofline Model & Memory Bandwidth Bound
              </div>
              <p>
                In Lattice Boltzmann D3Q19 simulation, each lattice cell reads and streams 19 discrete velocity distribution functions per time step. With FluidX3D’s FP16S compressed format (55 Bytes/cell), the operational intensity is low ($I \approx 0.1$ FLOP/Byte), making the simulation strictly memory bandwidth bound on NVIDIA GPUs.
              </p>
            </div>

            <div className="bg-amber-950/20 p-4 rounded-xl border border-amber-500/30 space-y-2 text-gray-300">
              <div className="font-bold text-amber-400 flex items-center">
                <ShieldAlert className="w-4 h-4 mr-1.5" />
                GPU Warp Saturation & Overhead Amortization
              </div>
              <p>
                Notice how throughput (MLUPs/s) scales upward from Small to Large grid resolutions: smaller domains do not provide enough active warps to fully saturate the RTX 3050’s 20 Streaming Multiprocessors (2560 cores). Larger grids achieve higher parallel occupancy, hiding memory latency and achieving maximum throughput.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-gray-900/40 p-12 rounded-xl border border-gray-800 text-center">
          <Activity className="w-12 h-12 mx-auto text-gray-600 mb-3" />
          <h3 className="text-sm font-bold text-gray-300">No Benchmark Suite Loaded</h3>
          <p className="text-xs text-gray-500 max-w-md mx-auto mt-1">
            Click "Launch Suite" above to automatically execute a controlled sequence of runs across grid sizes or devices, and plot real scaling curves.
          </p>
        </div>
      )}
    </div>
  );
};
