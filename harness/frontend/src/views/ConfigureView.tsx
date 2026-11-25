import React, { useState, useEffect } from 'react';
import {
  Fan,
  Layers,
  Wind,
  Flame,
  Clock,
  Cpu,
  Play,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  Info,
  Code2,
  Check
} from 'lucide-react';
import { SystemInfo, SimulationParams } from '../types';

interface ConfigureViewProps {
  systemInfo: SystemInfo | null;
  onLaunch: (params: SimulationParams) => Promise<void>;
  isLaunching: boolean;
  isRunning: boolean;
}

export const ConfigureView: React.FC<ConfigureViewProps> = ({
  systemInfo,
  onLaunch,
  isLaunching,
  isRunning
}) => {
  // Preset dimension mappings (matching setup.cpp D3Q19 allocation)
  const PRESET_DIMENSIONS: Record<string, { nx: number; ny: number; nz: number; cells: number; vram: number; label: string; desc: string }> = {
    small: {
      nx: 166,
      ny: 166,
      nz: 55,
      cells: 1515580,
      vram: 80,
      label: 'Small',
      desc: '166 × 166 × 55 • 1.52M cells • Rapid validation & quick turns'
    },
    medium: {
      nx: 218,
      ny: 218,
      nz: 73,
      cells: 3469252,
      vram: 181,
      label: 'Medium',
      desc: '218 × 218 × 73 • 3.47M cells • Standard balanced resolution'
    },
    large: {
      nx: 290,
      ny: 290,
      nz: 96,
      cells: 8073600,
      vram: 420,
      label: 'Large',
      desc: '290 × 290 × 96 • 8.07M cells • High-fidelity turbulent vortex wake'
    }
  };

  // State
  const [name, setName] = useState('Fan Aerodynamics Benchmark');
  const [meshVariant, setMeshVariant] = useState('radial_blower');
  const [gridPreset, setGridPreset] = useState<'small' | 'medium' | 'large' | 'custom'>('small');
  const [customVram, setCustomVram] = useState(181);
  const [velocity, setVelocity] = useState(0.10);
  const [reynoldsNumber, setReynoldsNumber] = useState(100000);
  const [timesteps, setTimesteps] = useState(300);
  const [durationSeconds, setDurationSeconds] = useState(0.3); // simulated physical seconds (1000 steps = 1.0s)
  const [exportVideoSeconds, setExportVideoSeconds] = useState(1.0); // exported animation duration in seconds
  const [dt, setDt] = useState(10);
  const [deviceId, setDeviceId] = useState(0);
  const [headless, setHeadless] = useState(true);
  const [exportFrames, setExportFrames] = useState(true);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);

  // Sync default device when systemInfo arrives
  useEffect(() => {
    if (systemInfo && systemInfo.default_device_id !== undefined && systemInfo.default_device_id !== null) {
      setDeviceId(systemInfo.default_device_id);
    }
  }, [systemInfo]);

  // Derived Grid specs
  const selectedPresetInfo = gridPreset !== 'custom' ? PRESET_DIMENSIONS[gridPreset] : null;
  const activeVram = gridPreset === 'custom' ? customVram : (selectedPresetInfo?.vram || 80);

  // Approximate cells for custom (55 Bytes/cell FP16S)
  const approxCells = gridPreset !== 'custom'
    ? (selectedPresetInfo?.cells || 1515580)
    : Math.round((activeVram * 1024 * 1024) / 55);

  const approxNx = gridPreset !== 'custom'
    ? (selectedPresetInfo?.nx || 166)
    : Math.round(Math.cbrt(approxCells * 1.5));
  const approxNy = gridPreset !== 'custom'
    ? (selectedPresetInfo?.ny || 166)
    : approxNx;
  const approxNz = gridPreset !== 'custom'
    ? (selectedPresetInfo?.nz || 55)
    : Math.round(approxNx / 3.0);

  // Fluid Dynamics & LBM units conversion
  const characteristicLength = Math.max(10, Math.round(approxNx * 0.7));
  // FluidX3D lattice kinematic viscosity: nu = (u * L_c) / Re
  const latticeViscosity = (velocity * characteristicLength) / Math.max(reynoldsNumber, 1.0);
  // Relaxation time: tau = 3 * nu + 0.5
  const tau = 3.0 * latticeViscosity + 0.5;
  // Speed of sound: c_s = 1 / sqrt(3) in lattice units
  const cs = 1.0 / Math.sqrt(3.0);
  const machNumber = velocity / cs;
  // Physical velocity estimate assuming standard air speed of sound ~ 340 m/s
  const physicalVelocityMs = velocity * (340.0 / cs);

  // Numerical Stability checks
  const isTauStable = tau > 0.50005;
  const isMachAcceptable = machNumber < 0.35;
  const isVramSafe = activeVram <= 4000;
  const isValid = isTauStable && isMachAcceptable && isVramSafe && velocity >= 0.01 && timesteps >= 50;

  // Handler when user changes duration in seconds (1.0s physical time = 1000 steps, NO UPPER LIMIT)
  const handleDurationSecondsChange = (seconds: number) => {
    const sec = Math.max(0.01, seconds);
    setDurationSeconds(sec);
    const steps = Math.max(10, Math.round(sec * 1000));
    setTimesteps(steps);
  };

  // Handler when user changes discrete timesteps (NO UPPER LIMIT)
  const handleTimestepsChange = (steps: number) => {
    const s = Math.max(10, steps);
    setTimesteps(s);
    setDurationSeconds(Number((s / 1000.0).toFixed(3)));
  };

  // Estimated GPU Wall-Clock Compute Time on RTX 3050 (based on measured ~1280 MLUPs/s)
  const estGpuSeconds = ((approxCells * timesteps) / (1280 * 1e6));

  // Active JSON payload preview
  const activePayload: SimulationParams = {
    name,
    mesh_variant: meshVariant,
    velocity: Number(velocity),
    reynolds_number: Number(reynoldsNumber),
    grid_preset: gridPreset,
    vram_mb: Number(activeVram),
    timesteps: Number(timesteps),
    dt: Number(dt),
    device_id: Number(deviceId),
    headless,
    export_frames: exportFrames,
    export_video_s: Number(exportVideoSeconds)
  };

  const handleReset = () => {
    setName('Fan Aerodynamics Benchmark');
    setMeshVariant('radial_blower');
    setGridPreset('small');
    setCustomVram(80);
    setVelocity(0.10);
    setReynoldsNumber(100000);
    setTimesteps(300);
    setDurationSeconds(0.3);
    setExportVideoSeconds(1.0);
    setDt(10);
    setDeviceId(systemInfo?.default_device_id || 0);
    setHeadless(true);
    setExportFrames(true);
    setValidationError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (isRunning) {
      setValidationError('Another simulation is currently running on the GPU. Concurrent execution is locked to prevent timing contention.');
      return;
    }

    if (!isTauStable) {
      setValidationError(`LBM stability constraint violated: Relaxation time tau = ${tau.toFixed(5)} is too close to 0.5 (divergence threshold is 0.50005). Increase velocity, increase grid resolution, or reduce Reynolds number.`);
      return;
    }

    if (!isVramSafe) {
      setValidationError(`Selected VRAM (${activeVram} MB) exceeds safe GPU allocation threshold.`);
      return;
    }

    try {
      await onLaunch(activePayload);
    } catch (err: any) {
      setValidationError(err.message || 'Failed to trigger experiment execution.');
    }
  };

  const copyJson = () => {
    navigator.clipboard.writeText(JSON.stringify(activePayload, null, 2));
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 2000);
  };

  return (
    <div className="max-w-7xl mx-auto py-6 px-4 space-y-6">
      {/* View Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-gray-800 gap-4">
        <div>
          <span className="text-xs font-semibold text-cyan-400 uppercase tracking-wider flex items-center">
            <Flame className="w-4 h-4 mr-1.5" />
            Page 1 • Experiment Configuration
          </span>
          <h2 className="text-xl font-bold text-white mt-0.5">
            Fan Simulation Parameters & Preflight Validator
          </h2>
          <p className="text-xs text-gray-400 mt-0.5">
            Configure boundary conditions, grid presets, and execution hardware before streaming to the FluidX3D OpenCL engine.
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex items-center space-x-2.5">
          <button
            type="button"
            onClick={handleReset}
            className="px-3.5 py-2 text-xs font-medium bg-gray-900 hover:bg-gray-800 text-gray-300 rounded-lg border border-gray-700 flex items-center transition"
            title="Reset all inputs to default settings"
          >
            <RotateCcw className="w-3.5 h-3.5 mr-1.5 text-gray-400" />
            Reset Defaults
          </button>
        </div>
      </div>

      {validationError && (
        <div className="p-4 bg-rose-950/40 border border-rose-500/50 rounded-xl text-rose-300 text-xs flex items-start space-x-3">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Preflight Validation Error:</span> {validationError}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Experiment Controls */}
        <div className="lg:col-span-2 space-y-6">
          {/* Experiment Name */}
          <div className="bg-gray-900/60 p-5 rounded-xl border border-gray-800 space-y-2">
            <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider">
              Experiment Run Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-gray-950 border border-gray-700 rounded-lg px-3.5 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
              placeholder="e.g. Radial Fan Reynolds 100K Small Grid"
              required
            />
          </div>

          {/* 1. Simulation Object Selection */}
          <div className="bg-gray-900/60 p-5 rounded-xl border border-gray-800 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-gray-300 uppercase tracking-wider flex items-center">
                <Fan className="w-4 h-4 mr-2 text-cyan-400" />
                1. Simulation Object (Fan Geometry)
              </label>
              <span className="text-[11px] text-gray-500">Watertight 3D Binary STL</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Radial Blower Fan */}
              <div
                onClick={() => setMeshVariant('radial_blower')}
                className={`cursor-pointer p-4 rounded-xl border transition-all ${
                  meshVariant === 'radial_blower'
                    ? 'bg-cyan-950/30 border-cyan-500 shadow-lg shadow-cyan-950/40'
                    : 'bg-gray-950/60 border-gray-800 hover:border-gray-700'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-sm font-bold text-white">Radial Blower Fan</span>
                  {meshVariant === 'radial_blower' && (
                    <span className="text-[11px] text-cyan-400 font-semibold flex items-center">
                      <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Selected
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-400 mb-2.5">
                  11-blade centrifugal radial blower geometry with solid base hub.
                </p>
                <div className="flex items-center space-x-2 text-[11px] text-gray-500 font-mono">
                  <span>820 Triangles</span>
                  <span>•</span>
                  <span>stl/FAN_Solid_Bottom.stl</span>
                </div>
              </div>

              {/* Axial Propeller Fan */}
              <div
                onClick={() => setMeshVariant('axial_propeller')}
                className={`cursor-pointer p-4 rounded-xl border transition-all ${
                  meshVariant === 'axial_propeller'
                    ? 'bg-cyan-950/30 border-cyan-500 shadow-lg shadow-cyan-950/40'
                    : 'bg-gray-950/60 border-gray-800 hover:border-gray-700'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-sm font-bold text-white">Axial Propeller Fan</span>
                  {meshVariant === 'axial_propeller' && (
                    <span className="text-[11px] text-cyan-400 font-semibold flex items-center">
                      <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Selected
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-400 mb-2.5">
                  6-blade axial airflow propeller with aerodynamic camber profile.
                </p>
                <div className="flex items-center space-x-2 text-[11px] text-gray-500 font-mono">
                  <span>408 Triangles</span>
                  <span>•</span>
                  <span>stl/FAN_Axial_6Blade.stl</span>
                </div>
              </div>
            </div>
          </div>

          {/* 2. Grid Resolution & Exact Lattice Dimensions */}
          <div className="bg-gray-900/60 p-5 rounded-xl border border-gray-800 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-gray-300 uppercase tracking-wider flex items-center">
                <Layers className="w-4 h-4 mr-2 text-cyan-400" />
                2. Grid Resolution & Exact Lattice Dimensions
              </label>
              <span className="text-[11px] text-gray-500 font-mono">55 Bytes / Cell (FP16S)</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(['small', 'medium', 'large'] as const).map((key) => {
                const info = PRESET_DIMENSIONS[key];
                const isSelected = gridPreset === key;
                return (
                  <div
                    key={key}
                    onClick={() => setGridPreset(key)}
                    className={`cursor-pointer p-3.5 rounded-xl border text-center transition ${
                      isSelected
                        ? 'bg-blue-950/40 border-cyan-500 text-white shadow-md'
                        : 'bg-gray-950/60 border-gray-800 text-gray-400 hover:border-gray-700'
                    }`}
                  >
                    <div className="text-sm font-bold">{info.label} Preset</div>
                    <div className="text-xs text-cyan-400 font-mono font-bold my-1">
                      {info.nx} × {info.ny} × {info.nz}
                    </div>
                    <div className="text-[11px] text-gray-300 font-medium">
                      {(info.cells / 1e6).toFixed(2)}M Lattice Cells
                    </div>
                    <div className="text-[10px] text-emerald-400 font-mono mt-1">
                      ~{info.vram} MB VRAM
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 text-xs text-gray-400 flex items-center justify-between bg-gray-950/80 p-2.5 rounded-lg border border-gray-800 font-mono">
              <span className="text-gray-400">Active Domain Allocation:</span>
              <span className="text-cyan-400 font-bold">
                {approxNx} × {approxNy} × {approxNz} = {approxCells.toLocaleString()} cells (~{activeVram} MB)
              </span>
            </div>
          </div>

          {/* 3. Fluid Velocity & Viscosity Controls */}
          <div className="bg-gray-900/60 p-5 rounded-xl border border-gray-800 space-y-4">
            <label className="text-xs font-semibold text-gray-300 uppercase tracking-wider flex items-center">
              <Wind className="w-4 h-4 mr-2 text-cyan-400" />
              3. Fluid Inflow Velocity & Viscosity Units
            </label>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Fluid Velocity */}
              <div className="space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-gray-300 font-medium">Airflow Velocity (u)</span>
                  <div className="text-right">
                    <span className="font-mono text-cyan-400 font-bold">{velocity.toFixed(3)} [lattice u]</span>
                    <span className="text-[10px] text-gray-500 block">≈ {physicalVelocityMs.toFixed(1)} m/s (Ma: {machNumber.toFixed(2)})</span>
                  </div>
                </div>
                <input
                  type="range"
                  min="0.01"
                  max="0.30"
                  step="0.01"
                  value={velocity}
                  onChange={(e) => setVelocity(parseFloat(e.target.value))}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-gray-500 font-mono">
                  <span>0.01 u (Laminar)</span>
                  <span>0.10 u (Standard)</span>
                  <span>0.30 u (Compressible)</span>
                </div>
              </div>

              {/* Viscosity / Reynolds Number */}
              <div className="space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-gray-300 font-medium">Reynolds Number (Re)</span>
                  <div className="text-right">
                    <span className="font-mono text-cyan-400 font-bold">{reynoldsNumber.toLocaleString()}</span>
                    <span className="text-[10px] text-gray-500 block">nu: {latticeViscosity.toExponential(3)}</span>
                  </div>
                </div>
                <select
                  value={reynoldsNumber}
                  onChange={(e) => setReynoldsNumber(parseInt(e.target.value))}
                  className="w-full bg-gray-950 border border-gray-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                >
                  <option value={10000}>10,000 (Low turbulence)</option>
                  <option value={50000}>50,000 (Moderate wake)</option>
                  <option value={100000}>100,000 (Standard fan condition)</option>
                  <option value={250000}>250,000 (High Re turbulent flow)</option>
                  <option value={500000}>500,000 (Vigorous vortex shedding)</option>
                </select>
                <div className="text-[10px] text-gray-500">
                  Lattice kinematic viscosity: nu = (u * L_c) / Re
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Execution Device, Live JSON Preview & Launch */}
        <div className="space-y-6">
          {/* Execution Hardware & Steps */}
          <div className="bg-gray-900/60 p-5 rounded-xl border border-gray-800 space-y-4">
            <label className="text-xs font-semibold text-gray-300 uppercase tracking-wider flex items-center">
              <Cpu className="w-4 h-4 mr-2 text-cyan-400" />
              Execution Hardware & Duration
            </label>

            {/* Target OpenCL Device */}
            <div className="space-y-1.5">
              <span className="text-xs text-gray-400">Target OpenCL Device</span>
              <select
                value={deviceId}
                onChange={(e) => setDeviceId(parseInt(e.target.value))}
                className="w-full bg-gray-950 border border-gray-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
              >
                {systemInfo?.devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    Device {d.id}: {d.name} {d.is_gpu ? '(GPU)' : '(CPU)'}
                  </option>
                ))}
              </select>
            </div>

            {/* Simulation Duration & Timesteps (Direct Input - No Limit, No Sliders) */}
            <div className="space-y-3 bg-gray-950/70 p-4 rounded-lg border border-gray-800">
              <div className="flex justify-between items-center text-xs">
                <span className="text-gray-200 font-bold flex items-center">
                  <Clock className="w-3.5 h-3.5 mr-1 text-cyan-400" />
                  Simulation Duration (No Time Limit)
                </span>
                <span className="text-[10px] text-emerald-400 font-mono font-semibold bg-emerald-950/60 border border-emerald-500/30 px-2 py-0.5 rounded">
                  Uncapped Duration
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-gray-400 mb-1 block">Physical Seconds</label>
                  <div className="flex items-center space-x-1.5">
                    <input
                      type="number"
                      min="0.1"
                      step="0.5"
                      value={durationSeconds}
                      onChange={(e) => handleDurationSecondsChange(parseFloat(e.target.value) || 0.1)}
                      className="w-full bg-gray-900 border border-gray-700 rounded px-2.5 py-1.5 text-xs text-cyan-400 font-mono font-bold focus:outline-none focus:border-cyan-500"
                      placeholder="e.g. 10.0"
                    />
                    <span className="text-xs text-gray-400 font-mono">sec</span>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] text-gray-400 mb-1 block">LBM Timesteps</label>
                  <div className="flex items-center space-x-1.5">
                    <input
                      type="number"
                      min="50"
                      step="500"
                      value={timesteps}
                      onChange={(e) => handleTimestepsChange(parseInt(e.target.value) || 50)}
                      className="w-full bg-gray-900 border border-gray-700 rounded px-2.5 py-1.5 text-xs text-cyan-400 font-mono font-bold focus:outline-none focus:border-cyan-500"
                      placeholder="e.g. 5000"
                    />
                    <span className="text-xs text-gray-400 font-mono">steps</span>
                  </div>
                </div>
              </div>

              {/* Quick Duration Presets */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {[
                  { label: '0.5s (500 steps)', sec: 0.5 },
                  { label: '1s (1k)', sec: 1.0 },
                  { label: '3s (3k)', sec: 3.0 },
                  { label: '5s (5k)', sec: 5.0 },
                  { label: '10s (10k)', sec: 10.0 },
                  { label: '30s (30k)', sec: 30.0 },
                  { label: '60s (60k)', sec: 60.0 },
                ].map((p) => (
                  <button
                    key={p.sec}
                    type="button"
                    onClick={() => handleDurationSecondsChange(p.sec)}
                    className={`px-2 py-1 rounded text-[10px] font-mono transition-all ${
                      Math.abs(durationSeconds - p.sec) < 0.05
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/50'
                        : 'bg-gray-900 text-gray-400 hover:text-white border border-gray-800'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Estimated GPU compute duration indicator */}
              <div className="pt-2 border-t border-gray-800/80 flex items-center justify-between text-[11px]">
                <span className="text-gray-400">Est. GPU Run Time:</span>
                <span className="text-emerald-400 font-mono font-bold">
                  ~{estGpuSeconds < 0.05 ? '< 0.05' : estGpuSeconds.toFixed(2)}s on GPU
                </span>
              </div>
            </div>

            {/* Animation / Video Export Sampling (Direct Input - No Limit) */}
            <div className="space-y-3 bg-gray-950/70 p-4 rounded-lg border border-gray-800">
              <div className="flex justify-between items-center text-xs">
                <span className="text-gray-200 font-medium">Rendered Video Sampling Scale</span>
                <div className="flex items-center space-x-1.5">
                  <input
                    type="number"
                    min="0.5"
                    step="0.5"
                    value={exportVideoSeconds}
                    onChange={(e) => setExportVideoSeconds(parseFloat(e.target.value) || 1.0)}
                    className="w-20 bg-gray-900 border border-gray-700 rounded px-2 py-1 text-xs text-purple-400 font-mono font-bold text-right focus:outline-none focus:border-cyan-500"
                  />
                  <span className="text-xs text-gray-400 font-mono">sec</span>
                </div>
              </div>

              {/* Quick Animation Scale Presets */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: '1s (60 frames)', val: 1.0 },
                  { label: '2s (120 frames)', val: 2.0 },
                  { label: '5s (300 frames)', val: 5.0 },
                  { label: '10s (600 frames)', val: 10.0 },
                  { label: '20s (1200 frames)', val: 20.0 },
                ].map((p) => (
                  <button
                    key={p.val}
                    type="button"
                    onClick={() => setExportVideoSeconds(p.val)}
                    className={`px-2 py-1 rounded text-[10px] font-mono transition-all ${
                      Math.abs(exportVideoSeconds - p.val) < 0.1
                        ? 'bg-purple-500/20 text-purple-300 border border-purple-500/50'
                        : 'bg-gray-900 text-gray-400 hover:text-white border border-gray-800'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-gray-500 font-mono">
                Higher sampling seconds capture more high-res frames evenly distributed across the entire simulation run (60 fps scale).
              </p>
            </div>

            {/* Steps per rotation dt */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-center text-xs">
                <span className="text-gray-400">Steps per Rotation (dt)</span>
                <span className="font-mono text-cyan-400 font-bold">{dt}</span>
              </div>
              <input
                type="number"
                min="1"
                max="50"
                value={dt}
                onChange={(e) => setDt(parseInt(e.target.value))}
                className="w-full bg-gray-950 border border-gray-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
              />
            </div>

            {/* Checkbox Options */}
            <div className="pt-2 border-t border-gray-800 space-y-2">
              <label className="flex items-center space-x-2 text-xs text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={headless}
                  onChange={(e) => setHeadless(e.target.checked)}
                  className="rounded bg-gray-950 border-gray-700 text-cyan-500 focus:ring-0 text-xs"
                />
                <span>Headless Execution (Clean terminal logging)</span>
              </label>
              <label className="flex items-center space-x-2 text-xs text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={exportFrames}
                  onChange={(e) => setExportFrames(e.target.checked)}
                  className="rounded bg-gray-950 border-gray-700 text-cyan-500 focus:ring-0 text-xs"
                />
                <span>Render PNG Frames & Generate Animated GIF</span>
              </label>
            </div>
          </div>

          {/* LBM Stability Telemetry Card */}
          <div className="bg-gray-900/60 p-4 rounded-xl border border-gray-800 space-y-2 font-mono text-xs">
            <div className="flex items-center justify-between pb-1.5 border-b border-gray-800">
              <span className="text-gray-400 font-sans font-semibold">LBM Relaxation Time (tau):</span>
              <span className={isTauStable ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                {tau.toFixed(5)}
              </span>
            </div>
            <div className="flex items-center justify-between pb-1.5 border-b border-gray-800">
              <span className="text-gray-400 font-sans font-semibold">Mach Number (Ma):</span>
              <span className={isMachAcceptable ? 'text-gray-200' : 'text-amber-400 font-bold'}>
                {machNumber.toFixed(3)}
              </span>
            </div>
            <div className="text-[11px] pt-1">
              {isTauStable ? (
                <span className="text-emerald-400 flex items-center font-sans">
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1 shrink-0" />
                  SRT kernel is stable (tau &gt; 0.50005)
                </span>
              ) : (
                <span className="text-rose-400 flex items-center font-sans">
                  <AlertTriangle className="w-3.5 h-3.5 mr-1 shrink-0" />
                  Numerical divergence risk (tau &le; 0.50005)
                </span>
              )}
            </div>
          </div>

          {/* Live Summary of Active JSON Configuration */}
          <div className="bg-gray-900/60 rounded-xl border border-gray-800 overflow-hidden">
            <div className="bg-gray-950 px-3.5 py-2 border-b border-gray-800 flex items-center justify-between text-xs">
              <div className="flex items-center space-x-1.5 text-gray-300 font-mono font-semibold">
                <Code2 className="w-3.5 h-3.5 text-cyan-400" />
                <span>Active JSON Configuration</span>
              </div>
              <button
                type="button"
                onClick={copyJson}
                className="text-gray-400 hover:text-gray-200 flex items-center space-x-1 text-[11px]"
              >
                {copiedJson ? <Check className="w-3 h-3 text-emerald-400" /> : null}
                <span>{copiedJson ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <pre className="p-3 bg-[#080b12] text-[11px] font-mono text-cyan-300/90 overflow-x-auto max-h-48 leading-relaxed">
              {JSON.stringify(activePayload, null, 2)}
            </pre>
          </div>

          {/* Start Simulation Button */}
          <button
            type="submit"
            disabled={!isValid || isLaunching || isRunning}
            className={`w-full py-3.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center space-x-2 shadow-lg transition ${
              !isValid || isLaunching || isRunning
                ? 'bg-gray-800 text-gray-500 cursor-not-allowed border border-gray-700'
                : 'bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white shadow-cyan-500/25'
            }`}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>
              {isRunning
                ? 'Simulation Currently Running on GPU...'
                : isLaunching
                ? 'Deploying Configuration...'
                : 'Start Simulation'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};
