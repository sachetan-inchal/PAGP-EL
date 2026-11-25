import React, { useState } from 'react';
import {
  Database,
  Calculator,
  Download,
  AlertTriangle,
  ShieldCheck,
  CheckCircle,
  HelpCircle,
  Server,
  Layers,
  HardDrive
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
import { MemoryAdvisorResult, SimulationParams } from '../types';
import { runMetric3MemoryAdvisor, getAutoTuneExportCSVUrl } from '../api';

interface MemoryAdvisorViewProps {
  initialResult: MemoryAdvisorResult | null;
  onResultUpdated: (result: MemoryAdvisorResult) => void;
  linkedSimulationConfig?: SimulationParams | null;
}

export const MemoryAdvisorView: React.FC<MemoryAdvisorViewProps> = ({
  initialResult,
  onResultUpdated,
  linkedSimulationConfig
}) => {
  // Map simulation grid preset to concrete dimensions: small(166,166,55), medium(218,218,73), large(286,286,95)
  const defaultNx = linkedSimulationConfig?.grid_preset === 'medium' ? 218
    : linkedSimulationConfig?.grid_preset === 'large' ? 286
    : 166;
  const defaultNy = linkedSimulationConfig?.grid_preset === 'medium' ? 218
    : linkedSimulationConfig?.grid_preset === 'large' ? 286
    : 166;
  const defaultNz = linkedSimulationConfig?.grid_preset === 'medium' ? 73
    : linkedSimulationConfig?.grid_preset === 'large' ? 95
    : 55;

  const [nx, setNx] = useState<number>(defaultNx);
  const [ny, setNy] = useState<number>(defaultNy);
  const [nz, setNz] = useState<number>(defaultNz);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Auto-sync when linkedSimulationConfig changes
  React.useEffect(() => {
    if (linkedSimulationConfig) {
      if (linkedSimulationConfig.grid_preset === 'medium') {
        setNx(218); setNy(218); setNz(73);
      } else if (linkedSimulationConfig.grid_preset === 'large') {
        setNx(286); setNy(286); setNz(95);
      } else {
        setNx(166); setNy(166); setNz(55);
      }
    }
  }, [linkedSimulationConfig]);

  const handleEstimate = async () => {
    setIsRunning(true);
    setError(null);
    try {
      const res = await runMetric3MemoryAdvisor({ nx, ny, nz });
      onResultUpdated(res);
    } catch (err: any) {
      setError(err.message || 'Memory estimation failed');
    } finally {
      setIsRunning(false);
    }
  };

  const setPreset = (dim: number) => {
    setNx(dim);
    setNy(dim);
    setNz(dim);
  };

  const chartData = initialResult?.modes.map((m) => ({
    name: m.mode.split(' ')[0],
    fullName: m.mode,
    'Estimated GPU VRAM (MB)': m.estimated_gpu_mb,
    'Largest Buffer (MB)': m.largest_buffer_mb,
    vramPct: m.vram_utilization_pct
  })) || [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <div className="flex items-center space-x-3">
            <span className="p-2.5 rounded-xl bg-indigo-950/80 border border-indigo-500/30 text-indigo-400">
              <Database className="w-6 h-6" />
            </span>
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight">
                Metric 3: GPU Memory and Precision Advisor
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                FluidX3D Structural Allocation Modeling • FP32 vs FP16S vs FP16C VRAM Safety Analysis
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

      {/* Formula & FluidX3D Architecture Explanatory Card */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 text-xs space-y-3">
        <div className="flex items-center space-x-2 text-indigo-400 font-semibold uppercase tracking-wider">
          <HelpCircle className="w-4 h-4" />
          <span>FluidX3D D3Q19 Memory Formulations & Precision Architecture</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-slate-300">
          <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800/80 space-y-1">
            <span className="font-semibold text-white block">Cell Count:</span>
            <code className="text-indigo-300 font-mono text-[11px] block bg-slate-900/80 p-2 rounded">
              Total Cells = Nx × Ny × Nz
            </code>
            <p className="text-[11px] text-slate-400">
              Each cell represents a discrete 3D spatial node with 19 streaming distribution directions.
            </p>
          </div>

          <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800/80 space-y-1">
            <span className="font-semibold text-white block">Allocation Structure:</span>
            <div className="text-[11px] text-slate-400 space-y-1">
              <div>• <strong className="text-white">FP32:</strong> 19 DDFs × 4B + 16B fields + 1B flag = <span className="text-cyan-300 font-mono">93 B/cell</span></div>
              <div>• <strong className="text-white">FP16S/C:</strong> 19 DDFs × 2B + 16B fields + 1B flag = <span className="text-emerald-300 font-mono">55 B/cell</span></div>
            </div>
          </div>

          <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800/80 space-y-1">
            <span className="font-semibold text-white block">Memory Saving (%):</span>
            <code className="text-indigo-300 font-mono text-[11px] block bg-slate-900/80 p-2 rounded">
              Saving % = ((FP32 - Reduced) / FP32) × 100
            </code>
            <p className="text-[11px] text-slate-400">
              Yields ~40.9% theoretical VRAM compression, doubling viable simulation box resolution.
            </p>
          </div>
        </div>
      </div>

      {/* Control Panel: Grid Dimensions & Presets */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
        {linkedSimulationConfig && (
          <div className="flex items-center space-x-2 text-[11px] font-mono bg-cyan-950/60 text-cyan-300 border border-cyan-500/30 px-3 py-1.5 rounded-lg">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
            <span>
              Linked with Simulation: {linkedSimulationConfig.mesh_variant.replace('_', ' ').toUpperCase()} • Grid Preset: {linkedSimulationConfig.grid_preset.toUpperCase()} ({nx} × {ny} × {nz})
            </span>
          </div>
        )}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white uppercase tracking-wider">Simulation Grid Dimension Input</h3>
          <div className="flex items-center space-x-2 text-xs">
            <span className="text-slate-400">Presets:</span>
            <button
              onClick={() => setPreset(64)}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-mono"
            >
              64³
            </button>
            <button
              onClick={() => setPreset(128)}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-mono"
            >
              128³
            </button>
            <button
              onClick={() => setPreset(192)}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-mono"
            >
              192³
            </button>
            <button
              onClick={() => setPreset(256)}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-mono"
            >
              256³
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <label className="text-xs text-slate-400 font-medium block mb-1">Nx (Lattice X)</label>
            <input
              type="number"
              min={16}
              max={1024}
              step={16}
              value={nx}
              onChange={(e) => setNx(Number(e.target.value))}
              disabled={isRunning}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500 font-mono"
            />
          </div>

          <div>
            <label className="text-xs text-slate-400 font-medium block mb-1">Ny (Lattice Y)</label>
            <input
              type="number"
              min={16}
              max={1024}
              step={16}
              value={ny}
              onChange={(e) => setNy(Number(e.target.value))}
              disabled={isRunning}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500 font-mono"
            />
          </div>

          <div>
            <label className="text-xs text-slate-400 font-medium block mb-1">Nz (Lattice Z)</label>
            <input
              type="number"
              min={16}
              max={1024}
              step={16}
              value={nz}
              onChange={(e) => setNz(Number(e.target.value))}
              disabled={isRunning}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500 font-mono"
            />
          </div>

          <div className="flex items-end">
            <button
              onClick={handleEstimate}
              disabled={isRunning}
              className="w-full flex items-center justify-center space-x-2 py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-lg shadow-indigo-600/20 transition disabled:opacity-50"
            >
              <Calculator className={`w-3.5 h-3.5 ${isRunning ? 'animate-spin' : ''}`} />
              <span>{isRunning ? 'Analyzing Memory...' : 'Estimate Memory & Advisor'}</span>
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
          {/* Hardware Memory Limits & Cell Count Overview */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 shadow-xl">
              <span className="text-[11px] text-slate-400 font-medium block">Total Calculated Cells</span>
              <span className="text-xl font-black text-white font-mono mt-1 block">
                {initialResult.total_cells.toLocaleString()}
              </span>
              <span className="text-[10px] text-slate-500 font-mono mt-0.5 block">
                {initialResult.grid_dimensions.nx} × {initialResult.grid_dimensions.ny} × {initialResult.grid_dimensions.nz}
              </span>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 shadow-xl">
              <span className="text-[11px] text-slate-400 font-medium block">OpenCL Global VRAM</span>
              <span className="text-xl font-black text-cyan-400 font-mono mt-1 block">
                {initialResult.vram_total_mb} MB
              </span>
              <span className="text-[10px] text-slate-500 font-mono mt-0.5 block">
                Physical GPU Allocation Cap
              </span>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 shadow-xl">
              <span className="text-[11px] text-slate-400 font-medium block">Max Single Buffer Limit</span>
              <span className="text-xl font-black text-amber-400 font-mono mt-1 block">
                {initialResult.max_buffer_mb} MB
              </span>
              <span className="text-[10px] text-slate-500 font-mono mt-0.5 block">
                CL_DEVICE_MAX_MEM_ALLOC_SIZE
              </span>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 shadow-xl">
              <span className="text-[11px] text-slate-400 font-medium block">Reduced Precision Savings</span>
              <span className="text-xl font-black text-emerald-400 font-mono mt-1 block">
                {initialResult.memory_saving_pct}%
              </span>
              <span className="text-[10px] text-slate-500 font-mono mt-0.5 block">
                FP16 vs FP32 VRAM delta
              </span>
            </div>
          </div>

          {/* Recharts Bar Chart: Memory Requirements across Precision Modes */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                VRAM Footprint vs Hardware Capacity (MB)
              </h3>
              <span className="text-[11px] font-mono text-slate-400">
                Calculated from FluidX3D Struct Sizes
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
                    label={{ value: 'Precision Storage Format', position: 'insideBottom', offset: -15, fill: '#94a3b8', fontSize: 12, fontWeight: 600 }}
                  />
                  <YAxis
                    stroke="#94a3b8"
                    fontSize={11}
                    tickLine={false}
                    unit=" MB"
                    label={{ value: 'Estimated GPU VRAM (MB)', angle: -90, position: 'insideLeft', offset: -5, fill: '#94a3b8', fontSize: 12, fontWeight: 600 }}
                  />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '0.75rem', fontSize: '11px' }}
                    itemStyle={{ color: '#e2e8f0' }}
                  />
                  <ReferenceLine
                    y={initialResult.vram_total_mb}
                    stroke="#f43f5e"
                    strokeDasharray="4 4"
                    label={{ value: `Max VRAM (${initialResult.vram_total_mb} MB)`, fill: '#f43f5e', fontSize: 10, position: 'top' }}
                  />
                  <ReferenceLine
                    y={initialResult.max_buffer_mb}
                    stroke="#f59e0b"
                    strokeDasharray="4 4"
                    label={{ value: `Max Buffer (${initialResult.max_buffer_mb} MB)`, fill: '#f59e0b', fontSize: 10, position: 'top' }}
                  />
                  <Bar dataKey="Estimated GPU VRAM (MB)" fill="#6366f1" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Largest Buffer (MB)" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Precision Comparison Table */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                FluidX3D Precision Mode Feasibility Matrix
              </h3>
              <span className="text-xs text-slate-400 font-mono">
                Theoretical Estimates vs Real Hardware Bounds
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/60 text-slate-400 font-semibold border-b border-slate-800">
                  <tr>
                    <th className="py-3 px-4">Precision Mode</th>
                    <th className="py-3 px-4">Bytes / Cell</th>
                    <th className="py-3 px-4">Estimated VRAM</th>
                    <th className="py-3 px-4">Largest DDF Buffer</th>
                    <th className="py-3 px-4">VRAM Utilization</th>
                    <th className="py-3 px-4">VRAM Saving</th>
                    <th className="py-3 px-4">Safety Status</th>
                    <th className="py-3 px-4">Advisor Recommendation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-300">
                  {initialResult.modes.map((m) => {
                    const isSafe = m.fits && m.status.includes('Safe');
                    const isModerate = m.fits && m.status.includes('Moderate');
                    return (
                      <tr key={m.mode} className="hover:bg-slate-800/30 transition">
                        <td className="py-3 px-4 font-mono font-bold text-white">{m.mode}</td>
                        <td className="py-3 px-4 font-mono text-slate-300">{m.bytes_per_cell} B</td>
                        <td className="py-3 px-4 font-mono font-bold text-cyan-300">{m.estimated_gpu_mb} MB</td>
                        <td className="py-3 px-4 font-mono text-indigo-300">{m.largest_buffer_mb} MB</td>
                        <td className="py-3 px-4 font-mono font-semibold text-slate-300">{m.vram_utilization_pct}%</td>
                        <td className="py-3 px-4 font-mono font-bold text-emerald-400">
                          {m.memory_saving_pct > 0 ? `-${m.memory_saving_pct}%` : 'Reference (0%)'}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                            isSafe
                              ? 'bg-emerald-950/80 text-emerald-400 border-emerald-500/40'
                              : isModerate
                              ? 'bg-amber-950/80 text-amber-300 border-amber-500/40'
                              : 'bg-rose-950/80 text-rose-400 border-rose-500/40'
                          }`}>
                            {m.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-400 max-w-xs">{m.recommendation}</td>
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
          <HardDrive className="w-10 h-10 text-slate-600 mx-auto" />
          <h4 className="text-base font-semibold text-slate-300">Run experiment to view results</h4>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            Enter target grid dimensions (Nx, Ny, Nz) above and click "Estimate Memory & Advisor" to model allocation requirements against your GPU's OpenCL memory limits.
          </p>
        </div>
      )}
    </div>
  );
};
