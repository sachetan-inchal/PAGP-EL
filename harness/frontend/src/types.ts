export interface OpenCLDevice {
  id: number;
  name: string;
  vendor: string;
  opencl_version: string;
  driver_version?: string;
  compute_units?: number;
  cores?: number;
  clock_mhz?: number;
  peak_tflops?: number;
  vram_total_mb?: number;
  max_buffer_mb?: number;
  is_gpu: boolean;
}

export interface FanVariant {
  id: string;
  name: string;
  description: string;
}

export interface GridPreset {
  id: string;
  label: string;
  vram_mb: number;
  approx_cells: string;
  description: string;
}

export interface ParameterBounds {
  [key: string]: {
    min: number;
    max: number;
    default: number;
    unit: string;
  };
}

export interface SystemInfo {
  devices: OpenCLDevice[];
  default_device_id: number;
  fan_variants: FanVariant[];
  grid_presets: GridPreset[];
  parameter_bounds: ParameterBounds;
}

export interface SimulationParams {
  name: string;
  mesh_variant: string;
  velocity: number;
  reynolds_number: number;
  grid_preset: string;
  vram_mb?: number;
  timesteps: number;
  dt: number;
  device_id: number;
  headless: boolean;
  export_frames: boolean;
  export_video_s: number;
}

export interface Metrics {
  device_name?: string;
  compute_units?: number;
  nx?: number;
  ny?: number;
  nz?: number;
  lattice_cells?: number;
  timesteps?: number;
  mlups_avg?: number;
  vram_allocated_mb?: number;
  velocity_u?: number;
  reynolds_number?: number;
  relaxation_time_tau?: number;
  lattice_viscosity_nu?: number;
  speed_of_sound_cs?: number;
  mach_number?: number;
  estimated_bandwidth_gbs?: number;
}

export interface Timings {
  init_time_s?: number;
  compute_time_s?: number;
  export_time_s?: number;
  total_time_s?: number;
  build_time_s?: number;
}

export interface Experiment {
  id: string;
  name: string;
  created_at: string;
  status: 'pending' | 'building' | 'running' | 'completed' | 'failed';
  error_message?: string | null;
  parameters: SimulationParams;
  metrics: Metrics;
  timings: Timings;
  output_files: string[];
  log_tail?: string;
}

export interface BenchmarkSeriesItem {
  experiment_id: string;
  name: string;
  grid_preset: string;
  device_name: string;
  device_id: number;
  velocity: number;
  reynolds_number: number;
  lattice_cells: number;
  timesteps: number;
  compute_time_s: number;
  init_time_s: number;
  export_time_s: number;
  total_time_s: number;
  mlups_avg: number;
  vram_allocated_mb: number;
  estimated_bandwidth_gbs: number;
  speedup?: number;
  speedup_interpretation?: string;
}

export interface BenchmarkSummary {
  benchmark_type: string;
  baseline_label: string;
  parallel_paradigm: string;
  workgroup_size: number;
  efficiency_analysis: string;
  series: BenchmarkSeriesItem[];
}

export interface BenchmarkBatch {
  id: string;
  name: string;
  benchmark_type: string;
  created_at: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  total_runs: number;
  completed_runs: number;
  experiment_ids: string[];
  summary_metrics?: BenchmarkSummary;
  is_active?: boolean;
  current_exp_id?: string | null;
  runs?: Array<{
    id: string;
    name: string;
    status: string;
    metrics: Metrics;
    timings: Timings;
  }>;
}

export interface BenchmarkRequest {
  name: string;
  benchmark_type: 'grid_scaling' | 'velocity_sweep' | 'device_comparison' | 'custom';
  fan_geometry: 'radial_blower' | 'axial_propeller';
  base_velocity: number;
  base_reynolds_number: number;
  timesteps_per_run: number;
  device_id: number;
}
