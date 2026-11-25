import uuid
from datetime import datetime
from pathlib import Path
from typing import Optional, Literal
from pydantic import BaseModel, Field, model_validator

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
EXPERIMENTS_DIR = PROJECT_ROOT / "harness" / "experiments"
STL_DIR = PROJECT_ROOT / "stl"

# Supported Fan Meshes
FAN_VARIANTS = {
    "radial_blower": {
        "name": "Radial Blower Fan (11-Blade)",
        "stl_file": "../stl/FAN_Solid_Bottom.stl",
        "description": "Centrifugal impeller with 11 backward-curved blades and solid bottom plate. Sucks fluid axially from above and discharges radially outward."
    },
    "axial_propeller": {
        "name": "Axial Propeller Fan (6-Blade)",
        "stl_file": "../stl/FAN_Axial_6Blade.stl",
        "description": "Axial propeller with 6 twisted aerodynamic blades and central hub. Drives axial airflow perpendicular to rotation plane."
    }
}

# Grid Resolution Presets mapped to VRAM allocation (aspect ratio 3:3:1)
GRID_PRESETS = {
    "small": {
        "label": "Small (~1.5M cells, ~80 MB VRAM)",
        "vram_mb": 80,
        "approx_cells": "166 x 166 x 55 (~1.51M cells)",
        "description": "Fast execution, ideal for parameter sweeps and quick verification."
    },
    "medium": {
        "label": "Medium (~3.5M cells, ~181 MB VRAM)",
        "vram_mb": 181,
        "approx_cells": "218 x 218 x 73 (~3.47M cells)",
        "description": "Standard benchmark resolution, balances detail and speed."
    },
    "large": {
        "label": "Large (~8.0M cells, ~420 MB VRAM)",
        "vram_mb": 420,
        "approx_cells": "290 x 290 x 96 (~8.07M cells)",
        "description": "High resolution, reveals fine turbulent eddies and vortex structures."
    },
    "custom": {
        "label": "Custom Memory Allocation",
        "vram_mb": 181,
        "approx_cells": "Custom resolution",
        "description": "Specify custom VRAM footprint between 40 MB and 1200 MB."
    }
}

class SimulationParams(BaseModel):
    name: str = Field(default="Fan Experiment", max_length=100)
    mesh_variant: Literal["radial_blower", "axial_propeller"] = Field(
        default="radial_blower",
        description="Select from validated 3D fan geometries"
    )
    velocity: float = Field(
        default=0.10,
        ge=0.01,
        le=0.35,
        description="Airflow lattice velocity u (Mach number Ma = u / 0.577, must stay < 0.3 for incompressible LBM)"
    )
    reynolds_number: float = Field(
        default=100000.0,
        ge=1000.0,
        le=2000000.0,
        description="Reynolds number Re, determines kinematic shear viscosity nu = x*u/Re"
    )
    grid_preset: Literal["small", "medium", "large", "custom"] = Field(
        default="medium",
        description="Grid resolution preset"
    )
    vram_mb: int = Field(
        default=181,
        ge=40,
        le=1200,
        description="Target GPU VRAM allocation in MB"
    )
    timesteps: int = Field(
        default=1000,
        ge=50,
        le=50000,
        description="Total simulation time steps to execute"
    )
    dt: int = Field(
        default=10,
        ge=1,
        le=100,
        description="Rotation and revoxelization interval in time steps"
    )
    device_id: int = Field(
        default=0,
        ge=0,
        le=7,
        description="OpenCL GPU Device index"
    )
    headless: bool = Field(
        default=True,
        description="Headless batch mode (auto-starts and exits on completion)"
    )
    export_frames: bool = Field(
        default=True,
        description="Render and export visualization frames"
    )
    export_video_s: float = Field(
        default=1.0,
        ge=0.1,
        le=60.0,
        description="Export sampling scale (1.0 = ~60 frames distributed across total steps)"
    )

    @model_validator(mode="after")
    def apply_preset_and_validate(self):
        if self.grid_preset in ["small", "medium", "large"]:
            self.vram_mb = GRID_PRESETS[self.grid_preset]["vram_mb"]
        
        # Check numerical stability: relaxation time tau = 3*nu + 0.5 must be > 0.50005
        # Characteristic length approx ~ 200 cells for standard aspect ratio
        approx_Nx = 218.0 * ((self.vram_mb / 181.0) ** (1.0 / 3.0))
        nu = (approx_Nx * self.velocity) / self.reynolds_number
        tau = 3.0 * nu + 0.5
        if tau <= 0.50005:
            raise ValueError(f"Selected parameters yield LBM relaxation time tau={tau:.6f} <= 0.50005, which is numerically unstable. Increase velocity or reduce Reynolds number.")
        
        return self

def generate_experiment_id() -> str:
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    short_hash = uuid.uuid4().hex[:6]
    return f"exp_{timestamp}_{short_hash}"

def write_config_file(exp_id: str, params: SimulationParams) -> Path:
    EXPERIMENTS_DIR.mkdir(parents=True, exist_ok=True)
    cfg_file = EXPERIMENTS_DIR / f"{exp_id}.cfg"

    stl_rel_path = FAN_VARIANTS[params.mesh_variant]["stl_file"]

    content = f"""mesh_path = {stl_rel_path}
velocity = {params.velocity:.6f}
Re = {params.reynolds_number:.1f}
vram_mb = {params.vram_mb}
timesteps = {params.timesteps}
dt = {params.dt}
headless = {'true' if params.headless else 'false'}
export_frames = {'true' if params.export_frames else 'false'}
export_video_s = {params.export_video_s:.2f}
"""
    with open(cfg_file, "w", encoding="utf-8") as f:
        f.write(content)

    return cfg_file
