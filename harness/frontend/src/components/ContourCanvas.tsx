import React, { useEffect, useRef } from 'react';
import { AeroSliceData } from '../types';

export type ContourFieldMode = 'speed' | 'p_static' | 'vorticity_y';

interface ContourCanvasProps {
  slice: AeroSliceData | null | undefined;
  fieldMode: ContourFieldMode;
  showStreamlines: boolean;
  globalMin: number;
  globalMax: number;
  title: string;
}

// Smooth Viridis-like / Plasma scientific colormap
function mapColor(t: number, mode: ContourFieldMode): [number, number, number] {
  const x = Math.max(0, Math.min(1, t));
  if (mode === 'p_static' || mode === 'vorticity_y') {
    // Diverging Blue - White/Slate - Red/Amber
    if (x < 0.5) {
      const s = x * 2;
      return [
        Math.round(25 + s * 200),
        Math.round(90 + s * 145),
        Math.round(225 + s * 25)
      ];
    } else {
      const s = (x - 0.5) * 2;
      return [
        Math.round(225 + s * 25),
        Math.round(235 - s * 170),
        Math.round(250 - s * 210)
      ];
    }
  }
  // Turbo-style high contrast velocity magnitude (dark navy -> cyan -> yellow -> red)
  if (x < 0.33) {
    const s = x / 0.33;
    return [Math.round(14 + s * 15), Math.round(28 + s * 170), Math.round(95 + s * 145)];
  } else if (x < 0.66) {
    const s = (x - 0.33) / 0.33;
    return [Math.round(29 + s * 215), Math.round(198 + s * 35), Math.round(240 - s * 195)];
  } else {
    const s = (x - 0.66) / 0.34;
    return [Math.round(244 + s * 10), Math.round(233 - s * 175), Math.round(45 - s * 20)];
  }
}

export const ContourCanvas: React.FC<ContourCanvasProps> = ({
  slice,
  fieldMode,
  showStreamlines,
  globalMin,
  globalMax,
  title
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !slice) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { nx, nz, solid, ux, uz } = slice;
    const values = slice[fieldMode];
    if (!values || values.length !== nx * nz) return;

    // Render raw grid into offscreen canvas, then draw smoothly scaled onto display canvas
    const off = document.createElement('canvas');
    off.width = nx;
    off.height = nz;
    const offCtx = off.getContext('2d')!;
    const imgData = offCtx.createImageData(nx, nz);

    const span = Math.max(globalMax - globalMin, 1e-6);

    for (let z = 0; z < nz; z++) {
      // Flip Z vertically so +Z (upstream intake) is at top and -Z (downstream exhaust) at bottom
      const canvasY = nz - 1 - z;
      for (let x = 0; x < nx; x++) {
        const srcIdx = z * nx + x;
        const dstIdx = (canvasY * nx + x) * 4;

        if (solid[srcIdx] === 1) {
          imgData.data[dstIdx] = 226;
          imgData.data[dstIdx + 1] = 232;
          imgData.data[dstIdx + 2] = 240;
          imgData.data[dstIdx + 3] = 255;
        } else {
          const norm = (values[srcIdx] - globalMin) / span;
          const [r, g, b] = mapColor(norm, fieldMode);
          imgData.data[dstIdx] = r;
          imgData.data[dstIdx + 1] = g;
          imgData.data[dstIdx + 2] = b;
          imgData.data[dstIdx + 3] = 255;
        }
      }
    }
    offCtx.putImageData(imgData, 0, 0);

    const W = canvas.width;
    const H = canvas.height;
    ctx.imageSmoothingEnabled = true;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(off, 0, 0, W, H);

    // Draw upstream & downstream measurement plane dashed indicators
    const drawPlaneLine = (zPlane: number, label: string, color: string) => {
      const py = ((nz - 1 - zPlane) / (nz - 1)) * H;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(W, py);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = '10px monospace';
      ctx.fillText(label, 6, Math.max(11, py - 4));
      ctx.restore();
    };
    drawPlaneLine(slice.z_up, 'Upstream Intake Plane', 'rgba(255,255,255,0.75)');
    drawPlaneLine(slice.z_down, 'Downstream Plane', 'rgba(56,189,248,0.85)');

    // Overlay RK2 integrated velocity streamlines
    if (showStreamlines) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1.1;

      const sampleU = (gx: number, gz: number): [number, number] => {
        const ix = Math.max(0, Math.min(nx - 1, Math.round(gx)));
        const iz = Math.max(0, Math.min(nz - 1, Math.round(gz)));
        const idx = iz * nx + ix;
        if (solid[idx] === 1) return [0, 0];
        return [ux[idx], uz[idx]];
      };

      const seedXCount = 11;
      const seedZRows = [Math.floor(nz * 0.85), Math.floor(nz * 0.62), Math.floor(nz * 0.35)];

      for (const sz of seedZRows) {
        for (let i = 1; i <= seedXCount; i++) {
          let px = (i / (seedXCount + 1)) * (nx - 2) + 1;
          let pz = sz;
          ctx.beginPath();
          ctx.moveTo((px / (nx - 1)) * W, ((nz - 1 - pz) / (nz - 1)) * H);
          for (let step = 0; step < 36; step++) {
            const [vx, vz] = sampleU(px, pz);
            const mag = Math.sqrt(vx * vx + vz * vz);
            if (mag < 1e-4) break;
            px += (vx / mag) * 1.4;
            pz += (vz / mag) * 1.4;
            if (px < 1 || px >= nx - 1 || pz < 1 || pz >= nz - 1) break;
            ctx.lineTo((px / (nx - 1)) * W, ((nz - 1 - pz) / (nz - 1)) * H);
          }
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }, [slice, fieldMode, showStreamlines, globalMin, globalMax]);

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2">
      <div className="text-xs font-bold text-slate-200 flex items-center justify-between">
        <span className="truncate">{title}</span>
        <span className="text-[10px] font-mono text-slate-400">
          {slice ? `${slice.nx}×${slice.nz} XZ` : '—'}
        </span>
      </div>
      {slice ? (
        <canvas
          ref={canvasRef}
          width={280}
          height={320}
          className="w-full rounded-lg border border-slate-800 bg-slate-900"
        />
      ) : (
        <div className="h-[320px] flex items-center justify-center text-xs text-slate-500 font-mono">
          Run simulation to inspect slice
        </div>
      )}
    </div>
  );
};
