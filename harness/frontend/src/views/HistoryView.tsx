import React, { useEffect, useState } from 'react';
import {
  History,
  Trash2,
  Eye,
  Download,
  CheckSquare,
  Square,
  ArrowRightLeft,
  Search,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { fetchExperiments, deleteExperiment, fetchExperiment } from '../api';
import { Experiment } from '../types';

interface HistoryViewProps {
  onSelectExperiment: (expId: string) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({ onSelectExperiment }) => {
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [compareData, setCompareData] = useState<Experiment[]>([]);

  useEffect(() => {
    loadExperiments();
  }, []);

  const loadExperiments = async () => {
    try {
      setLoading(true);
      const list = await fetchExperiments();
      setExperiments(list);
    } catch (err) {
      console.error('Failed to load history', err);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm(`Delete experiment ${id} and all its stored files?`)) return;

    try {
      await deleteExperiment(id);
      setSelectedIds(prev => prev.filter(x => x !== id));
      loadExperiments();
    } catch (err: any) {
      alert(err.message || 'Failed to delete experiment');
    }
  };

  const toggleSelect = async (id: string) => {
    let next: string[];
    if (selectedIds.includes(id)) {
      next = selectedIds.filter(x => x !== id);
    } else {
      if (selectedIds.length >= 3) {
        alert('You can compare up to 3 experiments simultaneously.');
        return;
      }
      next = [...selectedIds, id];
    }
    setSelectedIds(next);

    // Fetch full comparison records
    const fulls = await Promise.all(next.map(i => fetchExperiment(i)));
    setCompareData(fulls);
  };

  const exportHistoryCSV = () => {
    if (experiments.length === 0) return;

    const headers = [
      'id', 'name', 'created_at', 'status', 'grid_preset', 'velocity', 'reynolds_number',
      'lattice_cells', 'timesteps', 'compute_time_s', 'total_time_s', 'mlups_avg'
    ];

    const rows = experiments.map(e => [
      e.id,
      `"${e.name.replace(/"/g, '""')}"`,
      e.created_at,
      e.status,
      e.parameters?.grid_preset || '',
      e.parameters?.velocity || '',
      e.parameters?.reynolds_number || '',
      e.metrics?.lattice_cells || '',
      e.metrics?.timesteps || '',
      e.timings?.compute_time_s || '',
      e.timings?.total_time_s || '',
      e.metrics?.mlups_avg || ''
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `fluidx3d_experiments_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filtered = experiments.filter(e =>
    e.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    e.id.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="max-w-6xl mx-auto py-6 px-4 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-gray-800 gap-4">
        <div>
          <span className="text-xs font-semibold text-cyan-400 uppercase tracking-wider flex items-center">
            <History className="w-4 h-4 mr-1.5" />
            Experiment Registry
          </span>
          <h2 className="text-xl font-bold text-white mt-1">
            Execution History & Multi-Run Comparison
          </h2>
          <p className="text-xs text-gray-400 mt-0.5">
            Query past simulation results, compare parallel speedups, and export research datasets.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={exportHistoryCSV}
            disabled={experiments.length === 0}
            className="px-3.5 py-2 bg-gray-800 hover:bg-gray-700 disabled:opacity-50 text-cyan-300 rounded-lg text-xs font-semibold border border-gray-700 flex items-center space-x-1.5 transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Side-by-Side Comparison Card (Shown if 2+ selected) */}
      {compareData.length >= 2 && (
        <div className="bg-gradient-to-r from-gray-900 to-blue-950/40 p-5 rounded-xl border border-cyan-500/40 shadow-2xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <ArrowRightLeft className="w-4 h-4 text-cyan-400" />
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                Direct Side-by-Side Comparison ({compareData.length} Runs)
              </h3>
            </div>
            <button
              onClick={() => { setSelectedIds([]); setCompareData([]); }}
              className="text-xs text-gray-400 hover:text-white"
            >
              Clear Comparison
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-gray-400 border-b border-gray-800">
                <tr>
                  <th className="py-2 px-3 font-semibold text-gray-300">Metric / Parameter</th>
                  {compareData.map(c => (
                    <th key={c.id} className="py-2 px-3 text-cyan-300 font-bold truncate max-w-[200px]">
                      {c.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800/80 font-mono">
                <tr>
                  <td className="py-2 px-3 text-gray-400 font-sans">Geometry Mesh</td>
                  {compareData.map(c => (
                    <td key={c.id} className="py-2 px-3 text-white">{c.parameters?.mesh_variant}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-3 text-gray-400 font-sans">Grid Cells ($N$)</td>
                  {compareData.map(c => (
                    <td key={c.id} className="py-2 px-3 text-white font-bold">
                      {c.metrics?.lattice_cells ? c.metrics.lattice_cells.toLocaleString() : 'N/A'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-3 text-gray-400 font-sans">Inflow Velocity ($u$)</td>
                  {compareData.map(c => (
                    <td key={c.id} className="py-2 px-3 text-white">{c.parameters?.velocity}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-3 text-gray-400 font-sans">Reynolds Number ($Re$)</td>
                  {compareData.map(c => (
                    <td key={c.id} className="py-2 px-3 text-white">{c.parameters?.reynolds_number}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-3 text-cyan-400 font-bold font-sans">GPU Compute Time (T_comp)</td>
                  {compareData.map(c => (
                    <td key={c.id} className="py-2 px-3 text-cyan-300 font-bold">
                      {c.timings?.compute_time_s ? `${Number(c.timings.compute_time_s).toFixed(3)}s` : 'N/A'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-3 text-emerald-400 font-bold font-sans">Throughput (MLUPs/s)</td>
                  {compareData.map(c => (
                    <td key={c.id} className="py-2 px-3 text-emerald-400 font-bold">
                      {c.metrics?.mlups_avg ? `${c.metrics.mlups_avg.toFixed(1)} MLUPs/s` : 'N/A'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-3 text-purple-400 font-bold font-sans">Estimated Bandwidth</td>
                  {compareData.map(c => (
                    <td key={c.id} className="py-2 px-3 text-purple-400">
                      {c.metrics?.estimated_bandwidth_gbs ? `${c.metrics.estimated_bandwidth_gbs.toFixed(1)} GB/s` : 'N/A'}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Filter / Search Bar */}
      <div className="flex items-center space-x-3 bg-gray-900/60 p-3 rounded-xl border border-gray-800">
        <Search className="w-4 h-4 text-gray-500 ml-1" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Filter by experiment name or ID..."
          className="w-full bg-transparent text-xs text-white placeholder-gray-500 focus:outline-none"
        />
        {selectedIds.length > 0 && (
          <span className="text-xs text-cyan-400 font-mono shrink-0">
            {selectedIds.length} selected for comparison
          </span>
        )}
      </div>

      {/* History Table */}
      <div className="bg-gray-900/60 rounded-xl border border-gray-800 overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-950 text-gray-400 border-b border-gray-800 font-mono">
              <tr>
                <th className="py-3 px-3 w-10 text-center">Compare</th>
                <th className="py-3 px-4">Experiment Run</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3">Resolution</th>
                <th className="py-3 px-3">Lattice Cells</th>
                <th className="py-3 px-3">Compute (T_comp)</th>
                <th className="py-3 px-3">MLUPs/s</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/60 font-mono">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-gray-500 font-sans">
                    No experiments found. Run a simulation to start tracking history.
                  </td>
                </tr>
              ) : (
                filtered.map((e) => {
                  const isChecked = selectedIds.includes(e.id);
                  return (
                    <tr
                      key={e.id}
                      onClick={() => onSelectExperiment(e.id)}
                      className="hover:bg-gray-800/40 cursor-pointer transition"
                    >
                      <td
                        className="py-3 px-3 text-center"
                        onClick={(evt) => {
                          evt.stopPropagation();
                          toggleSelect(e.id);
                        }}
                      >
                        {isChecked ? (
                          <CheckSquare className="w-4 h-4 text-cyan-400 mx-auto" />
                        ) : (
                          <Square className="w-4 h-4 text-gray-600 hover:text-gray-400 mx-auto" />
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-sans font-bold text-white text-xs">{e.name}</div>
                        <div className="text-[10px] text-gray-500">{e.id} • {e.created_at.slice(0, 19).replace('T', ' ')}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          e.status === 'completed'
                            ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-500/30'
                            : e.status === 'failed'
                            ? 'bg-rose-950/60 text-rose-400 border border-rose-500/30'
                            : 'bg-cyan-950/60 text-cyan-400 border border-cyan-500/30'
                        }`}>
                          {e.status.toUpperCase()}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-gray-300 font-sans">
                        {e.parameters?.grid_preset?.toUpperCase() || 'CUSTOM'}
                      </td>
                      <td className="py-3 px-3 text-gray-300">
                        {e.metrics?.lattice_cells ? e.metrics.lattice_cells.toLocaleString() : '-'}
                      </td>
                      <td className="py-3 px-3 text-cyan-400 font-bold">
                        {e.timings?.compute_time_s ? `${Number(e.timings.compute_time_s).toFixed(3)}s` : '-'}
                      </td>
                      <td className="py-3 px-3 text-emerald-400 font-bold">
                        {e.metrics?.mlups_avg ? `${e.metrics.mlups_avg.toFixed(1)}` : '-'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end space-x-2">
                          <button
                            onClick={(evt) => {
                              evt.stopPropagation();
                              onSelectExperiment(e.id);
                            }}
                            className="p-1.5 text-gray-400 hover:text-cyan-300 hover:bg-gray-800 rounded transition"
                            title="Inspect Run"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={(evt) => handleDelete(e.id, evt)}
                            className="p-1.5 text-gray-400 hover:text-rose-400 hover:bg-gray-800 rounded transition"
                            title="Delete Run"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
