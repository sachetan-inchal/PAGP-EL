import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Fan,
  Upload,
  RotateCcw,
  Ruler,
  Sliders,
  Play,
  Terminal,
  BarChart3,
  Award,
  FileText,
  Download,
  AlertTriangle,
  CheckCircle2,
  Info,
  Layers,
  History
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell
} from 'recharts';
import {
  AeroBenchmarkConfig,
  AeroBenchmarkRecord,
  AeroFanModel,
  AeroNormRow,
  AeroSliceData,
  OpenCLDevice
} from '../types';
import {
  fetchAeroModels,
  uploadAeroModel,
  resetAeroModel,
  previewAeroNormalization,
  startAeroBenchmark,
  fetchAeroRuns,
  fetchAeroRunDetail,
  fetchAeroSlice,
  recomputeAeroRanking,
  getAeroExportCsvUrl
} from '../api';
import { MeshPreview3D } from '../components/MeshPreview3D';
import { ContourCanvas, ContourFieldMode } from '../components/ContourCanvas';

interface AeroLabViewProps {
  devices: OpenCLDevice[];
}

const SLOT_COLORS: Record<string, string> = {
  fan_a: '#22d3ee', // cyan
  fan_b: '#a855f7', // purple
  fan_c: '#10b981'  // emerald
};

const COMPARE_METRICS = [
  { key: 'volumetric_flow_cfm', label: 'Volumetric Airflow (CFM)', unit: 'CFM' },
  { key: 'total_pressure_rise_pa', label: 'Total Pressure Rise (Pa)', unit: 'Pa' },
  { key: 'static_pressure_rise_pa', label: 'Static Pressure Rise (Pa)', unit: 'Pa' },
  { key: 'mean_axial_velocity_ms', label: 'Mean Axial Velocity (m/s)', unit: 'm/s' },
  { key: 'velocity_uniformity', label: 'Velocity Uniformity (0–1)', unit: '' },
  { key: 'turbulence_intensity_pct', label: 'Turbulence Intensity (%)', unit: '%' },
  { key: 'mean_vorticity_s', label: 'Mean Wake Vorticity (1/s)', unit: '1/s' },
  { key: 'air_power_w', label: 'Aerodynamic Power P_air (W)', unit: 'W' },
];

export const AeroLabView: React.FC<AeroLabViewProps> = ({ devices }) => {
  const [models, setModels] = useState<Record<string, AeroFanModel>>({});
  const [normTable, setNormTable] = useState<AeroNormRow[]>([]);
  const [runs, setRuns] = useState<AeroBenchmarkRecord[]>([]);
  const [activeRun, setActiveRun] = useState<AeroBenchmarkRecord | null>(null);
  const [slices, setSlices] = useState<Record<string, AeroSliceData>>({});
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [isLaunching, setIsLaunching] = useState(false);

  // Contour & Chart UI controls
  const [fieldMode, setFieldMode] = useState<ContourFieldMode>('speed');
  const [showStreamlines, setShowStreamlines] = useState<boolean>(true);
  const [chartMetricKey, setChartMetricKey] = useState<string>('volumetric_flow_cfm');

  // Ranking B Weights (%)
  const [weights, setWeights] = useState<Record<string, number>>({
    volumetric_flow_cfm: 40,
    total_pressure_rise_pa: 25,
    velocity_uniformity: 20,
    turbulence_intensity_pct: 15,
  });

  // Controlled Experiment Config
  const [config, setConfig] = useState<AeroBenchmarkConfig>({
    name: 'Controlled 3-Fan Aerodynamic Comparison',
    ref_diameter_mm: 100.0,
    fluid_density: 1.225,
    kinematic_viscosity: 1.48e-5,
    inlet_velocity_ms: 1.5,
    outlet_pressure_pa: 0.0,
    comparison_mode: 'same_rpm',
    rpm: 3000.0,
    target_tip_speed_ms: 15.708,
    vram_mb: 110,
    timesteps: 800,
    dt: 8,
    shroud_enabled: false,
    device_id: 0,
    export_frames: true,
    export_video_s: 0.6,
    weights: {
      volumetric_flow_cfm: 0.40,
      total_pressure_rise_pa: 0.25,
      velocity_uniformity: 0.20,
      turbulence_intensity_pct: 0.15,
    }
  });

  const terminalRef = useRef<HTMLDivElement>(null);

  // Load initial models and past benchmark runs
  useEffect(() => {
    fetchAeroModels()
      .then((res) => {
        setModels(res.models);
        setNormTable(res.normalization_100mm);
      })
      .catch((e) => console.error(e));

    refreshRuns(true);
  }, []);

  const refreshRuns = async (selectLatest = false) => {
    try {
      const list = await fetchAeroRuns();
      setRuns(list);
      if (selectLatest && list.length > 0) {
        const detail = await fetchAeroRunDetail(list[0].id);
        setActiveRun(detail);
        if (detail.status === 'completed') {
          loadSlices(detail.id);
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const loadSlices = async (runId: string) => {
    const out: Record<string, AeroSliceData> = {};
    for (const sk of ['fan_a', 'fan_b', 'fan_c']) {
      try {
        out[sk] = await fetchAeroSlice(runId, sk);
      } catch {
        // slice missing
      }
    }
    setSlices(out);
  };

  // Poll active run while pending/running
  useEffect(() => {
    if (!activeRun || (activeRun.status !== 'pending' && activeRun.status !== 'running')) return;
    const timer = setInterval(async () => {
      try {
        const detail = await fetchAeroRunDetail(activeRun.id);
        setActiveRun(detail);
        if (detail.status === 'completed') {
          clearInterval(timer);
          loadSlices(detail.id);
          refreshRuns(false);
        } else if (detail.status === 'failed') {
          clearInterval(timer);
          refreshRuns(false);
        }
      } catch (e) {
        console.error(e);
      }
    }, 1200);
    return () => clearInterval(timer);
  }, [activeRun?.id, activeRun?.status]);

  // Auto-scroll live console
  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [activeRun?.log_tail]);

  // Update normalization table when reference diameter changes
  useEffect(() => {
    if (config.ref_diameter_mm >= 20 && config.ref_diameter_mm <= 500) {
      previewAeroNormalization(config.ref_diameter_mm)
        .then((res) => setNormTable(res.table))
        .catch(() => {});
    }
  }, [config.ref_diameter_mm, models]);

  // Coupled RPM <-> Tip Speed readout
  const computedRpm = config.comparison_mode === 'same_rpm'
    ? config.rpm
    : (60 * config.target_tip_speed_ms) / (Math.PI * (config.ref_diameter_mm * 1e-3));
  const computedTipSpeed = config.comparison_mode === 'same_tip_speed'
    ? config.target_tip_speed_ms
    : Math.PI * (config.ref_diameter_mm * 1e-3) * (config.rpm / 60);

  const handleUpload = async (slotKey: string, file: File) => {
    setUploadErr(null);
    setUploadingSlot(slotKey);
    try {
      const m = models[slotKey];
      const res = await uploadAeroModel(
        slotKey,
        file,
        '',
        'Imported CAD Mesh',
        `Uploaded file: ${file.name}`
      );
      setModels((prev) => ({ ...prev, [slotKey]: res.model }));
      if (m) {
        previewAeroNormalization(config.ref_diameter_mm).then((r) => setNormTable(r.table));
      }
    } catch (err: any) {
      setUploadErr(`Upload error (${slotKey.toUpperCase()}): ${err.message}`);
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleResetSlot = async (slotKey: string) => {
    setUploadErr(null);
    try {
      const res = await resetAeroModel(slotKey);
      setModels((prev) => ({ ...prev, [slotKey]: res.model }));
    } catch (err: any) {
      setUploadErr(err.message);
    }
  };

  const handleStartBenchmark = async () => {
    setUploadErr(null);
    setIsLaunching(true);
    try {
      const normalizedWeights = {
        volumetric_flow_cfm: (weights.volumetric_flow_cfm || 0) / 100,
        total_pressure_rise_pa: (weights.total_pressure_rise_pa || 0) / 100,
        velocity_uniformity: (weights.velocity_uniformity || 0) / 100,
        turbulence_intensity_pct: (weights.turbulence_intensity_pct || 0) / 100,
      };
      const payload: AeroBenchmarkConfig = { ...config, weights: normalizedWeights };
      const res = await startAeroBenchmark(payload);
      const detail = await fetchAeroRunDetail(res.run_id);
      setSlices({});
      setActiveRun(detail);
      refreshRuns(false);
    } catch (err: any) {
      setUploadErr(err.message || 'Failed to start controlled aerodynamic benchmark');
    } finally {
      setIsLaunching(false);
    }
  };

  const handleRecomputeRanking = async () => {
    if (!activeRun || activeRun.status !== 'completed') return;
    try {
      const wPayload = {
        volumetric_flow_cfm: (weights.volumetric_flow_cfm || 0) / 100,
        total_pressure_rise_pa: (weights.total_pressure_rise_pa || 0) / 100,
        velocity_uniformity: (weights.velocity_uniformity || 0) / 100,
        turbulence_intensity_pct: (weights.turbulence_intensity_pct || 0) / 100,
      };
      const updated = await recomputeAeroRanking(activeRun.id, wPayload);
      setActiveRun((prev) => prev ? {
        ...prev,
        results: { ...prev.results, ranking_and_insights: updated }
      } : prev);
    } catch (err: any) {
      setUploadErr(err.message);
    }
  };

  const handleRerunSaved = (rec: AeroBenchmarkRecord) => {
    if (rec.config) {
      setConfig(rec.config);
      if (rec.config.weights) {
        setWeights({
          volumetric_flow_cfm: Math.round((rec.config.weights.volumetric_flow_cfm || 0.4) * 100),
          total_pressure_rise_pa: Math.round((rec.config.weights.total_pressure_rise_pa || 0.25) * 100),
          velocity_uniformity: Math.round((rec.config.weights.velocity_uniformity || 0.2) * 100),
          turbulence_intensity_pct: Math.round((rec.config.weights.turbulence_intensity_pct || 0.15) * 100),
        });
      }
    }
    setActiveRun(rec);
    if (rec.status === 'completed') loadSlices(rec.id);
  };

  // Global matched min/max across Fan A, B, C slices for identical contour color scales
  const [globalMin, globalMax] = useMemo(() => {
    let mn = Infinity, mx = -Infinity;
    for (const sk of ['fan_a', 'fan_b', 'fan_c']) {
      const s = slices[sk];
      if (!s) continue;
      const arr = s[fieldMode];
      for (let i = 0; i < arr.length; i++) {
        if (s.solid[i] === 1) continue;
        if (arr[i] < mn) mn = arr[i];
        if (arr[i] > mx) mx = arr[i];
      }
    }
    if (!Number.isFinite(mn) || !Number.isFinite(mx)) return [0, 1];
    if (fieldMode === 'p_static' || fieldMode === 'vorticity_y') {
      const absMax = Math.max(Math.abs(mn), Math.abs(mx), 1e-3);
      return [-absMax * 0.5, absMax * 0.5]; // clamp extreme blade spikes for crisp wake contrast
    }
    return [0, Math.max(mx * 0.65, 0.5)];
  }, [slices, fieldMode]);

  const completedFans = activeRun?.results?.fans;
  const rankingData = activeRun?.results?.ranking_and_insights;
  const isBusy = activeRun?.status === 'running' || activeRun?.status === 'pending' || isLaunching;

  // BarChart data for selected metric
  const barChartData = useMemo(() => {
    if (!completedFans) return [];
    return ['fan_a', 'fan_b', 'fan_c'].map((sk) => {
      const f = completedFans[sk];
      const raw = f?.metrics ? (f.metrics as any)[chartMetricKey] : 0;
      return {
        slot: `Fan ${f?.slot || sk}`,
        name: f?.name || sk,
        value: raw !== null && raw !== undefined ? Number(Number(raw).toFixed(4)) : 0,
        color: SLOT_COLORS[sk]
      };
    });
  }, [completedFans, chartMetricKey]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-[#0d1526] to-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-xs font-semibold text-cyan-400 uppercase tracking-wider">
            <Fan className="w-4 h-4 animate-spin" style={{ animationDuration: '6s' }} />
            <span>Aerodynamic Fan Benchmarking Laboratory</span>
          </div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight mt-1">
            Controlled Three-Design CFD Comparison & Multi-Objective Ranking
          </h2>
          <p className="text-xs text-slate-400 mt-1 max-w-3xl">
            Uniformly normalize three 3D rotor designs, run identical GPU-accelerated FluidX3D rotating-boundary simulations, extract velocity, flow rate, pressure, vorticity & time-resolved turbulence metrics, and rank performance objectively.
          </p>
        </div>

        {/* Saved Run Selector */}
        {runs.length > 0 && (
          <div className="flex items-center space-x-2 bg-slate-950/80 p-2.5 rounded-xl border border-slate-800 shrink-0">
            <History className="w-4 h-4 text-cyan-400" />
            <select
              value={activeRun?.id || ''}
              onChange={(e) => {
                fetchAeroRunDetail(e.target.value).then(handleRerunSaved);
              }}
              className="bg-transparent text-xs text-slate-200 focus:outline-none max-w-[240px]"
            >
              {runs.map((r) => (
                <option key={r.id} value={r.id} className="bg-slate-900">
                  {r.name} ({r.status.toUpperCase()} • {r.created_at.slice(11, 19)})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {uploadErr && (
        <div className="p-4 bg-rose-950/50 border border-rose-500/50 rounded-xl text-rose-300 text-xs flex items-center space-x-2.5">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{uploadErr}</span>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 1: FAN MODEL SELECTION (FAN A, FAN B, FAN C)                  */}
      {/* ===================================================================== */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center">
            <Layers className="w-4 h-4 mr-2 text-cyan-400" />
            1. Fan Model Selection & Mesh Validation (STL / OBJ / Implicit SDF)
          </h3>
          <span className="text-[11px] text-slate-400">
            Pre-loaded with 3 watertight SDF rotor geometries • Drag 3D views to inspect
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {(['fan_a', 'fan_b', 'fan_c'] as const).map((sk) => {
            const m = models[sk];
            const val = m?.validation;
            return (
              <div key={sk} className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3 shadow-lg flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className="text-[10px] font-mono font-bold px-2 py-0.5 rounded uppercase"
                        style={{ backgroundColor: `${SLOT_COLORS[sk]}20`, color: SLOT_COLORS[sk], border: `1px solid ${SLOT_COLORS[sk]}50` }}
                      >
                        Candidate {m?.slot || sk.slice(-1).toUpperCase()}
                      </span>
                      <input
                        type="text"
                        value={m?.name || ''}
                        onChange={(e) => {
                          const v = e.target.value;
                          setModels((prev) => ({ ...prev, [sk]: { ...prev[sk], name: v } }));
                        }}
                        className="mt-1.5 w-full bg-transparent text-sm font-bold text-white border-b border-transparent hover:border-slate-700 focus:border-cyan-500 focus:outline-none pb-0.5"
                      />
                    </div>
                    {val && (
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                        val.valid && val.is_watertight
                          ? 'bg-emerald-950/70 text-emerald-400 border border-emerald-500/40'
                          : val.valid
                          ? 'bg-amber-950/70 text-amber-300 border border-amber-500/40'
                          : 'bg-rose-950/70 text-rose-400 border border-rose-500/40'
                      }`}>
                        {val.valid ? (val.is_watertight ? 'WATERTIGHT VALID' : 'VALID (OPEN EDGES)') : 'INVALID'}
                      </span>
                    )}
                  </div>

                  {/* Interactive 3D Canvas Preview */}
                  <MeshPreview3D preview={m?.preview} accentColor={SLOT_COLORS[sk]} height={165} />

                  {/* Geometry & Source Specs */}
                  <div className="bg-slate-950/70 rounded-xl p-3 border border-slate-800/80 text-[11px] space-y-1.5 font-mono">
                    <div className="text-slate-300 font-sans font-medium truncate" title={m?.manufacturer_model}>
                      {m?.manufacturer_model}
                    </div>
                    <div className="text-slate-500 font-sans text-[10px] truncate" title={m?.source_url}>
                      Source: {m?.source_url}
                    </div>
                    <div className="grid grid-cols-2 gap-x-2 gap-y-1 pt-1 border-t border-slate-800/80">
                      <span className="text-slate-400">Outer D:</span>
                      <span className="text-white text-right">{val?.original_diameter_mm ?? '—'} mm</span>
                      <span className="text-slate-400">Hub D:</span>
                      <span className="text-white text-right">{val?.hub_diameter_mm ?? '—'} mm</span>
                      <span className="text-slate-400">Blades:</span>
                      <span className="text-cyan-300 text-right">{val?.blade_count ?? 'Unknown'}</span>
                      <span className="text-slate-400">Height (Z):</span>
                      <span className="text-white text-right">{val?.axial_height_mm ?? '—'} mm</span>
                    </div>
                    <p className="text-[10px] text-slate-400 font-sans pt-1 border-t border-slate-800/60 leading-snug">
                      {m?.blade_geometry}
                    </p>
                  </div>
                </div>

                {/* Upload & Reset Actions */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-800 gap-2">
                  <label className="flex-1 cursor-pointer bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg py-1.5 px-2.5 text-[11px] font-semibold flex items-center justify-center space-x-1.5 transition">
                    <Upload className="w-3.5 h-3.5 text-cyan-400" />
                    <span>{uploadingSlot === sk ? 'Validating...' : 'Import STL / OBJ'}</span>
                    <input
                      type="file"
                      accept=".stl,.obj,.step,.stp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUpload(sk, f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {m?.source_type === 'custom_upload' && (
                    <button
                      onClick={() => handleResetSlot(sk)}
                      className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg border border-slate-700"
                      title="Restore Canonical SDF Model"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ===================================================================== */}
      {/* SECTION 2: GEOMETRY NORMALIZATION & FAIR COMPARISON                   */}
      {/* ===================================================================== */}
      <section className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center">
              <Ruler className="w-4 h-4 mr-2 text-cyan-400" />
              2. Uniform Geometry Normalization Table
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              All candidates are isotropically scaled to a common outer tip diameter while strictly preserving hub-to-tip ratio, blade pitch, and chord proportions.
            </p>
          </div>

          <div className="flex items-center space-x-2 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-700 text-xs font-mono">
            <span className="text-slate-400">Reference Diameter:</span>
            <input
              type="number"
              min={20}
              max={500}
              step={5}
              value={config.ref_diameter_mm}
              onChange={(e) => setConfig({ ...config, ref_diameter_mm: Number(e.target.value) || 100 })}
              className="w-16 bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-cyan-300 font-bold text-right"
            />
            <span className="text-slate-400">mm</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-950/80 text-slate-400 font-mono border-b border-slate-800">
              <tr>
                <th className="py-2.5 px-4">Parameter</th>
                {normTable.map((r) => (
                  <th key={r.slot_key} className="py-2.5 px-4 font-bold text-white">
                    {r.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono">
              <tr>
                <td className="py-2 px-4 font-sans text-slate-400">Original Diameter (Measured)</td>
                {normTable.map((r) => <td key={r.slot_key} className="py-2 px-4 text-slate-200">{r.original_diameter_mm} mm</td>)}
              </tr>
              <tr>
                <td className="py-2 px-4 font-sans text-slate-400">Normalized Diameter</td>
                {normTable.map((r) => <td key={r.slot_key} className="py-2 px-4 text-cyan-300 font-bold">{r.normalized_diameter_mm} mm</td>)}
              </tr>
              <tr>
                <td className="py-2 px-4 font-sans text-slate-400">Uniform Scale Factor</td>
                {normTable.map((r) => <td key={r.slot_key} className="py-2 px-4 text-emerald-400">{r.scale_factor.toFixed(4)}×</td>)}
              </tr>
              <tr>
                <td className="py-2 px-4 font-sans text-slate-400">Normalized Axial Depth</td>
                {normTable.map((r) => <td key={r.slot_key} className="py-2 px-4 text-slate-200">{r.axial_height_normalized_mm} mm</td>)}
              </tr>
              <tr>
                <td className="py-2 px-4 font-sans text-slate-400">Hub-to-Tip Ratio (Preserved)</td>
                {normTable.map((r) => <td key={r.slot_key} className="py-2 px-4 text-slate-200">{r.hub_to_tip_ratio}</td>)}
              </tr>
              <tr>
                <td className="py-2 px-4 font-sans text-slate-400">Blade / Vane Count</td>
                {normTable.map((r) => <td key={r.slot_key} className="py-2 px-4 text-white font-bold">{r.blade_count ?? 'N/A'}</td>)}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* SECTION 3: CONTROLLED SIMULATION CONFIGURATION & LAUNCH               */}
      {/* ===================================================================== */}
      <section className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-5 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center">
              <Sliders className="w-4 h-4 mr-2 text-cyan-400" />
              3. Controlled Experiment Operating & Solver Conditions
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Identical domain geometry, boundary conditions, fluid properties, grid resolution, and measurement planes applied across all three candidates.
            </p>
          </div>

          {/* Mode A vs Mode B Switcher */}
          <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setConfig({ ...config, comparison_mode: 'same_rpm' })}
              className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                config.comparison_mode === 'same_rpm'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Mode A: Same RPM
            </button>
            <button
              type="button"
              onClick={() => setConfig({ ...config, comparison_mode: 'same_tip_speed' })}
              className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                config.comparison_mode === 'same_tip_speed'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Mode B: Same Tip Speed
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <label className="text-slate-400 block mb-1">Experiment Title</label>
            <input
              type="text"
              value={config.name}
              onChange={(e) => setConfig({ ...config, name: e.target.value })}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
            />
          </div>

          {config.comparison_mode === 'same_rpm' ? (
            <div>
              <label className="text-slate-400 block mb-1">
                Rotational Speed (RPM) <span className="text-cyan-400 font-mono">v_tip = {computedTipSpeed.toFixed(2)} m/s</span>
              </label>
              <input
                type="number"
                min={200}
                max={20000}
                step={100}
                value={config.rpm}
                onChange={(e) => setConfig({ ...config, rpm: Number(e.target.value) || 3000 })}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-cyan-300 font-mono font-bold"
              />
            </div>
          ) : (
            <div>
              <label className="text-slate-400 block mb-1">
                Target Tip Speed (m/s) <span className="text-cyan-400 font-mono">{Math.round(computedRpm)} RPM</span>
              </label>
              <input
                type="number"
                min={1}
                max={100}
                step={0.5}
                value={config.target_tip_speed_ms}
                onChange={(e) => setConfig({ ...config, target_tip_speed_ms: Number(e.target.value) || 15.7 })}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-cyan-300 font-mono font-bold"
              />
            </div>
          )}

          <div>
            <label className="text-slate-400 block mb-1">Inlet Axial Velocity (m/s)</label>
            <input
              type="number"
              min={0}
              max={30}
              step={0.25}
              value={config.inlet_velocity_ms}
              onChange={(e) => setConfig({ ...config, inlet_velocity_ms: Number(e.target.value) || 0 })}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
            />
          </div>

          <div>
            <label className="text-slate-400 block mb-1">Outlet Gauge Pressure (Pa)</label>
            <input
              type="number"
              min={-1000}
              max={1000}
              step={1}
              value={config.outlet_pressure_pa}
              onChange={(e) => setConfig({ ...config, outlet_pressure_pa: Number(e.target.value) || 0 })}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
            />
          </div>

          <div>
            <label className="text-slate-400 block mb-1">Fluid Density ρ (kg/m³)</label>
            <input
              type="number"
              step={0.01}
              value={config.fluid_density}
              onChange={(e) => setConfig({ ...config, fluid_density: Number(e.target.value) || 1.225 })}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
            />
          </div>

          <div>
            <label className="text-slate-400 block mb-1">Kinematic Viscosity ν (m²/s)</label>
            <input
              type="number"
              step="any"
              value={config.kinematic_viscosity}
              onChange={(e) => setConfig({ ...config, kinematic_viscosity: Number(e.target.value) || 1.48e-5 })}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
            />
          </div>

          <div>
            <label className="text-slate-400 block mb-1">Grid Resolution Budget (VRAM MB)</label>
            <select
              value={config.vram_mb}
              onChange={(e) => setConfig({ ...config, vram_mb: Number(e.target.value) })}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
            >
              <option value={80}>80 MB (~102×102×119 • 1.24M cells)</option>
              <option value={110}>110 MB (~114×114×133 • 1.73M cells)</option>
              <option value={180}>180 MB (~134×134×156 • 2.80M cells)</option>
              <option value={300}>300 MB (~158×158×185 • 4.62M cells)</option>
            </select>
          </div>

          <div>
            <label className="text-slate-400 block mb-1">Time Steps / Iterations</label>
            <input
              type="number"
              min={200}
              max={5000}
              step={100}
              value={config.timesteps}
              onChange={(e) => setConfig({ ...config, timesteps: Number(e.target.value) || 800 })}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-800 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center space-x-2">
              <span className="text-slate-400">OpenCL Device:</span>
              <select
                value={config.device_id}
                onChange={(e) => setConfig({ ...config, device_id: Number(e.target.value) })}
                className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-white"
              >
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    Device {d.id}: {d.name}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center space-x-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={config.shroud_enabled}
                onChange={(e) => setConfig({ ...config, shroud_enabled: e.target.checked })}
                className="rounded bg-slate-950 border-slate-700 text-cyan-500"
              />
              <span>Enclose Tip Shroud (r = 1.04R)</span>
            </label>

            <span className="text-[11px] font-mono text-slate-400 bg-slate-950 px-2.5 py-1 rounded border border-slate-800">
              Precision: FP16S (compile-time defines.hpp)
            </span>
          </div>

          <button
            onClick={handleStartBenchmark}
            disabled={isBusy}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 text-white font-bold text-xs flex items-center space-x-2 shadow-lg shadow-cyan-500/20 transition"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{isBusy ? 'Running 3-Fan GPU Benchmark...' : 'Run Controlled 3-Fan Benchmark'}</span>
          </button>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* SECTION 4: EXECUTION STATUS & LIVE SOLVER LOGS                        */}
      {/* ===================================================================== */}
      {activeRun && (
        <section className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-3 shadow-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <Terminal className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                4. CFD Solver Execution ({activeRun.id})
              </h3>
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                activeRun.status === 'completed'
                  ? 'bg-emerald-950/80 text-emerald-400 border-emerald-500/40'
                  : activeRun.status === 'failed'
                  ? 'bg-rose-950/80 text-rose-400 border-rose-500/40'
                  : 'bg-cyan-950/80 text-cyan-300 border-cyan-500/40 animate-pulse'
              }`}>
                {activeRun.status.toUpperCase()} • {activeRun.completed_fans}/3 Fans
              </span>
            </div>
            <span className="text-xs font-mono text-slate-400">{activeRun.current_stage}</span>
          </div>

          {activeRun.error_message && (
            <div className="p-3 bg-rose-950/60 border border-rose-500/50 rounded-xl text-rose-200 text-xs font-mono">
              {activeRun.error_message}
            </div>
          )}

          <div
            ref={terminalRef}
            className="bg-[#060911] border border-slate-800 rounded-xl p-3 font-mono text-[11px] text-slate-400 h-40 overflow-y-auto whitespace-pre-wrap"
          >
            {activeRun.log_tail || 'Awaiting FluidX3D OpenCL stream...'}
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* SECTION 5: AERODYNAMIC PERFORMANCE & MATCHED-SCALE CONTOUR VISUALS    */}
      {/* ===================================================================== */}
      {completedFans && (
        <div className="space-y-8">
          {/* Matched-Scale Flow Field Contours */}
          <section className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                  5A. Side-by-Side Flow Field Contours & Streamlines (Identical Color Scale)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Mid-plane XZ cross-section extracted directly from FluidX3D GPU lattice arrays (u, rho, flags). Scale range: [{globalMin.toFixed(2)}, {globalMax.toFixed(2)}].
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                {(['speed', 'p_static', 'vorticity_y'] as const).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => setFieldMode(mode)}
                    className={`px-3 py-1.5 rounded-lg font-semibold border transition ${
                      fieldMode === mode
                        ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                        : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                    }`}
                  >
                    {mode === 'speed' ? 'Velocity |u| (m/s)' : mode === 'p_static' ? 'Static Pressure (Pa)' : 'Vorticity ω_y (1/s)'}
                  </button>
                ))}
                <label className="flex items-center space-x-1.5 bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800 cursor-pointer text-slate-300">
                  <input
                    type="checkbox"
                    checked={showStreamlines}
                    onChange={(e) => setShowStreamlines(e.target.checked)}
                    className="rounded bg-slate-900 border-slate-700 text-cyan-400"
                  />
                  <span>Streamlines</span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(['fan_a', 'fan_b', 'fan_c'] as const).map((sk) => (
                <ContourCanvas
                  key={sk}
                  slice={slices[sk]}
                  fieldMode={fieldMode}
                  showStreamlines={showStreamlines}
                  globalMin={globalMin}
                  globalMax={globalMax}
                  title={completedFans[sk]?.name || sk}
                />
              ))}
            </div>
          </section>

          {/* Quantitative Aerodynamic Metrics Matrix & Bar Chart */}
          <section className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-5 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center">
                <BarChart3 className="w-4 h-4 mr-2 text-cyan-400" />
                5B. Extracted Aerodynamic Performance Indicators
              </h3>
              <div className="flex items-center space-x-2 text-xs">
                <span className="text-slate-400">Chart Metric:</span>
                <select
                  value={chartMetricKey}
                  onChange={(e) => setChartMetricKey(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-cyan-300 font-semibold"
                >
                  {COMPARE_METRICS.map((m) => (
                    <option key={m.key} value={m.key}>{m.label}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Interactive Chart + Summary Table Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={barChartData} margin={{ top: 15, right: 15, left: 0, bottom: 15 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="slot" stroke="#94a3af" tick={{ fontSize: 11 }} />
                    <YAxis stroke="#94a3af" tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px', fontSize: '12px' }}
                    />
                    <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                      {barChartData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="lg:col-span-2 overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-950 text-slate-400 font-mono border-b border-slate-800">
                    <tr>
                      <th className="py-2 px-3">Aerodynamic Metric</th>
                      <th className="py-2 px-3">Provenance</th>
                      {(['fan_a', 'fan_b', 'fan_c'] as const).map((sk) => (
                        <th key={sk} className="py-2 px-3 font-bold" style={{ color: SLOT_COLORS[sk] }}>
                          Fan {completedFans[sk]?.slot}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono">
                    <tr>
                      <td className="py-2 px-3 font-sans text-slate-300">Volumetric Airflow (CFM / m³/s)</td>
                      <td className="py-2 px-3 text-[10px] text-emerald-400">MEASURED</td>
                      {(['fan_a', 'fan_b', 'fan_c'] as const).map((sk) => {
                        const m = completedFans[sk].metrics;
                        return <td key={sk} className="py-2 px-3 text-white font-bold">{m.volumetric_flow_cfm.toFixed(2)} CFM</td>;
                      })}
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-sans text-slate-300">Total Pressure Rise ΔP_total (Pa)</td>
                      <td className="py-2 px-3 text-[10px] text-emerald-400">MEASURED</td>
                      {(['fan_a', 'fan_b', 'fan_c'] as const).map((sk) => (
                        <td key={sk} className="py-2 px-3 text-cyan-300 font-bold">{completedFans[sk].metrics.total_pressure_rise_pa.toFixed(2)} Pa</td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-sans text-slate-300">Static Pressure Rise ΔP_static (Pa)</td>
                      <td className="py-2 px-3 text-[10px] text-emerald-400">MEASURED</td>
                      {(['fan_a', 'fan_b', 'fan_c'] as const).map((sk) => (
                        <td key={sk} className="py-2 px-3 text-slate-200">{completedFans[sk].metrics.static_pressure_rise_pa.toFixed(2)} Pa</td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-sans text-slate-300">Mean Axial Velocity (m/s)</td>
                      <td className="py-2 px-3 text-[10px] text-emerald-400">MEASURED</td>
                      {(['fan_a', 'fan_b', 'fan_c'] as const).map((sk) => (
                        <td key={sk} className="py-2 px-3 text-slate-200">{completedFans[sk].metrics.mean_axial_velocity_ms.toFixed(3)} m/s</td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-sans text-slate-300">Spatial Velocity Uniformity (0–1)</td>
                      <td className="py-2 px-3 text-[10px] text-cyan-400">CALCULATED</td>
                      {(['fan_a', 'fan_b', 'fan_c'] as const).map((sk) => (
                        <td key={sk} className="py-2 px-3 text-slate-200">{completedFans[sk].metrics.velocity_uniformity.toFixed(3)}</td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-sans text-slate-300">Time-Resolved Turbulence Intensity (%)</td>
                      <td className="py-2 px-3 text-[10px] text-emerald-400">MEASURED</td>
                      {(['fan_a', 'fan_b', 'fan_c'] as const).map((sk) => {
                        const ti = completedFans[sk].metrics.turbulence_intensity_pct;
                        return <td key={sk} className="py-2 px-3 text-amber-300">{ti >= 0 ? `${ti.toFixed(2)}%` : 'Unavailable'}</td>;
                      })}
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-sans text-slate-300">Mean Wake Vorticity (1/s)</td>
                      <td className="py-2 px-3 text-[10px] text-cyan-400">CALCULATED</td>
                      {(['fan_a', 'fan_b', 'fan_c'] as const).map((sk) => (
                        <td key={sk} className="py-2 px-3 text-slate-200">{completedFans[sk].metrics.mean_vorticity_s.toFixed(1)} s⁻¹</td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-sans text-slate-300">Aerodynamic Fluid Power Q·ΔP (W)</td>
                      <td className="py-2 px-3 text-[10px] text-cyan-400">CALCULATED</td>
                      {(['fan_a', 'fan_b', 'fan_c'] as const).map((sk) => (
                        <td key={sk} className="py-2 px-3 text-emerald-300">{completedFans[sk].metrics.air_power_w.toFixed(4)} W</td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-sans text-slate-400">Shaft Torque / Power / Efficiency η</td>
                      <td className="py-2 px-3 text-[10px] text-rose-400">UNAVAILABLE</td>
                      {(['fan_a', 'fan_b', 'fan_c'] as const).map((sk) => (
                        <td key={sk} className="py-2 px-3 text-slate-500 italic">Unavailable</td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Scientific Limitation Disclosure */}
            <div className="bg-amber-950/20 border border-amber-500/30 rounded-xl p-3.5 text-xs text-amber-200/90 flex items-start space-x-2.5">
              <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-amber-300">Unsupported Metric Notice:</span>{' '}
                {completedFans.fan_a?.metrics.efficiency_unavailable_reason ||
                  'FluidX3D stock update_force_field() omits surface-only moving-wall Ladd momentum-exchange (-6*w_i*(c_i·u_w)); torque, shaft power, and fan efficiency η are explicitly marked UNAVAILABLE and excluded from ranking rather than approximated.'}
              </div>
            </div>
          </section>

          {/* ===================================================================== */}
          {/* SECTION 6 & 7: RANKING ENGINE (A & B), INSIGHTS & EXPORT              */}
          {/* ===================================================================== */}
          {rankingData && (
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Ranking B: Multi-Objective Weighted Ranking */}
              <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center">
                    <Award className="w-4 h-4 mr-2 text-amber-400" />
                    6. Multi-Objective Comparative Ranking
                  </h3>
                  <button
                    onClick={handleRecomputeRanking}
                    className="px-3 py-1 rounded-lg bg-cyan-950 hover:bg-cyan-900 text-cyan-300 border border-cyan-500/40 text-[11px] font-semibold"
                  >
                    Recalculate Weights
                  </button>
                </div>

                {/* Weight Sliders */}
                <div className="grid grid-cols-2 gap-3 text-xs bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                  {[
                    { key: 'volumetric_flow_cfm', label: 'Airflow Weight (%)' },
                    { key: 'total_pressure_rise_pa', label: 'Pressure Rise Weight (%)' },
                    { key: 'velocity_uniformity', label: 'Uniformity Weight (%)' },
                    { key: 'turbulence_intensity_pct', label: 'Low Turbulence Weight (%)' }
                  ].map((w) => (
                    <div key={w.key} className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-400">{w.label}</span>
                        <span className="text-cyan-300 font-mono font-bold">{weights[w.key]}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={weights[w.key] ?? 0}
                        onChange={(e) => setWeights({ ...weights, [w.key]: Number(e.target.value) })}
                        className="w-full accent-cyan-400 cursor-pointer"
                      />
                    </div>
                  ))}
                </div>

                {/* Ranked Leaderboard */}
                <div className="space-y-2.5">
                  {rankingData.multi_objective_ranking.ranking.map((item) => (
                    <div
                      key={item.slot_key}
                      className={`p-3.5 rounded-xl border flex items-center justify-between ${
                        item.rank === 1
                          ? 'bg-emerald-950/30 border-emerald-500/50'
                          : 'bg-slate-950/60 border-slate-800'
                      }`}
                    >
                      <div className="flex items-center space-x-3">
                        <span className={`w-7 h-7 rounded-full flex items-center justify-center font-mono font-black text-xs ${
                          item.rank === 1 ? 'bg-emerald-500 text-black' : 'bg-slate-800 text-slate-300'
                        }`}>
                          #{item.rank}
                        </span>
                        <div>
                          <div className="text-sm font-bold text-white">{item.name}</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            Normalized Scores: Flow {item.metric_scores.volumetric_flow_cfm ?? '—'} | Pressure {item.metric_scores.total_pressure_rise_pa ?? '—'} | Uniformity {item.metric_scores.velocity_uniformity ?? '—'}
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono">
                        <div className="text-lg font-extrabold text-cyan-300">{item.composite_score}</div>
                        <div className="text-[10px] text-slate-500">/ 100.0</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Section 7: Experimental Insights & Export */}
              <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl flex flex-col justify-between">
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center">
                      <FileText className="w-4 h-4 mr-2 text-emerald-400" />
                      7. Experimental Research Insights
                    </h3>
                    <span className="text-[11px] font-mono text-slate-400">
                      {activeRun.results.comparison_mode === 'same_rpm' ? 'Same RPM' : 'Same Tip Speed'} ({activeRun.results.rpm_magnitude} RPM)
                    </span>
                  </div>

                  <ul className="space-y-2.5 text-xs text-slate-300">
                    {rankingData.insights.map((line, i) => (
                      <li key={i} className="flex items-start space-x-2 bg-slate-950/60 p-2.5 rounded-lg border border-slate-800/80">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Export Bar */}
                <div className="pt-3 border-t border-slate-800 flex flex-wrap gap-2.5">
                  <a
                    href={getAeroExportCsvUrl(activeRun.id)}
                    download
                    className="flex-1 py-2 px-3 bg-slate-800 hover:bg-slate-700 text-cyan-300 rounded-xl text-xs font-semibold border border-slate-700 flex items-center justify-center space-x-1.5 transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export CSV Performance</span>
                  </a>
                  <button
                    onClick={() => {
                      const blob = new Blob([JSON.stringify(activeRun, null, 2)], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `${activeRun.id}_report.json`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="flex-1 py-2 px-3 bg-slate-800 hover:bg-slate-700 text-emerald-300 rounded-xl text-xs font-semibold border border-slate-700 flex items-center justify-center space-x-1.5 transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export JSON Report</span>
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
