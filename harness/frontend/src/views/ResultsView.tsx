import React, { useEffect, useState, useRef } from 'react';
import {
  Image as ImageIcon,
  Film,
  Download,
  Clock,
  Zap,
  Layers,
  Cpu,
  BarChart2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Play,
  Pause,
  RotateCcw,
  ExternalLink,
  FileText
} from 'lucide-react';
import { fetchExperiment, fetchExperiments } from '../api';
import { Experiment } from '../types';

interface ResultsViewProps {
  initialExpId: string | null;
  onSelectExpId: (id: string) => void;
}

export const ResultsView: React.FC<ResultsViewProps> = ({
  initialExpId,
  onSelectExpId
}) => {
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [selectedExp, setSelectedExp] = useState<Experiment | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [currentFrameIndex, setCurrentFrameIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(50); // ms per frame

  useEffect(() => {
    loadExperiments();
  }, []);

  // Frame Auto-Play Effect
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    if (isPlaying && selectedExp) {
      const pngCount = (selectedExp.output_files || []).filter(f => f.startsWith('frames/') && f.endsWith('.png')).length;
      if (pngCount > 1) {
        timer = setInterval(() => {
          setCurrentFrameIndex(prev => (prev + 1 >= pngCount ? 0 : prev + 1));
        }, playbackSpeed);
      }
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isPlaying, selectedExp, playbackSpeed]);

  const loadExperiments = async () => {
    try {
      setLoading(true);
      const list = await fetchExperiments();
      setExperiments(list);

      const targetId = initialExpId || (list.length > 0 ? list[0].id : null);
      if (targetId) {
        const fullExp = await fetchExperiment(targetId);
        setSelectedExp(fullExp);
      }
    } catch (err) {
      console.error('Failed to load experiments', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectExperiment = async (expId: string) => {
    onSelectExpId(expId);
    try {
      const fullExp = await fetchExperiment(expId);
      setSelectedExp(fullExp);
      setCurrentFrameIndex(0);
    } catch (err) {
      console.error('Failed to load experiment', err);
    }
  };

  if (loading && !selectedExp) {
    return (
      <div className="max-w-4xl mx-auto py-16 text-center text-gray-500">
        Loading experiment results...
      </div>
    );
  }

  if (!selectedExp) {
    return (
      <div className="max-w-4xl mx-auto py-16 text-center">
        <ImageIcon className="w-12 h-12 mx-auto text-gray-600 mb-3" />
        <h3 className="text-base font-bold text-gray-300">No Experiment Results Available</h3>
        <p className="text-xs text-gray-500 mt-1">
          Run a simulation to generate flow visualizations, velocity contours, and performance metrics.
        </p>
      </div>
    );
  }

  const pngFrames = selectedExp.output_files.filter(f => f.endsWith('.png'));
  const hasGif = selectedExp.output_files.some(f => f.endsWith('.gif'));
  const gifUrl = `/api/experiments/${selectedExp.id}/files/animation.gif`;
  const currentFrameUrl = pngFrames.length > 0
    ? `/api/experiments/${selectedExp.id}/files/${pngFrames[currentFrameIndex]}`
    : null;

  const timings = selectedExp.timings || {};
  const metrics = selectedExp.metrics || {};
  const params = selectedExp.parameters || {};

  const computeTime = Number(timings.compute_time_s || 0);
  const initTime = Number(timings.init_time_s || 0);
  const exportTime = Number(timings.export_time_s || 0);
  const totalTime = Number(timings.total_time_s || (computeTime + initTime + exportTime));

  const computePercent = totalTime > 0 ? ((computeTime / totalTime) * 100).toFixed(1) : '0';
  const initPercent = totalTime > 0 ? ((initTime / totalTime) * 100).toFixed(1) : '0';
  const exportPercent = totalTime > 0 ? ((exportTime / totalTime) * 100).toFixed(1) : '0';

  return (
    <div className="max-w-6xl mx-auto py-6 px-4 space-y-6">
      {/* Top Selector Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-gray-800 gap-3">
        <div>
          <span className="text-xs font-semibold text-cyan-400 uppercase tracking-wider">Simulation Visualization</span>
          <h2 className="text-xl font-bold text-white flex items-center mt-0.5">
            {selectedExp.name}
          </h2>
          <span className="text-xs text-gray-500 font-mono">ID: {selectedExp.id} • {selectedExp.created_at}</span>
        </div>

        {/* Experiment Switcher Dropdown */}
        <div className="flex items-center space-x-2">
          <span className="text-xs text-gray-400">Select Run:</span>
          <select
            value={selectedExp.id}
            onChange={(e) => handleSelectExperiment(e.target.value)}
            className="bg-gray-900 border border-gray-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500 max-w-xs"
          >
            {experiments.map(e => (
              <option key={e.id} value={e.id}>
                {e.name} ({e.id.slice(-6)})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Grid: Visual Viewer (Left) & Metrics (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Flow Visualization Viewers */}
        <div className="lg:col-span-2 space-y-6">
          {/* Animated Flow Preview Card */}
          <div className="bg-gray-900/60 rounded-xl border border-gray-800 overflow-hidden shadow-xl">
            <div className="bg-gray-950 px-4 py-2.5 border-b border-gray-800 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Film className="w-4 h-4 text-cyan-400" />
                <span className="text-xs font-bold text-gray-300">Fan Wake Flow Animation (GIF)</span>
              </div>
              {hasGif && (
                <a
                  href={gifUrl}
                  download={`fan_${selectedExp.id}.gif`}
                  className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center space-x-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download GIF</span>
                </a>
              )}
            </div>

            <div className="p-4 bg-[#090d16] flex items-center justify-center min-h-[340px]">
              {hasGif ? (
                <img
                  src={gifUrl}
                  alt="Fan simulation wake animation"
                  className="rounded-lg max-h-[420px] object-contain shadow-2xl border border-gray-800"
                />
              ) : (
                <div className="text-center text-gray-500 text-xs">
                  No animated GIF generated for this run. Enable frame export in config.
                </div>
              )}
            </div>

            <div className="px-4 py-2 bg-gray-950/80 border-t border-gray-800/80 text-[11px] text-gray-400 flex items-center justify-between">
              <span>Velocity magnitude & Q-criterion vortex shedding behind rotating fan blades.</span>
              <span className="font-mono text-cyan-400">{pngFrames.length} frames captured</span>
            </div>
          </div>

          {/* Full-Fidelity Frame-by-Frame Scrubber & Video Player */}
          {pngFrames.length > 0 && currentFrameUrl && (
            <div className="bg-gray-900/60 rounded-xl border border-gray-800 p-4 space-y-4 shadow-xl">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-gray-800 pb-3">
                <div className="flex items-center space-x-2">
                  <ImageIcon className="w-4 h-4 text-cyan-400" />
                  <span className="text-xs font-bold text-gray-200">
                    High-Res Frame Scrubber & Player ({currentFrameIndex + 1} of {pngFrames.length} captured frames)
                  </span>
                </div>

                <div className="flex items-center space-x-3">
                  {/* Speed Selector */}
                  <div className="flex items-center space-x-1 bg-gray-950 px-2 py-1 rounded border border-gray-800 text-[10px] font-mono">
                    <span className="text-gray-500 mr-1">Speed:</span>
                    {[
                      { label: '0.5x', ms: 100 },
                      { label: '1x', ms: 50 },
                      { label: '2x', ms: 25 },
                      { label: '4x', ms: 12 },
                    ].map(s => (
                      <button
                        key={s.label}
                        type="button"
                        onClick={() => setPlaybackSpeed(s.ms)}
                        className={`px-1.5 py-0.5 rounded ${
                          playbackSpeed === s.ms
                            ? 'bg-cyan-500/30 text-cyan-300 font-bold'
                            : 'text-gray-400 hover:text-white'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>

                  {/* Download current frame */}
                  <a
                    href={currentFrameUrl}
                    download={pngFrames[currentFrameIndex]}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-cyan-400 hover:text-cyan-300 flex items-center space-x-1 bg-gray-800 hover:bg-gray-700 px-2.5 py-1 rounded border border-gray-700"
                  >
                    <Download className="w-3 h-3" />
                    <span>Download Frame</span>
                  </a>
                </div>
              </div>

              {/* High-Resolution Frame Display Container */}
              <div className="bg-[#05070d] p-3 rounded-lg border border-gray-800/80 flex justify-center items-center overflow-hidden">
                <img
                  src={currentFrameUrl}
                  alt={`High-res frame ${currentFrameIndex}`}
                  className="rounded max-h-[480px] w-full object-contain shadow-2xl"
                />
              </div>

              {/* Playback Controls & Scrubber Slider */}
              <div className="space-y-2 pt-1">
                {/* Transport Buttons */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    {/* First frame */}
                    <button
                      type="button"
                      disabled={currentFrameIndex === 0}
                      onClick={() => setCurrentFrameIndex(0)}
                      title="First frame"
                      className="p-1.5 rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-30 text-gray-300"
                    >
                      <ChevronsLeft className="w-4 h-4" />
                    </button>

                    {/* Previous frame */}
                    <button
                      type="button"
                      disabled={currentFrameIndex === 0}
                      onClick={() => setCurrentFrameIndex(prev => Math.max(0, prev - 1))}
                      title="Previous frame"
                      className="p-1.5 rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-30 text-gray-300"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>

                    {/* Play / Pause Toggle */}
                    <button
                      type="button"
                      onClick={() => setIsPlaying(prev => !prev)}
                      title={isPlaying ? 'Pause' : 'Play all frames'}
                      className={`flex items-center space-x-1.5 px-3 py-1.5 rounded text-xs font-bold transition-all ${
                        isPlaying
                          ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                          : 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 hover:bg-cyan-500/30'
                      }`}
                    >
                      {isPlaying ? (
                        <>
                          <Pause className="w-3.5 h-3.5 fill-current" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Play</span>
                        </>
                      )}
                    </button>

                    {/* Next frame */}
                    <button
                      type="button"
                      disabled={currentFrameIndex === pngFrames.length - 1}
                      onClick={() => setCurrentFrameIndex(prev => Math.min(pngFrames.length - 1, prev + 1))}
                      title="Next frame"
                      className="p-1.5 rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-30 text-gray-300"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>

                    {/* Last frame */}
                    <button
                      type="button"
                      disabled={currentFrameIndex === pngFrames.length - 1}
                      onClick={() => setCurrentFrameIndex(pngFrames.length - 1)}
                      title="Last frame"
                      className="p-1.5 rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-30 text-gray-300"
                    >
                      <ChevronsRight className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Frame Progress Indicator */}
                  <div className="text-[11px] font-mono text-cyan-400 font-bold bg-gray-950 px-2.5 py-1 rounded border border-gray-800">
                    Frame {currentFrameIndex + 1} / {pngFrames.length} ({Math.round(((currentFrameIndex + 1) / pngFrames.length) * 100)}%)
                  </div>
                </div>

                {/* Scrubber Range Slider (100% of frames accessible) */}
                <input
                  type="range"
                  min={0}
                  max={pngFrames.length - 1}
                  value={currentFrameIndex}
                  onChange={(e) => {
                    setIsPlaying(false);
                    setCurrentFrameIndex(parseInt(e.target.value));
                  }}
                  className="w-full accent-cyan-400 cursor-pointer h-2 bg-gray-800 rounded-lg"
                />

                <div className="flex justify-between text-[10px] font-mono text-gray-500 pt-0.5">
                  <span>Start (t = 0)</span>
                  <span className="text-gray-400">{pngFrames[currentFrameIndex]}</span>
                  <span>End ({pngFrames.length} frames)</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Performance & Timings Breakdown */}
        <div className="space-y-6">
          {/* Headline Performance Numbers */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-gray-900/60 p-4 rounded-xl border border-gray-800">
              <span className="text-[11px] text-gray-400 font-medium">Throughput</span>
              <div className="text-xl font-bold font-mono text-cyan-400 mt-1">
                {metrics.mlups_avg ? `${metrics.mlups_avg.toFixed(1)}` : 'N/A'}
              </div>
              <span className="text-[10px] text-gray-500">MLUPs/s (Million LBM updates)</span>
            </div>

            <div className="bg-gray-900/60 p-4 rounded-xl border border-gray-800">
              <span className="text-[11px] text-gray-400 font-medium">Compute Time</span>
              <div className="text-xl font-bold font-mono text-emerald-400 mt-1">
                {computeTime ? `${computeTime.toFixed(3)}s` : 'N/A'}
              </div>
              <span className="text-[10px] text-gray-500">Pure GPU Kernel Duration</span>
            </div>
          </div>

          {/* Isolated Timings Breakdown Card */}
          <div className="bg-gray-900/60 p-5 rounded-xl border border-gray-800 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-gray-300 uppercase tracking-wider flex items-center">
                <Clock className="w-4 h-4 mr-2 text-cyan-400" />
                Decoupled Timing Profile
              </h3>
              <span className="text-xs font-mono text-gray-400">Total: {totalTime.toFixed(3)}s</span>
            </div>

            {/* Timing Stack Bar */}
            <div className="h-4 w-full bg-gray-950 rounded-full overflow-hidden flex border border-gray-800">
              <div
                style={{ width: `${initPercent}%` }}
                className="bg-amber-500 hover:opacity-80 transition"
                title={`Init: ${initTime.toFixed(3)}s (${initPercent}%)`}
              />
              <div
                style={{ width: `${computePercent}%` }}
                className="bg-cyan-500 hover:opacity-80 transition"
                title={`Compute: ${computeTime.toFixed(3)}s (${computePercent}%)`}
              />
              <div
                style={{ width: `${exportPercent}%` }}
                className="bg-purple-500 hover:opacity-80 transition"
                title={`Export: ${exportTime.toFixed(3)}s (${exportPercent}%)`}
              />
            </div>

            <div className="space-y-2 text-xs font-mono">
              <div className="flex justify-between items-center py-1 border-b border-gray-800">
                <span className="flex items-center text-amber-400">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500 mr-2" />
                  Initialization (T_init):
                </span>
                <span className="text-gray-300">{initTime.toFixed(4)}s ({initPercent}%)</span>
              </div>

              <div className="flex justify-between items-center py-1 border-b border-gray-800">
                <span className="flex items-center text-cyan-400 font-bold">
                  <span className="w-2.5 h-2.5 rounded-full bg-cyan-500 mr-2" />
                  Simulation Compute (T_comp):
                </span>
                <span className="text-white font-bold">{computeTime.toFixed(4)}s ({computePercent}%)</span>
              </div>

              <div className="flex justify-between items-center py-1 border-b border-gray-800">
                <span className="flex items-center text-purple-400">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-500 mr-2" />
                  Frame Export (T_export):
                </span>
                <span className="text-gray-300">{exportTime.toFixed(4)}s ({exportPercent}%)</span>
              </div>
            </div>

            <p className="text-[11px] text-gray-500">
              * Note for PAGP analysis: Isolated T_comp is strictly used for throughput and speedup calculation to prevent I/O disk skew.
            </p>
          </div>

          {/* Simulation Physics & Lattice Parameters */}
          <div className="bg-gray-900/60 p-5 rounded-xl border border-gray-800 space-y-3">
            <h3 className="text-xs font-bold text-gray-300 uppercase tracking-wider flex items-center">
              <Layers className="w-4 h-4 mr-2 text-cyan-400" />
              Lattice & Physical Parameters
            </h3>

            <div className="space-y-2 text-xs font-mono">
              <div className="flex justify-between py-1 border-b border-gray-800">
                <span className="text-gray-400">Domain Grid ($N_x, N_y, N_z$):</span>
                <span className="text-gray-200">
                  {metrics.nx || '?' } × {metrics.ny || '?' } × {metrics.nz || '?' }
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-800">
                <span className="text-gray-400">Total Lattice Cells:</span>
                <span className="text-cyan-400 font-bold">
                  {metrics.lattice_cells ? metrics.lattice_cells.toLocaleString() : 'N/A'}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-800">
                <span className="text-gray-400">Inflow Velocity ($u$):</span>
                <span className="text-gray-200">{params.velocity || metrics.velocity_u}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-800">
                <span className="text-gray-400">Reynolds Number ($Re$):</span>
                <span className="text-gray-200">{params.reynolds_number || metrics.reynolds_number}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-800">
                <span className="text-gray-400">Relaxation Time ($\tau$):</span>
                <span className="text-emerald-400">{metrics.relaxation_time_tau ? metrics.relaxation_time_tau.toFixed(5) : 'N/A'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-800">
                <span className="text-gray-400">Mach Number ($Ma$):</span>
                <span className="text-gray-200">{metrics.mach_number ? metrics.mach_number.toFixed(4) : 'N/A'}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-gray-400">Est. Memory Bandwidth:</span>
                <span className="text-cyan-400">{metrics.estimated_bandwidth_gbs ? `${metrics.estimated_bandwidth_gbs.toFixed(1)} GB/s` : 'N/A'}</span>
              </div>
            </div>
          </div>

          {/* Export Files Buttons */}
          <div className="bg-gray-900/60 p-4 rounded-xl border border-gray-800 space-y-2">
            <span className="text-xs font-semibold text-gray-300 block mb-2">Export Data Files</span>
            <div className="grid grid-cols-2 gap-2">
              <a
                href={`/api/experiments/${selectedExp.id}/files/metrics.json`}
                download={`metrics_${selectedExp.id}.json`}
                className="py-2 px-3 bg-gray-800 hover:bg-gray-700 rounded-lg text-xs font-medium text-cyan-300 flex items-center justify-center space-x-1.5 transition"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>metrics.json</span>
              </a>
              <a
                href={`/api/experiments/${selectedExp.id}/files/metrics.csv`}
                download={`metrics_${selectedExp.id}.csv`}
                className="py-2 px-3 bg-gray-800 hover:bg-gray-700 rounded-lg text-xs font-medium text-cyan-300 flex items-center justify-center space-x-1.5 transition"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>metrics.csv</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
