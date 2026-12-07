export interface OpenCLDevice {
  id: number;
  name: string;
  vendor: string;
  platform_name?: string;
  platform_vendor?: string;
  opencl_version: string;
  opencl_c_version?: string;
  driver_version?: string;
  compute_units?: number;
  cores?: number;
  clock_mhz?: number;
  peak_tflops?: number;
  vram_total_mb?: number;
  max_buffer_mb?: number;
  local_mem_kb?: number;
  max_work_group_size?: number;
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
  default_device_id: number | null;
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

export interface BenchmarkBatch {
  id: string;
  name: string;
  benchmark_type: string;
  created_at: string;
  status: string;
  total_runs: number;
  completed_runs: number;
  experiment_ids: string[];
  summary_metrics: Record<string, any>;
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
  benchmark_type: string;
  fan_geometry: string;
  base_velocity: number;
  base_reynolds_number: number;
  timesteps_per_run: number;
  device_id: number;
}

// ============================================================================
// AutoTune-FX Dedicated Interfaces
// ============================================================================

export interface BottleneckKernel {
  name: string;
  execution_time_ms: number;
  cpu_enqueue_ms: number;
  percentage: number;
  invocations: number;
  type: string;
  rank: number;
}

export interface BottleneckResult {
  device_name: string;
  grid_size: string;
  total_cells: number;
  timesteps: number;
  total_gpu_time_ms: number;
  slowest_kernel: string;
  slowest_kernel_time_ms: number;
  slowest_kernel_pct: number;
  kernels: BottleneckKernel[];
  run_id?: string;
}

export interface WorkGroupCandidate {
  work_group_size: number;
  avg_time_ms: number;
  min_time_ms: number;
  max_time_ms: number;
  std_dev_ms: number;
  repetition_times_ms: number[];
  mlups: number;
  is_baseline: boolean;
  speedup: number;
  performance_improvement_pct: number;
}

export interface WorkGroupResult {
  device_name: string;
  device_max_work_group_size: number;
  kernel_max_work_group_size: number;
  grid_size: string;
  total_cells: number;
  warmup_runs: number;
  measured_runs: number;
  steps_per_run: number;
  baseline_wg_size: number;
  baseline_time_ms: number;
  best_work_group_size: number;
  best_time_ms: number;
  max_speedup: number;
  max_improvement_pct: number;
  correctness_verified: boolean;
  results: WorkGroupCandidate[];
  run_id?: string;
}

export interface MemoryModeInfo {
  mode: string;
  bytes_per_cell: number;
  estimated_gpu_mb: number;
  largest_buffer_mb: number;
  memory_saving_pct: number;
  vram_utilization_pct: number;
  status: string;
  fits: boolean;
  recommendation: string;
}

export interface MemoryAdvisorResult {
  device_name: string;
  vram_total_mb: number;
  max_buffer_mb: number;
  grid_dimensions: { nx: number; ny: number; nz: number };
  total_cells: number;
  host_overhead_mb: number;
  memory_saving_pct: number;
  modes: MemoryModeInfo[];
  run_id?: string;
}

export interface AmdahlsLawAnalysis {
  parallel_fraction_pct: number;
  sequential_fraction_pct: number;
  compute_units: number;
  theoretical_max_speedup: number;
  predicted_amdahl_speedup: number;
  measured_gpu_vs_sequential_speedup: number;
  sequential_cpu_estimated_time_s: number;
  parallel_gpu_measured_time_s: number;
  scaling_curve: Array<{
    units: number;
    speedup: number;
    efficiency_pct: number;
    ideal_speedup: number;
  }>;
}

export interface AccuracyResult {
  device_name: string;
  grid_size: string;
  total_cells: number;
  timesteps: number;
  tolerance_pct: number;
  passed_tolerance: boolean;
  reference: {
    precision: string;
    execution_time_s: number;
    mlups: number;
  };
  tested: {
    precision: string;
    execution_time_s: number;
    mlups: number;
    speedup: number;
    performance_improvement_pct: number;
    mae: number;
    relative_error_pct: number;
  };
  amdahls_law?: AmdahlsLawAnalysis;
  run_id?: string;
}

export interface FinalRecommendation {
  status: string;
  text: string;
  recommended_work_group: number;
  recommended_precision: string;
  slowest_kernel_identified: string;
  projected_speedup: number;
}

export interface AutoTuneOverview {
  device: OpenCLDevice | null;
  all_devices: OpenCLDevice[];
  baseline: {
    execution_time_ms: number;
    execution_time_s?: number;
    mlups: number;
    grid_size: string;
    work_group_size: number;
  } | null;
  baseline_time_ms: number | null;
  latest_optimized_time_ms: number | null;
  latest_mlups: number | null;
  latest_speedup: number | null;
  metric_statuses: {
    metric1_bottleneck: 'not_run' | 'running' | 'completed';
    metric2_workgroup: 'not_run' | 'running' | 'completed';
    metric3_memory: 'not_run' | 'running' | 'completed';
    metric4_accuracy: 'not_run' | 'running' | 'completed';
  };
  latest_bottleneck: BottleneckResult | null;
  latest_workgroup: WorkGroupResult | null;
  latest_memory: MemoryAdvisorResult | null;
  latest_accuracy: AccuracyResult | null;
  final_recommendation: FinalRecommendation | null;
}

// ============================================================================
// Aerodynamic Fan Benchmarking Laboratory Types
// ============================================================================

export interface AeroMeshPreview {
  triangle_count_total: number;
  triangle_count_preview: number;
  vertices: number[];
  normals: number[];
}

export interface AeroMeshValidation {
  valid: boolean;
  errors: string[];
  warnings: string[];
  triangle_count: number;
  vertex_count?: number;
  is_watertight: boolean;
  boundary_edges?: number;
  non_manifold_edges?: number;
  detected_unit?: string;
  original_bbox_mm?: number[];
  original_diameter_mm: number;
  axial_height_mm: number;
  hub_diameter_mm: number;
  hub_to_tip_ratio: number;
  blade_count?: number | null;
}

export interface AeroFanModel {
  slot: string;
  model_id: string;
  name: string;
  manufacturer_model: string;
  source_url: string;
  blade_geometry: string;
  stl_path: string;
  filename: string;
  source_type: string;
  validation: AeroMeshValidation;
  preview?: AeroMeshPreview | null;
}

export interface AeroNormRow {
  slot_key: string;
  slot: string;
  name: string;
  model_id: string;
  source_type: string;
  original_diameter_mm: number;
  normalized_diameter_mm: number;
  scale_factor: number;
  hub_to_tip_ratio: number;
  blade_count?: number | null;
  axial_height_normalized_mm: number;
  is_watertight: boolean;
  blade_geometry: string;
}

export interface AeroBenchmarkConfig {
  name: string;
  ref_diameter_mm: number;
  fluid_density: number;
  kinematic_viscosity: number;
  inlet_velocity_ms: number;
  outlet_pressure_pa: number;
  comparison_mode: 'same_rpm' | 'same_tip_speed';
  rpm: number;
  target_tip_speed_ms: number;
  vram_mb: number;
  timesteps: number;
  dt: number;
  shroud_enabled: boolean;
  device_id: number;
  export_frames: boolean;
  export_video_s: number;
  weights: Record<string, number>;
}

export interface AeroFanMetrics {
  device_name: string;
  grid_nx: number;
  grid_ny: number;
  grid_nz: number;
  lattice_cells: number;
  timesteps: number;
  dx_mm: number;
  rpm_magnitude: number;
  tip_speed_ms: number;
  mean_axial_velocity_ms: number;
  max_axial_velocity_ms: number;
  min_axial_velocity_ms: number;
  mean_inlet_velocity_ms: number;
  velocity_uniformity: number;
  recirculation_pct: number;
  volumetric_flow_axial_m3s: number;
  volumetric_flow_radial_m3s: number;
  volumetric_flow_intake_m3s: number;
  volumetric_flow_m3s: number;
  volumetric_flow_cfm: number;
  inlet_static_pressure_pa: number;
  outlet_static_pressure_pa: number;
  static_pressure_rise_pa: number;
  total_pressure_rise_pa: number;
  radial_dominant: boolean;
  mean_vorticity_s: number;
  turbulence_samples: number;
  mean_u_rms_ms: number;
  turbulence_intensity_pct: number;
  torque_available?: boolean;
  shaft_power_available?: boolean;
  torque_z_nm: number | null;
  shaft_power_w: number | null;
  air_power_w: number;
  efficiency_valid: boolean;
  efficiency_pct: number | null;
  efficiency_unavailable_reason?: string;
  radial_profile_ax_ms: number[];
  init_time_s: number;
  compute_time_s: number;
  export_time_s: number;
  total_time_s: number;
  mlups_peak: number;
  mlups_avg: number;
  vram_allocated_mb: number;
}

export interface AeroFanRunResult {
  slot_key: string;
  slot: string;
  name: string;
  normalization: any;
  sdf_type: number;
  metrics: AeroFanMetrics;
  slice_available: boolean;
  png_frames: string[];
}

export interface AeroSliceData {
  nx: number;
  nz: number;
  dx_mm: number;
  center_x: number;
  center_z: number;
  radius_cells: number;
  z_up: number;
  z_down: number;
  ux: number[];
  uz: number[];
  speed: number[];
  p_static: number[];
  vorticity_y: number[];
  solid: number[];
}

export interface AeroBenchmarkRecord {
  id: string;
  name: string;
  created_at: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  current_stage: string;
  completed_fans: number;
  error_message?: string | null;
  config: AeroBenchmarkConfig;
  models: Record<string, AeroFanModel>;
  results: {
    run_id?: string;
    timestamp?: string;
    solver_version?: string;
    comparison_mode?: string;
    rpm_magnitude?: number;
    tip_speed_ms?: number;
    normalization_table?: AeroNormRow[];
    fans?: Record<string, AeroFanRunResult>;
    ranking_and_insights?: {
      individual_rankings: Record<string, any>;
      multi_objective_ranking: {
        normalized_weights: Record<string, number>;
        excluded_unavailable_metrics: string[];
        ranking: Array<{
          slot_key: string;
          name: string;
          composite_score: number;
          metric_scores: Record<string, number>;
          rank: number;
        }>;
      };
      insights: string[];
    };
  };
  log_tail?: string;
}
