import React, { useMemo, useState } from 'react';
import { DeckConfig, SessionRecord } from '../engine/types';

export type ConvergenceMode = 'time' | 'session' | 'debt';

interface ConvergenceChartProps {
  decks: DeckConfig[];
  sessions: SessionRecord[];
  mode: ConvergenceMode;
  onModeChange: (mode: ConvergenceMode) => void;
  onSelectSession?: (sessionIndex: number) => void;
}

export const ConvergenceChart: React.FC<ConvergenceChartProps> = ({
  decks,
  sessions,
  mode,
  onModeChange,
  onSelectSession,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 820;
  const height = 290;
  const padLeft = 52;
  const padRight = 22;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  // Downsample indices cleanly if sessions > 260 so SVG stays razor-sharp and instant
  const sampleIndices = useMemo(() => {
    const n = sessions.length;
    if (n === 0) return [];
    if (n <= 260) return Array.from({ length: n }, (_, i) => i);
    const step = (n - 1) / 259;
    const out: number[] = [];
    for (let i = 0; i < 260; i++) {
      out.push(Math.round(i * step));
    }
    return out;
  }, [sessions.length]);

  const { yMin, yMax, yTicks } = useMemo(() => {
    if (mode === 'debt') {
      let minV = -0.15;
      let maxV = 0.15;
      for (const idx of sampleIndices) {
        const s = sessions[idx];
        for (const d of s.debts) {
          if (d.debt < minV) minV = d.debt;
          if (d.debt > maxV) maxV = d.debt;
        }
      }
      const bound = Math.max(Math.abs(minV), Math.abs(maxV), 0.1);
      const nice = Math.ceil(bound * 10) / 10;
      return {
        yMin: -nice,
        yMax: nice,
        yTicks: [-nice, -nice / 2, 0, nice / 2, nice],
      };
    }

    let maxProp = 0.6;
    for (const deck of decks) {
      const target = mode === 'time' ? deck.timeProportion : deck.sessionProportion;
      if (target > maxProp) maxProp = target;
    }
    for (const idx of sampleIndices) {
      const s = sessions[idx];
      for (const deck of decks) {
        const p = s.postSessionProportions[deck.id];
        if (!p) continue;
        const val = mode === 'time' ? p.timeProp : p.sessionProp;
        if (val > maxProp) maxProp = val;
      }
    }
    const top = Math.min(1, Math.ceil(maxProp * 5) / 5 + 0.05);
    const roundedTop = Math.min(1, Math.max(0.4, Math.ceil(top * 10) / 10));
    return {
      yMin: 0,
      yMax: roundedTop,
      yTicks: [0, roundedTop * 0.25, roundedTop * 0.5, roundedTop * 0.75, roundedTop],
    };
  }, [decks, mode, sampleIndices, sessions]);

  const xScale = (samplePos: number) => {
    if (sampleIndices.length <= 1) return padLeft + plotW / 2;
    return padLeft + (samplePos / (sampleIndices.length - 1)) * plotW;
  };

  const yScale = (val: number) => {
    const ratio = (val - yMin) / (yMax - yMin || 1);
    return padTop + plotH - Math.max(0, Math.min(1, ratio)) * plotH;
  };

  const seriesPaths = useMemo(() => {
    return decks.map((deck) => {
      if (sampleIndices.length === 0) return { deck, path: '' };
      const pts = sampleIndices.map((sIdx, i) => {
        const s = sessions[sIdx];
        let val = 0;
        if (mode === 'debt') {
          val = s.debts.find((d) => d.deckId === deck.id)?.debt ?? 0;
        } else {
          const p = s.postSessionProportions[deck.id];
          val = p ? (mode === 'time' ? p.timeProp : p.sessionProp) : 0;
        }
        return `${i === 0 ? 'M' : 'L'} ${xScale(i).toFixed(1)} ${yScale(val).toFixed(1)}`;
      });
      return { deck, path: pts.join(' ') };
    });
  }, [decks, mode, sampleIndices, sessions, yMin, yMax]);

  const xTicks = useMemo(() => {
    const n = sessions.length;
    if (n === 0) return [];
    if (n <= 5) {
      return sampleIndices.map((sIdx, i) => ({ x: xScale(i), label: `#${sIdx + 1}` }));
    }
    const steps = 5;
    const ticks: Array<{ x: number; label: string }> = [];
    for (let k = 0; k <= steps; k++) {
      const pos = Math.round((k / steps) * (sampleIndices.length - 1));
      ticks.push({
        x: xScale(pos),
        label: `#${sampleIndices[pos] + 1}`,
      });
    }
    return ticks;
  }, [sampleIndices, sessions.length]);

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (sampleIndices.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    const clamped = Math.max(padLeft, Math.min(width - padRight, relX));
    const ratio = (clamped - padLeft) / plotW;
    const pos = Math.round(ratio * Math.max(0, sampleIndices.length - 1));
    setHoverIdx(pos);
  };

  const hoveredSession =
    hoverIdx !== null && sampleIndices[hoverIdx] !== undefined
      ? sessions[sampleIndices[hoverIdx]]
      : null;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {mode === 'time'
              ? 'Time Share Convergence vs. Target'
              : mode === 'session'
                ? 'Session Share Convergence vs. Target'
                : 'DRR Deficit (Debt) Trajectory'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {mode === 'debt'
              ? 'Pre-selection debt per deck at each step · solid curves oscillate around 0.00 equilibrium'
              : 'Solid lines track empirical share · dashed lines indicate configured deck targets'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
          {(
            [
              { id: 'time', label: 'Time Share' },
              { id: 'session', label: 'Session Share' },
              { id: 'debt', label: 'DRR Debt' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onModeChange(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                mode === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 mb-3 text-xs text-slate-600">
        {decks.map((deck) => {
          const targetVal = mode === 'time' ? deck.timeProportion : deck.sessionProportion;
          return (
            <div key={deck.id} className="flex items-center gap-2">
              <span
                className="inline-block w-3 h-0.5 shrink-0"
                style={{ backgroundColor: deck.color }}
                aria-hidden="true"
              />
              <span className="font-medium text-slate-800">{deck.name}</span>
              {mode !== 'debt' ? (
                <span className="font-mono tabular-nums text-slate-500">
                  target {(targetVal * 100).toFixed(0)}%
                </span>
              ) : (
                <span className="font-mono tabular-nums text-slate-500">
                  λ={deck.lambda.toFixed(2)}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto block cursor-crosshair select-none"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
          onClick={() => {
            if (hoveredSession && onSelectSession) {
              onSelectSession(hoveredSession.index);
            }
          }}
        >
          {/* Horizontal grid & Y axis labels */}
          {yTicks.map((tick, idx) => {
            const y = yScale(tick);
            const isZero = mode === 'debt' && Math.abs(tick) < 1e-6;
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke={isZero ? '#94A3B8' : '#E2E8F0'}
                  strokeWidth={isZero ? 1.25 : 1}
                  strokeDasharray={isZero ? undefined : '2 3'}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-500 font-mono text-[10px]"
                >
                  {mode === 'debt'
                    ? `${tick >= 0 ? '+' : ''}${tick.toFixed(2)}`
                    : `${(tick * 100).toFixed(0)}%`}
                </text>
              </g>
            );
          })}

          {/* Dashed target lines for time/session mode */}
          {mode !== 'debt' &&
            decks.map((deck) => {
              const target = mode === 'time' ? deck.timeProportion : deck.sessionProportion;
              if (target > yMax) return null;
              const y = yScale(target);
              return (
                <line
                  key={`target-${deck.id}`}
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke={deck.color}
                  strokeOpacity={0.55}
                  strokeWidth={1.25}
                  strokeDasharray="5 4"
                />
              );
            })}

          {/* X axis labels */}
          {xTicks.map((t, i) => (
            <text
              key={i}
              x={t.x}
              y={height - 10}
              textAnchor="middle"
              className="fill-slate-500 font-mono text-[10px]"
            >
              {t.label}
            </text>
          ))}

          {/* Series lines */}
          {seriesPaths.map(({ deck, path }) =>
            path ? (
              <path
                key={deck.id}
                d={path}
                fill="none"
                stroke={deck.color}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ) : null,
          )}

          {/* Crosshair vertical line & active points */}
          {hoverIdx !== null && hoveredSession && (
            <g>
              <line
                x1={xScale(hoverIdx)}
                y1={padTop}
                x2={xScale(hoverIdx)}
                y2={padTop + plotH}
                stroke="#475569"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              {decks.map((deck) => {
                let val = 0;
                if (mode === 'debt') {
                  val = hoveredSession.debts.find((d) => d.deckId === deck.id)?.debt ?? 0;
                } else {
                  const p = hoveredSession.postSessionProportions[deck.id];
                  val = p ? (mode === 'time' ? p.timeProp : p.sessionProp) : 0;
                }
                return (
                  <circle
                    key={`pt-${deck.id}`}
                    cx={xScale(hoverIdx)}
                    cy={yScale(val)}
                    r={3.5}
                    fill={deck.color}
                    stroke="#FFFFFF"
                    strokeWidth={1.5}
                  />
                );
              })}
            </g>
          )}

          {/* Empty state overlay */}
          {sessions.length === 0 && (
            <text
              x={padLeft + plotW / 2}
              y={padTop + plotH / 2}
              textAnchor="middle"
              className="fill-slate-400 text-xs font-medium"
            >
              Run or step the simulation to observe convergence trajectories
            </text>
          )}
        </svg>

        {/* Monospace crosshair HUD */}
        {hoveredSession && (
          <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums text-slate-600">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-900">
                Session #{hoveredSession.index}
              </span>
              <span aria-hidden="true">·</span>
              <span>Day {hoveredSession.dayNumber}</span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-800">Picked: {hoveredSession.deckName}</span>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              {decks.map((deck) => {
                if (mode === 'debt') {
                  const d = hoveredSession.debts.find((x) => x.deckId === deck.id)?.debt ?? 0;
                  return (
                    <span key={deck.id} className="flex items-center gap-1.5">
                      <span
                        className="inline-block w-2 h-2 rounded-xs"
                        style={{ backgroundColor: deck.color }}
                      />
                      <span>{deck.id}:</span>
                      <span className="font-medium text-slate-900">
                        {d >= 0 ? '+' : ''}
                        {d.toFixed(3)}
                      </span>
                    </span>
                  );
                }
                const p = hoveredSession.postSessionProportions[deck.id];
                const val = p ? (mode === 'time' ? p.timeProp : p.sessionProp) : 0;
                return (
                  <span key={deck.id} className="flex items-center gap-1.5">
                    <span
                      className="inline-block w-2 h-2 rounded-xs"
                      style={{ backgroundColor: deck.color }}
                    />
                    <span>{deck.id}:</span>
                    <span className="font-medium text-slate-900">{(val * 100).toFixed(1)}%</span>
                  </span>
                );
              })}
              <span className="text-slate-400">Click to inspect</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
