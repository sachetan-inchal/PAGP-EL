import React, { useEffect, useState } from 'react';
import { Header } from './components/Header';
import { OverviewView } from './views/OverviewView';
import { BottleneckView } from './views/BottleneckView';
import { WorkGroupView } from './views/WorkGroupView';
import { MemoryAdvisorView } from './views/MemoryAdvisorView';
import { AccuracyView } from './views/AccuracyView';
import { ConfigureView } from './views/ConfigureView';
import { ExecutionView } from './views/ExecutionView';
import { ResultsView } from './views/ResultsView';
import { HistoryView } from './views/HistoryView';
import { AeroLabView } from './views/AeroLabView';
import { fetchAutoTuneOverview, fetchSystemInfo, runExperiment } from './api';
import {
  AutoTuneOverview,
  BottleneckResult,
  WorkGroupResult,
  MemoryAdvisorResult,
  AccuracyResult,
  SystemInfo,
  SimulationParams
} from './types';
import { Settings, Play, Image, History } from 'lucide-react';

export function App() {
  const [overview, setOverview] = useState<AutoTuneOverview | null>(null);
  const [currentTab, setCurrentTab] = useState<string>('overview');
  const [isLoadingOverview, setIsLoadingOverview] = useState<boolean>(true);

  // Simulation Lab state
  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);
  const [simConfig, setSimConfig] = useState<SimulationParams>({
    name: 'Fan Aerodynamics Benchmark',
    mesh_variant: 'radial_blower',
    velocity: 0.10,
    reynolds_number: 100000,
    grid_preset: 'small',
    vram_mb: 80,
    timesteps: 300,
    dt: 10,
    device_id: 0,
    headless: true,
    export_frames: true,
    export_video_s: 0.3
  });
  const [simSubTab, setSimSubTab] = useState<'configure' | 'execution' | 'results' | 'history'>('configure');
  const [activeExpId, setActiveExpId] = useState<string | null>(null);
  const [selectedExpIdForResults, setSelectedExpIdForResults] = useState<string | null>(null);
  const [isSimRunning, setIsSimRunning] = useState<boolean>(false);
  const [isLaunching, setIsLaunching] = useState<boolean>(false);

  // Cached individual results (persisting across tab switches)
  const [bottleneckResult, setBottleneckResult] = useState<BottleneckResult | null>(null);
  const [workGroupResult, setWorkGroupResult] = useState<WorkGroupResult | null>(null);
  const [memoryResult, setMemoryResult] = useState<MemoryAdvisorResult | null>(null);
  const [accuracyResult, setAccuracyResult] = useState<AccuracyResult | null>(null);

  const loadOverview = async () => {
    try {
      const data = await fetchAutoTuneOverview();
      setOverview(data);
      if (data.latest_bottleneck) setBottleneckResult(data.latest_bottleneck);
      if (data.latest_workgroup) setWorkGroupResult(data.latest_workgroup);
      if (data.latest_memory) setMemoryResult(data.latest_memory);
      if (data.latest_accuracy) setAccuracyResult(data.latest_accuracy);
    } catch (err) {
      console.error('Failed to load AutoTune overview', err);
    } finally {
      setIsLoadingOverview(false);
    }
  };

  useEffect(() => {
    loadOverview();
    fetchSystemInfo()
      .then(info => setSystemInfo(info))
      .catch(err => console.error('Failed to load system info', err));
  }, []);

  const handleLaunchSimulation = async (params: SimulationParams) => {
    setIsLaunching(true);
    try {
      const res = await runExperiment(params);
      setActiveExpId(res.experiment_id);
      setSelectedExpIdForResults(res.experiment_id);
      setIsSimRunning(true);
      setSimSubTab('execution');
    } finally {
      setIsLaunching(false);
    }
  };

  const handleViewResults = (expId: string) => {
    setSelectedExpIdForResults(expId);
    setSimSubTab('results');
  };

  const handleExperimentComplete = () => {
    setIsSimRunning(false);
  };

  const metricStatuses = overview?.metric_statuses || {
    metric1_bottleneck: 'not_run',
    metric2_workgroup: 'not_run',
    metric3_memory: 'not_run',
    metric4_accuracy: 'not_run'
  };

  return (
    <div className="min-h-screen bg-[#070a12] text-slate-200 flex flex-col font-sans selection:bg-cyan-500 selection:text-black">
      <Header
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        activeDevice={overview?.device || null}
        metricStatuses={metricStatuses}
        isRunning={isSimRunning}
      />

      <main className="flex-1 pb-16">
        {/* TAB 1: OVERVIEW */}
        {currentTab === 'overview' && (
          <OverviewView
            overview={overview}
            onRefresh={loadOverview}
            onNavigateTab={(tab) => setCurrentTab(tab)}
          />
        )}

        {/* TAB: 3D FLUID SIMULATION LAB */}
        {currentTab === 'simulation' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
            {/* Simulation Sub-Navigation Header */}
            <div className="flex items-center justify-between bg-slate-900/80 border border-slate-800 rounded-xl p-2">
              <div className="flex space-x-1">
                <button
                  onClick={() => setSimSubTab('configure')}
                  className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                    simSubTab === 'configure'
                      ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 shadow-sm'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <Settings className="w-4 h-4" />
                  <span>Configure Simulation</span>
                </button>

                <button
                  onClick={() => setSimSubTab('execution')}
                  className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                    simSubTab === 'execution'
                      ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 shadow-sm'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <Play className="w-4 h-4" />
                  <span>Live Execution {isSimRunning && <span className="inline-block w-2 h-2 rounded-full bg-cyan-400 animate-pulse ml-1" />}</span>
                </button>

                <button
                  onClick={() => setSimSubTab('results')}
                  className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                    simSubTab === 'results'
                      ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 shadow-sm'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <Image className="w-4 h-4" />
                  <span>3D Results & Frames</span>
                </button>

                <button
                  onClick={() => setSimSubTab('history')}
                  className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                    simSubTab === 'history'
                      ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 shadow-sm'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <History className="w-4 h-4" />
                  <span>Simulation History</span>
                </button>
              </div>

              <div className="text-xs text-slate-400 pr-3 font-mono">
                {overview?.device ? `GPU: ${overview.device.name}` : 'OpenCL Ready'}
              </div>
            </div>

            {/* Sub-view Content */}
            {simSubTab === 'configure' && (
              <ConfigureView
                systemInfo={systemInfo}
                onLaunch={handleLaunchSimulation}
                isLaunching={isLaunching}
                isRunning={isSimRunning}
                onConfigChange={(cfg) => setSimConfig(cfg)}
              />
            )}

            {simSubTab === 'execution' && (
              <ExecutionView
                activeExpId={activeExpId}
                onViewResults={handleViewResults}
                onViewPerformance={() => setCurrentTab('overview')}
                onExperimentComplete={handleExperimentComplete}
              />
            )}

            {simSubTab === 'results' && (
              <ResultsView
                initialExpId={selectedExpIdForResults}
                onSelectExpId={(id) => setSelectedExpIdForResults(id)}
              />
            )}

            {simSubTab === 'history' && (
              <HistoryView
                onSelectExperiment={handleViewResults}
              />
            )}
          </div>
        )}

        {/* TAB 2: METRIC 1 - GPU BOTTLENECK DETECTION */}
        {currentTab === 'metric1' && (
          <BottleneckView
            initialResult={bottleneckResult}
            onResultUpdated={(res) => {
              setBottleneckResult(res);
              loadOverview();
            }}
            linkedSimulationConfig={simConfig}
          />
        )}

        {/* TAB 3: METRIC 2 - AUTOMATIC WORK-GROUP TUNING */}
        {currentTab === 'metric2' && (
          <WorkGroupView
            initialResult={workGroupResult}
            onResultUpdated={(res) => {
              setWorkGroupResult(res);
              loadOverview();
            }}
            linkedSimulationConfig={simConfig}
          />
        )}

        {/* TAB 4: METRIC 3 - GPU MEMORY AND PRECISION ADVISOR */}
        {currentTab === 'metric3' && (
          <MemoryAdvisorView
            initialResult={memoryResult}
            onResultUpdated={(res) => {
              setMemoryResult(res);
              loadOverview();
            }}
            linkedSimulationConfig={simConfig}
          />
        )}

        {/* TAB 5: METRIC 4 - NUMERICAL ACCURACY AND PERFORMANCE */}
        {currentTab === 'metric4' && (
          <AccuracyView
            initialResult={accuracyResult}
            onResultUpdated={(res) => {
              setAccuracyResult(res);
              loadOverview();
            }}
            linkedSimulationConfig={simConfig}
          />
        )}

        {/* TAB 6: AERODYNAMIC FAN BENCHMARKING LABORATORY */}
        {currentTab === 'aerolab' && (
          <AeroLabView devices={systemInfo?.devices || []} />
        )}
      </main>

      <footer className="border-t border-slate-900 bg-[#06080f] py-4 text-center text-xs text-slate-500 font-mono">
        AutoTune-FX: Automated GPU Performance Optimization & Analysis System • Parallel & GPU Programming (PAGP) Capstone
      </footer>
    </div>
  );
}

export default App;
