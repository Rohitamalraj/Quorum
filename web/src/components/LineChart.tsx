"use client";
// Small dependency-free line chart: one y-axis, 2px lines, end labels, legend,
// optional threshold rule, crosshair + tooltip on hover, and a table view.
import { useMemo, useRef, useState } from "react";

export interface Series {
  id: string;
  label: string;
  /** CSS colour, ideally a --series-N variable. */
  color: string;
  points: { x: number; y: number }[];
  dashed?: boolean;
}

interface Props {
  series: Series[];
  formatX: (x: number) => string;
  formatY: (y: number) => string;
  threshold?: { y: number; label: string };
  /** Vertical marker, e.g. "now" or a deadline. */
  marker?: { x: number; label: string };
  height?: number;
  yMax?: number;
  ariaLabel: string;
}

const W = 720;
const PAD = { top: 14, right: 120, bottom: 28, left: 56 };

function niceTicks(max: number, count = 4) {
  if (max <= 0) return [0];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const ticks = [0];
  // Keep adding steps until the top tick clears the data, so nothing is clipped.
  while (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

export function LineChart({ series, formatX, formatY, threshold, marker, height = 260, yMax, ariaLabel }: Props) {
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);

  const all = series.flatMap((s) => s.points);
  const xMin = Math.min(...all.map((p) => p.x));
  const xMax = Math.max(...all.map((p) => p.x));
  const dataMax = Math.max(...all.map((p) => p.y), threshold?.y ?? 0);
  const ticks = useMemo(() => niceTicks((yMax ?? dataMax) * 1.02), [yMax, dataMax]);
  const top = ticks[ticks.length - 1] || 1;

  const iw = W - PAD.left - PAD.right;
  const ih = height - PAD.top - PAD.bottom;
  // Rounded so server and client render identical attributes (hydration).
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const sx = (x: number) => r1(PAD.left + ((x - xMin) / (xMax - xMin || 1)) * iw);
  const sy = (y: number) => r1(PAD.top + ih - (Math.min(y, top) / top) * ih);

  // Hover snaps to the nearest sample of the first series.
  const xs = series[0]?.points.map((p) => p.x) ?? [];
  const nearestIdx = hoverX === null ? null
    : xs.reduce((best, x, i) => (Math.abs(x - hoverX) < Math.abs(xs[best] - hoverX) ? i : best), 0);

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const r = svgRef.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    if (px < PAD.left || px > PAD.left + iw) return setHoverX(null);
    setHoverX(xMin + ((px - PAD.left) / iw) * (xMax - xMin));
  }

  // End labels: nudge apart so they never collide.
  const ends = series.map((s) => ({ s, y: sy(s.points[s.points.length - 1]?.y ?? 0) }))
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 14) ends[i].y = ends[i - 1].y + 14;

  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => xMin + f * (xMax - xMin));

  return (
    <figure className="chart">
      {series.length >= 2 && (
        <div className="legend">
          {series.map((s) => (
            <span key={s.id}>
              <svg width="18" height="8" aria-hidden><line x1="0" y1="4" x2="18" y2="4" stroke={s.color} strokeWidth="2" strokeDasharray={s.dashed ? "4 3" : undefined} /></svg>
              {s.label}
            </span>
          ))}
          <button className="linkish" onClick={() => setShowTable((v) => !v)}>{showTable ? "Show chart" : "Show table"}</button>
        </div>
      )}
      {showTable ? (
        <table className="data-table">
          <thead><tr><th>{"Time"}</th>{series.map((s) => <th key={s.id}>{s.label}</th>)}</tr></thead>
          <tbody>
            {xs.filter((_, i) => i % Math.max(1, Math.floor(xs.length / 12)) === 0).map((x) => (
              <tr key={x}>
                <td>{formatX(x)}</td>
                {series.map((s) => {
                  const p = s.points.reduce((b, q) => (Math.abs(q.x - x) < Math.abs(b.x - x) ? q : b), s.points[0]);
                  return <td key={s.id}>{formatY(p.y)}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <svg ref={svgRef} viewBox={`0 0 ${W} ${height}`} role="img" aria-label={ariaLabel}
             onPointerMove={onMove} onPointerLeave={() => setHoverX(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={PAD.left + iw} y1={sy(t)} y2={sy(t)} className="grid" />
              <text x={PAD.left - 8} y={sy(t)} className="tick" textAnchor="end" dominantBaseline="middle">{formatY(t)}</text>
            </g>
          ))}
          {xTicks.map((x, i) => (
            <text key={i} x={sx(x)} y={height - 8} className="tick" textAnchor={i === 0 ? "start" : i === 4 ? "end" : "middle"}>{formatX(x)}</text>
          ))}
          {threshold && (
            <g>
              <line x1={PAD.left} x2={PAD.left + iw} y1={sy(threshold.y)} y2={sy(threshold.y)} className="threshold" />
              {/* Inside the plot, above the rule, so it never collides with series end labels. */}
              <text x={PAD.left + 6} y={sy(threshold.y) - 6} className="tick strong">{threshold.label}</text>
            </g>
          )}
          {marker && marker.x >= xMin && marker.x <= xMax && (
            <g>
              <line x1={sx(marker.x)} x2={sx(marker.x)} y1={PAD.top} y2={PAD.top + ih} className="marker" />
              <text x={sx(marker.x) + 4} y={PAD.top + 10} className="tick">{marker.label}</text>
            </g>
          )}
          {series.map((s) => (
            <path key={s.id} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round"
                  strokeDasharray={s.dashed ? "5 4" : undefined}
                  d={s.points.map((p, i) => `${i ? "L" : "M"}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join("")} />
          ))}
          {ends.map(({ s, y }) => (
            <text key={s.id} x={PAD.left + iw + 6} y={y} className="tick end-label" dominantBaseline="middle">{s.label}</text>
          ))}
          {nearestIdx !== null && (
            <g pointerEvents="none">
              <line x1={sx(xs[nearestIdx])} x2={sx(xs[nearestIdx])} y1={PAD.top} y2={PAD.top + ih} className="crosshair" />
              {series.map((s) => s.points[nearestIdx] && (
                <circle key={s.id} cx={sx(s.points[nearestIdx].x)} cy={sy(s.points[nearestIdx].y)} r={4}
                        fill={s.color} stroke="var(--panel)" strokeWidth={2} />
              ))}
            </g>
          )}
        </svg>
      )}
      {nearestIdx !== null && !showTable && (
        <div className="tooltip" style={{ left: `${(sx(xs[nearestIdx]) / W) * 100}%` }}>
          <div className="tt-x">{formatX(xs[nearestIdx])}</div>
          {series.map((s) => s.points[nearestIdx] && (
            <div key={s.id} className="tt-row">
              <span className="sw" style={{ background: s.color }} />{s.label}<strong>{formatY(s.points[nearestIdx].y)}</strong>
            </div>
          ))}
        </div>
      )}
    </figure>
  );
}
