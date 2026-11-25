import React, { useEffect, useRef, useState } from 'react';
import {
  Terminal,
  CheckCircle2,
  AlertCircle,
  Cpu,
  Layers,
  ArrowRight,
  Copy,
  Check,
  Hammer,
  Play,
  Wind
} from 'lucide-react';
import { fetchExperimentStatus, fetchExperiment } from '../api';
import { Experiment } from '../types';

interface ExecutionViewProps {
  activeExpId: string | null;
  onViewResults: (expId: string) => void;
  onViewPerformance: () => void;
  onExperimentComplete?: () => void;
}

export const ExecutionView: React.FC<ExecutionViewProps> = ({
  activeExpId,
  onViewResults,
  onViewPerformance,
  onExperimentComplete
}) => {
  const [status, setStatus] = useState<string>('idle');
  const [logs, setLogs] = useState<string[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [autoScroll, setAutoScroll] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);
  const [expDetails, setExpDetails] = useState<Experiment | null>(null);
  const terminalRef = useRef<HTMLDivElement>(null);

  // Fetch experiment metadata once ID is known
  useEffect(() => {
    if (!activeExpId) {
      setExpDetails(null);
      return;
    }
    fetchExperiment(activeExpId)
      .then(data => setExpDetails(data))
      .catch(err => console.error('Failed to load experiment details', err));
  }, [activeExpId]);

  // Polling loop for execution status and stdout stream
  useEffect(() => {
    if (!activeExpId) return;

    let isMounted = true;
    const interval = setInterval(async () => {
      try {
        const data = await fetchExperimentStatus(activeExpId);
        if (!isMounted) return;

        setStatus(data.status);
        setLogs(data.logs || []);
        setErrorMessage(data.error_message);

        if (data.status === 'completed' || data.status === 'failed') {
          clearInterval(interval);
          if (data.status === 'completed' && onExperimentComplete) {
            onExperimentComplete();
          }
          // Refresh details to get final timings & metrics
          fetchExperiment(activeExpId)
            .then(d => { if (isMounted) setExpDetails(d); })
            .catch(() => {});
        }
      } catch (err) {
        console.error('Failed to poll status', err);
      }
    }, 1000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [activeExpId, onExperimentComplete]);

  // Handle auto-scrolling
  useEffect(() => {
    if (autoScroll && terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [logs, autoScroll]);

  const copyLogs = () => {
    navigator.clipboard.writeText(logs.join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Build Status Badge
  const renderBuildBadge = () => {
    const isBuildError = status === 'failed' && logs.some(l => l.includes('MSBuild') && l.includes('error'));
    if (status === 'building') {
      return (
        <span className="px-3 py-1 text-xs font-bold rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center animate-pulse">
          <Hammer className="w-3.5 h-3.5 mr-1.5 animate-spin" />
          MSBuild: Compiling Release x64...
        </span>
      );
    }
    if (isBuildError) {
      return (
        <span className="px-3 py-1 text-xs font-bold rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/40 flex items-center">
          <AlertCircle className="w-3.5 h-3.5 mr-1.5 text-rose-400" />
          MSBuild: Compilation Failed
        </span>
      );
    }
    if (status === 'running' || status === 'completed') {
      return (
        <span className="px-3 py-1 text-xs font-bold rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center">
          <CheckCircle2 className="w-3.5 h-3.5 mr-1.5 text-emerald-400" />
          MSBuild: Binary Ready (Release x64)
        </span>
      );
    }
    return (
      <span className="px-3 py-1 text-xs font-medium rounded-lg bg-gray-800 text-gray-400 border border-gray-700 flex items-center">
        <Hammer className="w-3.5 h-3.5 mr-1.5 text-gray-500" />
        MSBuild: Cached / Verified
      </span>
    );
  };

  // Simulation Status Badge
  const renderSimulationBadge = () => {
    switch (status) {
      case 'building':
        return (
          <span className="px-3 py-1 text-xs font-medium rounded-lg bg-gray-800 text-gray-400 border border-gray-700 flex items-center">
            <span className="w-2 h-2 rounded-full bg-gray-600 mr-2" />
            FluidX3D: Queued (Awaiting Build)
          </span>
        );
      case 'running':
        return (
          <span className="px-3 py-1 text-xs font-bold rounded-lg bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 flex items-center animate-pulse">
            <span className="w-2 h-2 rounded-full bg-cyan-400 mr-2 animate-ping" />
            FluidX3D: Streaming OpenCL Kernel
          </span>
        );
      case 'completed':
        return (
          <span className="px-3 py-1 text-xs font-bold rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center">
            <CheckCircle2 className="w-3.5 h-3.5 mr-1.5 text-emerald-400" />
            FluidX3D: Simulation Finished
          </span>
        );
      case 'failed':
        return (
          <span className="px-3 py-1 text-xs font-bold rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/40 flex items-center">
            <AlertCircle className="w-3.5 h-3.5 mr-1.5 text-rose-400" />
            FluidX3D: Execution Failed
          </span>
        );
      default:
        return (
          <span className="px-3 py-1 text-xs font-medium rounded-lg bg-gray-800 text-gray-400 border border-gray-700 flex items-center">
            <span className="w-2 h-2 rounded-full bg-blue-400 mr-2" />
            FluidX3D: Initializing Domain
          </span>
        );
    }
  };

  if (!activeExpId) {
    return (
      <div className="max-w-4xl mx-auto py-16 px-4 text-center">
        <div className="w-16 h-16 rounded-2xl bg-gray-900 border border-gray-800 flex items-center justify-center mx-auto mb-4 text-gray-600">
          <Terminal className="w-8 h-8" />
        </div>
        <h3 className="text-base font-bold text-gray-300">No Active Simulation Running</h3>
        <p className="text-xs text-gray-500 max-w-md mx-auto mt-2">
          Configure an experiment on Page 1 or launch a benchmark suite to view real-time MSBuild compilation, OpenCL execution stream, and performance telemetry.
        </p>
      </div>
    );
  }

  const params = expDetails?.parameters;

  return (
    <div className="max-w-7xl mx-auto py-6 px-4 space-y-6">
      {/* View Header with Dual Badges */}
      <div className="bg-gray-900/60 p-5 rounded-xl border border-gray-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold text-cyan-400 uppercase tracking-wider flex items-center">
            <Play className="w-4 h-4 mr-1.5" />
            Page 2 • Simulation Execution & Real-Time Telemetry
          </span>
          <h2 className="text-xl font-bold text-white mt-0.5">
            {expDetails?.name || `Experiment ${activeExpId}`}
          </h2>
          <span className="text-xs text-gray-500 font-mono">ID: {activeExpId}</span>
        </div>

        {/* Separate Build & Simulation Status Badges */}
        <div className="flex flex-wrap items-center gap-2.5">
          {renderBuildBadge()}
          {renderSimulationBadge()}
        </div>
      </div>

      {/* Selected Parameters Banner */}
      {params && (
        <div className="bg-gray-900/40 p-4 rounded-xl border border-gray-800/80">
          <div className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-2 flex items-center">
            <Layers className="w-3.5 h-3.5 mr-1 text-cyan-400" />
            Active Experiment Parameters
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 text-xs font-mono">
            <div className="bg-gray-950 p-2.5 rounded-lg border border-gray-800">
              <span className="text-[10px] text-gray-500 block font-sans">Geometry</span>
              <span className="text-white font-bold truncate block">
                {params.mesh_variant === 'radial_blower' ? 'Radial Blower' : 'Axial Propeller'}
              </span>
            </div>
            <div className="bg-gray-950 p-2.5 rounded-lg border border-gray-800">
              <span className="text-[10px] text-gray-500 block font-sans">Grid Preset</span>
              <span className="text-cyan-400 font-bold block">
                {params.grid_preset.toUpperCase()} ({params.vram_mb} MB)
              </span>
            </div>
            <div className="bg-gray-950 p-2.5 rounded-lg border border-gray-800">
              <span className="text-[10px] text-gray-500 block font-sans">Airflow Velocity</span>
              <span className="text-white font-bold block">{params.velocity.toFixed(3)} u</span>
            </div>
            <div className="bg-gray-950 p-2.5 rounded-lg border border-gray-800">
              <span className="text-[10px] text-gray-500 block font-sans">Reynolds No.</span>
              <span className="text-white font-bold block">{params.reynolds_number.toLocaleString()}</span>
            </div>
            <div className="bg-gray-950 p-2.5 rounded-lg border border-gray-800">
              <span className="text-[10px] text-gray-500 block font-sans">Timesteps</span>
              <span className="text-emerald-400 font-bold block">{params.timesteps} steps</span>
            </div>
            <div className="bg-gray-950 p-2.5 rounded-lg border border-gray-800">
              <span className="text-[10px] text-gray-500 block font-sans">Device</span>
              <span className="text-amber-400 font-bold block">Device {params.device_id}</span>
            </div>
          </div>
        </div>
      )}

      {/* Clear Error Banner if MSBuild or FluidX3D Fails */}
      {errorMessage && (
        <div className="p-4 bg-rose-950/60 border border-rose-500/70 rounded-xl text-rose-300 text-xs flex items-start space-x-3">
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold text-sm">Execution Interrupted:</div>
            <div className="font-mono text-xs text-rose-200 whitespace-pre-wrap">{errorMessage}</div>
            <div className="text-[11px] text-rose-400/80 pt-1">
              Check the console stream below for compiler errors, OpenCL device status, or VRAM memory allocations.
            </div>
          </div>
        </div>
      )}

      {/* Completion Action Bar */}
      {status === 'completed' && (
        <div className="p-4 bg-emerald-950/30 border border-emerald-500/40 rounded-xl flex items-center justify-between">
          <div className="flex items-center space-x-2 text-emerald-300 text-xs font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>FluidX3D fan simulation completed successfully. Visual frames and metrics collected.</span>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={() => onViewResults(activeExpId)}
              className="px-4 py-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white rounded-lg text-xs font-bold flex items-center shadow-md transition"
            >
              <span>View Results & Flow Visuals</span>
              <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
            </button>
            <button
              onClick={onViewPerformance}
              className="px-3.5 py-2 bg-gray-800 hover:bg-gray-700 text-cyan-300 rounded-lg text-xs font-semibold border border-gray-700 transition"
            >
              PAGP Scaling
            </button>
          </div>
        </div>
      )}

      {/* Real-time Scrollable Terminal Viewer */}
      <div className="bg-[#0b0e14] rounded-xl border border-gray-800 overflow-hidden shadow-2xl">
        <div className="bg-[#121722] px-4 py-2.5 border-b border-gray-800 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Terminal className="w-4 h-4 text-cyan-400" />
            <span className="text-xs font-mono font-semibold text-gray-300">
              Live Console Output Stream (stdout/stderr)
            </span>
            <span className="text-[10px] text-gray-500 font-mono">({logs.length} lines)</span>
          </div>

          <div className="flex items-center space-x-3 text-xs">
            <label className="flex items-center space-x-1.5 text-gray-400 cursor-pointer">
              <input
                type="checkbox"
                checked={autoScroll}
                onChange={(e) => setAutoScroll(e.target.checked)}
                className="rounded bg-gray-900 border-gray-700 text-cyan-500 focus:ring-0 text-xs"
              />
              <span className="text-[11px]">Auto-scroll</span>
            </label>
            <button
              onClick={copyLogs}
              className="text-gray-400 hover:text-gray-200 flex items-center space-x-1 px-2.5 py-1 rounded bg-gray-800/80 hover:bg-gray-800 transition text-[11px]"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Copied' : 'Copy Logs'}</span>
            </button>
          </div>
        </div>

        <div
          ref={terminalRef}
          className="p-4 font-mono text-xs text-gray-300 h-[440px] overflow-y-auto space-y-1 select-text bg-[#090d16]"
        >
          {logs.length === 0 ? (
            <div className="text-gray-600 italic">Waiting for simulation subprocess stream...</div>
          ) : (
            logs.map((line, idx) => {
              const isMetric = line.includes('FLUIDX3D_METRICS') || line.includes('MLUPs');
              const isError = line.toLowerCase().includes('error') || line.toLowerCase().includes('failed');
              const isDevice = line.includes('Device') || line.includes('OpenCL');
              const isInfo = line.startsWith('Info:') || line.startsWith('Mesh:') || line.startsWith('Domain:');

              return (
                <div
                  key={idx}
                  className={`leading-relaxed ${
                    isMetric
                      ? 'text-cyan-300 font-bold bg-cyan-950/40 px-1.5 py-0.5 rounded'
                      : isError
                      ? 'text-rose-400 font-bold bg-rose-950/20 px-1 rounded'
                      : isDevice
                      ? 'text-amber-300'
                      : isInfo
                      ? 'text-blue-300'
                      : 'text-gray-400'
                  }`}
                >
                  <span className="text-gray-700 select-none mr-3 inline-block w-8 text-right">
                    {idx + 1}
                  </span>
                  {line}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
