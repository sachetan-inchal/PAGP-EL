import React from 'react';
import { Cpu, Activity, Sliders, Database, CheckCircle2, Zap, Wind, ShieldCheck, Fan } from 'lucide-react';
import { OpenCLDevice } from '../types';

interface HeaderProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  activeDevice: OpenCLDevice | null;
  metricStatuses: {
    metric1_bottleneck: string;
    metric2_workgroup: string;
    metric3_memory: string;
    metric4_accuracy: string;
  };
  isRunning: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  setCurrentTab,
  activeDevice,
  metricStatuses,
  isRunning
}) => {
  const navItems = [
    {
      id: 'overview',
      label: '1. Overview',
      icon: Activity,
      status: null
    },
    {
      id: 'simulation',
      label: '🌊 Fluid Simulation',
      icon: Wind,
      status: null
    },
    {
      id: 'metric1',
      label: 'Metric 1: Bottleneck',
      icon: Zap,
      status: metricStatuses.metric1_bottleneck
    },
    {
      id: 'metric2',
      label: 'Metric 2: Work-Group',
      icon: Sliders,
      status: metricStatuses.metric2_workgroup
    },
    {
      id: 'metric3',
      label: 'Metric 3: Memory Advisor',
      icon: Database,
      status: metricStatuses.metric3_memory
    },
    {
      id: 'metric4',
      label: 'Metric 4: Accuracy & Speedup',
      icon: CheckCircle2,
      status: metricStatuses.metric4_accuracy
    },
    {
      id: 'aerolab',
      label: 'Aerodynamic Benchmarking',
      icon: Fan,
      status: null
    },
  ];

  return (
    <header className="border-b border-slate-800 bg-[#0b0f19] sticky top-0 z-50 shadow-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo & Project Title */}
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 via-blue-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-cyan-500/20 border border-cyan-400/30">
              <span className="font-mono font-black text-white text-lg tracking-tighter">AFX</span>
            </div>
            <div>
              <div className="flex items-center space-x-2.5">
                <h1 className="text-base font-extrabold text-white tracking-tight">AutoTune-FX</h1>
                <span className="px-2.5 py-0.5 text-[11px] font-semibold bg-cyan-950/80 text-cyan-300 border border-cyan-500/40 rounded-full">
                  Parallel & GPU Programming
                </span>
              </div>
              <p className="text-xs text-slate-400">Automated GPU Performance Optimization & Analysis System</p>
            </div>
          </div>

          {/* Active GPU Real Hardware Spec Pill */}
          <div className="hidden md:flex items-center space-x-3 bg-slate-900/90 px-3.5 py-2 rounded-xl border border-slate-800 text-xs shadow-inner">
            <Cpu className="w-4 h-4 text-cyan-400" />
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-slate-200 font-semibold">{activeDevice?.name || 'OpenCL Device Detecting...'}</span>
                {activeDevice?.vram_total_mb && (
                  <span className="text-cyan-400 font-mono text-[11px]">
                    ({(activeDevice.vram_total_mb / 1024).toFixed(1)} GB VRAM)
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-400">
                {activeDevice?.compute_units ? `${activeDevice.compute_units} Compute Units` : ''}
                {activeDevice?.clock_mhz ? ` @ ${activeDevice.clock_mhz} MHz` : ''}
                {activeDevice?.max_work_group_size ? ` | Max WG: ${activeDevice.max_work_group_size}` : ''}
              </div>
            </div>
            <div className="flex items-center text-emerald-400 font-mono text-[11px] bg-emerald-950/60 px-2.5 py-1 rounded-lg border border-emerald-500/30">
              <ShieldCheck className="w-3.5 h-3.5 mr-1" />
              {activeDevice?.opencl_version ? activeDevice.opencl_version.replace('OpenCL ', '') : 'OpenCL 3.0'}
            </div>
          </div>
        </div>

        {/* 5 Separate Navigation Tabs */}
        <div className="flex space-x-1 border-t border-slate-800/80 pt-1 -mb-px overflow-x-auto">
          {navItems.map((tab) => {
            const Icon = tab.icon;
            const isActive = currentTab === tab.id;
            const isCompleted = tab.status === 'completed';
            return (
              <button
                key={tab.id}
                onClick={() => setCurrentTab(tab.id)}
                className={`flex items-center space-x-2 py-3 px-4 text-xs font-medium border-b-2 transition-all duration-150 relative whitespace-nowrap ${
                  isActive
                    ? 'border-cyan-400 text-cyan-300 bg-cyan-950/30 font-semibold'
                    : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-700 hover:bg-slate-900/40'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-cyan-400' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
                {isCompleted && (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400/50" title="Experiment Completed" />
                )}
                {isRunning && isActive && (
                  <span className="animate-pulse ml-1.5 px-1.5 py-0.2 text-[9px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded-full">
                    RUNNING
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};
