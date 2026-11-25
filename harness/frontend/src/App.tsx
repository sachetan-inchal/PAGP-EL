import React, { useEffect, useState } from 'react';
import { Header } from './components/Header';
import { ConfigureView } from './views/ConfigureView';
import { ExecutionView } from './views/ExecutionView';
import { ResultsView } from './views/ResultsView';
import { PerformanceView } from './views/PerformanceView';
import { HistoryView } from './views/HistoryView';
import { fetchSystemInfo, runExperiment } from './api';
import { SystemInfo, SimulationParams } from './types';

export function App() {
  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);
  const [currentTab, setCurrentTab] = useState<string>('configure');
  const [activeExpId, setActiveExpId] = useState<string | null>(null);
  const [selectedExpIdForResults, setSelectedExpIdForResults] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isLaunching, setIsLaunching] = useState<boolean>(false);

  useEffect(() => {
    fetchSystemInfo()
      .then(info => setSystemInfo(info))
      .catch(err => console.error('Failed to load system info', err));
  }, []);

  const handleLaunch = async (params: SimulationParams) => {
    setIsLaunching(true);
    try {
      const res = await runExperiment(params);
      setActiveExpId(res.experiment_id);
      setSelectedExpIdForResults(res.experiment_id);
      setIsRunning(true);
      setCurrentTab('execution');
    } finally {
      setIsLaunching(false);
    }
  };

  const handleViewResults = (expId: string) => {
    setSelectedExpIdForResults(expId);
    setCurrentTab('results');
  };

  const handleViewPerformance = () => {
    setCurrentTab('performance');
  };

  const handleExperimentComplete = () => {
    setIsRunning(false);
  };

  return (
    <div className="min-h-screen bg-[#090d16] text-gray-200 flex flex-col font-sans">
      <Header
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        systemInfo={systemInfo}
        activeExpId={activeExpId}
        isRunning={isRunning}
      />

      <main className="flex-1 pb-12">
        {currentTab === 'configure' && (
          <ConfigureView
            systemInfo={systemInfo}
            onLaunch={handleLaunch}
            isLaunching={isLaunching}
            isRunning={isRunning}
          />
        )}

        {currentTab === 'execution' && (
          <ExecutionView
            activeExpId={activeExpId}
            onViewResults={handleViewResults}
            onViewPerformance={handleViewPerformance}
            onExperimentComplete={handleExperimentComplete}
          />
        )}

        {currentTab === 'results' && (
          <ResultsView
            initialExpId={selectedExpIdForResults}
            onSelectExpId={(id) => setSelectedExpIdForResults(id)}
          />
        )}

        {currentTab === 'performance' && (
          <PerformanceView />
        )}

        {currentTab === 'history' && (
          <HistoryView
            onSelectExperiment={handleViewResults}
          />
        )}
      </main>

      <footer className="border-t border-gray-900 bg-[#070a10] py-4 text-center text-xs text-gray-500 font-mono">
        FluidX3D Fan Simulation Test Harness & Performance Analyzer • Parallel Architecture and GPU Programming (PAGP)
      </footer>
    </div>
  );
}

export default App;
