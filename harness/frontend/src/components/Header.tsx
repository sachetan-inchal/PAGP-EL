import React from 'react';
import { Cpu, Activity, Play, Image, BarChart3, History, ShieldCheck } from 'lucide-react';
import { SystemInfo } from '../types';

interface HeaderProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  systemInfo: SystemInfo | null;
  activeExpId: string | null;
  isRunning: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  setCurrentTab,
  systemInfo,
  activeExpId,
  isRunning
}) => {
  const activeDevice = systemInfo?.devices?.find(d => d.id === systemInfo.default_device_id) || systemInfo?.devices?.[0];

  const navItems = [
    { id: 'configure', label: '1. Configure', icon: Activity },
    { id: 'execution', label: '2. Live Execution', icon: Play, badge: isRunning ? 'RUNNING' : null },
    { id: 'results', label: '3. Results & Visuals', icon: Image },
    { id: 'performance', label: '4. PAGP Performance', icon: BarChart3 },
    { id: 'history', label: '5. History & Compare', icon: History },
  ];

  return (
    <header className="border-b border-gray-800 bg-[#0d121d] sticky top-0 z-50 shadow-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo & Project Title */}
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
              <span className="font-mono font-black text-white text-base">F3D</span>
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-base font-bold text-white tracking-tight">FluidX3D Fan Simulation Harness</h1>
                <span className="px-2 py-0.5 text-xs font-semibold bg-blue-900/60 text-cyan-300 border border-cyan-500/30 rounded-full">
                  PAGP Project
                </span>
              </div>
              <p className="text-xs text-gray-400">D3Q19 Lattice Boltzmann OpenCL Performance Analyzer</p>
            </div>
          </div>

          {/* Active GPU Spec Pill */}
          <div className="hidden md:flex items-center space-x-3 bg-gray-900/80 px-3 py-1.5 rounded-lg border border-gray-800 text-xs">
            <Cpu className="w-4 h-4 text-cyan-400" />
            <div>
              <span className="text-gray-300 font-medium">{activeDevice?.name || 'NVIDIA RTX GPU'}</span>
              <span className="text-gray-500 ml-2">| {activeDevice?.compute_units || 20} CUs (2560 cores)</span>
            </div>
            <div className="flex items-center text-emerald-400 font-mono text-[11px] bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-500/30">
              <ShieldCheck className="w-3 h-3 mr-1" />
              OpenCL 3.0
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex space-x-1 border-t border-gray-800/60 pt-1 -mb-px">
          {navItems.map((tab) => {
            const Icon = tab.icon;
            const isActive = currentTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setCurrentTab(tab.id)}
                className={`flex items-center space-x-2 py-2.5 px-4 text-xs font-medium border-b-2 transition-colors relative ${
                  isActive
                    ? 'border-cyan-400 text-cyan-300 bg-cyan-950/20'
                    : 'border-transparent text-gray-400 hover:text-gray-200 hover:border-gray-700'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-cyan-400' : 'text-gray-400'}`} />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span className="animate-pulse ml-1.5 px-1.5 py-0.5 text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded-full">
                    {tab.badge}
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
