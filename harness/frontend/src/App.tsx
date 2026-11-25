import React, { useEffect, useState } from 'react';
import { Header } from './components/Header';
import { OverviewView } from './views/OverviewView';
import { BottleneckView } from './views/BottleneckView';
import { WorkGroupView } from './views/WorkGroupView';
import { MemoryAdvisorView } from './views/MemoryAdvisorView';
import { AccuracyView } from './views/AccuracyView';
import { fetchAutoTuneOverview } from './api';
import {
  AutoTuneOverview,
  BottleneckResult,
  WorkGroupResult,
  MemoryAdvisorResult,
  AccuracyResult
} from './types';

export function App() {
  const [overview, setOverview] = useState<AutoTuneOverview | null>(null);
  const [currentTab, setCurrentTab] = useState<string>('overview');
  const [isLoadingOverview, setIsLoadingOverview] = useState<boolean>(true);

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
  }, []);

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
        isRunning={false}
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

        {/* TAB 2: METRIC 1 - GPU BOTTLENECK DETECTION */}
        {currentTab === 'metric1' && (
          <BottleneckView
            initialResult={bottleneckResult}
            onResultUpdated={(res) => {
              setBottleneckResult(res);
              loadOverview();
            }}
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
          />
        )}
      </main>

      <footer className="border-t border-slate-900 bg-[#06080f] py-4 text-center text-xs text-slate-500 font-mono">
        AutoTune-FX: Automated GPU Performance Optimization & Analysis System • Parallel & GPU Programming (PAGP) Capstone
      </footer>
    </div>
  );
}

export default App;
