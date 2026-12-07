import React, { useEffect, useRef, useState } from 'react';
import { AeroMeshPreview } from '../types';

interface MeshPreview3DProps {
  preview: AeroMeshPreview | null | undefined;
  title?: string;
  accentColor?: string;
  scaleRatio?: number; // relative normalized scale indicator
  height?: number;
}

export const MeshPreview3D: React.FC<MeshPreview3DProps> = ({
  preview,
  accentColor = '#22d3ee',
  scaleRatio = 1.0,
  height = 175
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rot, setRot] = useState({ yaw: 0.65, pitch: 0.58 });
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, w, h);

    // Subtle polar reference grid
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.36, 0, Math.PI * 2);
    ctx.stroke();

    if (!preview || !preview.vertices || preview.vertices.length < 9) {
      ctx.fillStyle = '#64748b';
      ctx.font = '11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('No Mesh Preview Available', w / 2, h / 2);
      return;
    }

    const verts = preview.vertices;
    const norms = preview.normals;
    const triCount = Math.floor(verts.length / 9);

    // Compute bounding radius for auto-fit
    let maxR = 1e-6;
    let cx = 0, cy = 0, cz = 0;
    const ptCount = triCount * 3;
    for (let i = 0; i < ptCount; i++) {
      cx += verts[i * 3];
      cy += verts[i * 3 + 1];
      cz += verts[i * 3 + 2];
    }
    cx /= ptCount;
    cy /= ptCount;
    cz /= ptCount;

    for (let i = 0; i < ptCount; i++) {
      const dx = verts[i * 3] - cx;
      const dy = verts[i * 3 + 1] - cy;
      const dz = verts[i * 3 + 2] - cz;
      const r = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (r > maxR) maxR = r;
    }

    const cyaw = Math.cos(rot.yaw), syaw = Math.sin(rot.yaw);
    const cpitch = Math.cos(rot.pitch), spitch = Math.sin(rot.pitch);
    const viewScale = (Math.min(w, h) * 0.38 * Math.max(0.55, Math.min(1.15, scaleRatio))) / maxR;

    // Project & depth-sort triangles (Painter's algorithm)
    const drawList: Array<{
      x0: number; y0: number;
      x1: number; y1: number;
      x2: number; y2: number;
      zAvg: number;
      shade: number;
    }> = [];

    // Light direction in camera space
    const lx = 0.35, ly = -0.55, lz = 0.76;

    const project = (vx: number, vy: number, vz: number) => {
      const x = vx - cx;
      const y = vy - cy;
      const z = vz - cz;
      // Rotate around Z (yaw) then X (pitch)
      const rx = x * cyaw - y * syaw;
      const ry0 = x * syaw + y * cyaw;
      const ry = ry0 * cpitch - z * spitch;
      const rz = ry0 * spitch + z * cpitch;
      return {
        sx: w / 2 + rx * viewScale,
        sy: h / 2 - ry * viewScale,
        depth: rz
      };
    };

    for (let t = 0; t < triCount; t++) {
      const i9 = t * 9;
      const p0 = project(verts[i9], verts[i9 + 1], verts[i9 + 2]);
      const p1 = project(verts[i9 + 3], verts[i9 + 4], verts[i9 + 5]);
      const p2 = project(verts[i9 + 6], verts[i9 + 7], verts[i9 + 8]);

      const i3 = t * 3;
      const nx = norms[i3], ny = norms[i3 + 1], nz = norms[i3 + 2];
      const rnx = nx * cyaw - ny * syaw;
      const rny0 = nx * syaw + ny * cyaw;
      const rny = rny0 * cpitch - nz * spitch;
      const rnz = rny0 * spitch + nz * cpitch;

      const dot = Math.abs(rnx * lx + rny * ly + rnz * lz);
      const shade = 0.25 + 0.75 * dot;

      drawList.push({
        x0: p0.sx, y0: p0.sy,
        x1: p1.sx, y1: p1.sy,
        x2: p2.sx, y2: p2.sy,
        zAvg: (p0.depth + p1.depth + p2.depth) / 3,
        shade
      });
    }

    drawList.sort((a, b) => a.zAvg - b.zAvg);

    // Parse hex accentColor to RGB
    const hex = accentColor.replace('#', '');
    const br = parseInt(hex.slice(0, 2), 16) || 34;
    const bg = parseInt(hex.slice(2, 4), 16) || 211;
    const bb = parseInt(hex.slice(4, 6), 16) || 238;

    for (const tri of drawList) {
      const r = Math.min(255, Math.round(br * tri.shade));
      const g = Math.min(255, Math.round(bg * tri.shade));
      const b = Math.min(255, Math.round(bb * tri.shade));
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.beginPath();
      ctx.moveTo(tri.x0, tri.y0);
      ctx.lineTo(tri.x1, tri.y1);
      ctx.lineTo(tri.x2, tri.y2);
      ctx.closePath();
      ctx.fill();
    }

    // Z rotation axis hint
    ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
    ctx.font = '10px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`Tris: ${preview.triangle_count_total.toLocaleString()} (drag to rotate)`, 8, h - 8);
  }, [preview, rot, accentColor, scaleRatio]);

  return (
    <canvas
      ref={canvasRef}
      width={340}
      height={height}
      onMouseDown={(e) => {
        dragRef.current = { active: true, x: e.clientX, y: e.clientY };
      }}
      onMouseMove={(e) => {
        if (!dragRef.current.active) return;
        const dx = e.clientX - dragRef.current.x;
        const dy = e.clientY - dragRef.current.y;
        dragRef.current = { active: true, x: e.clientX, y: e.clientY };
        setRot((r) => ({
          yaw: r.yaw + dx * 0.012,
          pitch: Math.max(-1.45, Math.min(1.45, r.pitch + dy * 0.012))
        }));
      }}
      onMouseUp={() => { dragRef.current.active = false; }}
      onMouseLeave={() => { dragRef.current.active = false; }}
      className="w-full rounded-xl border border-slate-800 cursor-grab active:cursor-grabbing bg-[#070b14]"
    />
  );
};
