import React, { useMemo, useState } from 'react';
import { DAY_MS, fsrs7 } from '../engine/scrollScheduler';
import { CardItem } from '../engine/types';

interface ForgettingCurveChartProps {
  card: CardItem;
  simTimeMs: number;
  desiredRetention: number;
}

export const ForgettingCurveChart: React.FC<ForgettingCurveChartProps> = ({
  card,
  simTimeMs,
  desiredRetention,
}) => {
  const [hoverDay, setHoverDay] = useState<number | null>(null);

  const width = 540;
  const height = 220;
  const padLeft = 44;
  const padRight = 18;
  const padTop = 14;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const state = card.fsrsState;
  const currentElapsedDays =
    card.lastReviewMs !== null ? Math.max(0, (simTimeMs - card.lastReviewMs) / DAY_MS) : 0;

  const horizonDays = useMemo(() => {
    if (!state) return 14;
    const nextIvl = fsrs7.next_interval(state, desiredRetention);
    return Math.max(7, Math.min(365, Math.ceil(Math.max(nextIvl * 2.2, currentElapsedDays * 1.4, 7))));
  }, [state, desiredRetention, currentElapsedDays]);

  const samples = useMemo(() => {
    if (!state) return [];
    const count = 90;
    const pts: Array<{ t: number; r: number; slow: number; fast: number; deriv: number }> = [];
    for (let i = 0; i <= count; i++) {
      const t = (i / count) * horizonDays;
      const c = fsrs7.curve(t, state);
      pts.push({
        t,
        r: c.retrievability,
        slow: c.slow,
        fast: c.fast,
        deriv: c.derivative,
      });
    }
    return pts;
  }, [state, horizonDays]);

  const xScale = (day: number) => padLeft + (Math.min(day, horizonDays) / horizonDays) * plotW;
  const yScale = (val: number) => padTop + plotH - Math.max(0, Math.min(1, val)) * plotH;

  const toPath = (extractor: (p: (typeof samples)[number]) => number) =>
    samples
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xScale(p.t).toFixed(1)} ${yScale(extractor(p)).toFixed(1)}`)
      .join(' ');

  if (!state) {
    return (
      <div className="border border-slate-200 rounded-md bg-slate-50/70 p-6 text-center">
        <p className="text-sm font-medium text-slate-700">New Card — No FSRS-7 Memory State Yet</p>
        <p className="text-xs text-slate-500 mt-1">
          Dual-trace stability (S, S_fast) and forgetting curve initialize on this card&apos;s first simulated review.
        </p>
      </div>
    );
  }

  const currentCurve = fsrs7.curve(currentElapsedDays, state);
  const hoveredCurve = hoverDay !== null ? fsrs7.curve(hoverDay, state) : null;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    const clamped = Math.max(padLeft, Math.min(width - padRight, relX));
    const day = ((clamped - padLeft) / plotW) * horizonDays;
    setHoverDay(day);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-xs text-slate-600">
        <span className="font-medium text-slate-800">FSRS-7 Dual-Trace Forgetting Curve</span>
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-3 h-0.5 bg-[#2563EB]" />
            <span>Combined R(t)</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-3 h-0.5 border-t border-dashed border-[#0D9488]" />
            <span>Slow Trace</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-3 h-0.5 border-t border-dotted border-[#D97706]" />
            <span>Fast Trace</span>
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block border border-slate-200 rounded-md bg-white cursor-crosshair select-none"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverDay(null)}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
          const y = yScale(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#E2E8F0"
                strokeDasharray="2 3"
              />
              <text
                x={padLeft - 6}
                y={y + 3.5}
                textAnchor="end"
                className="fill-slate-500 font-mono text-[10px]"
              >
                {(tick * 100).toFixed(0)}%
              </text>
            </g>
          );
        })}

        {/* Desired retention target line */}
        <line
          x1={padLeft}
          y1={yScale(desiredRetention)}
          x2={width - padRight}
          y2={yScale(desiredRetention)}
          stroke="#94A3B8"
          strokeWidth={1}
          strokeDasharray="4 3"
        />
        <text
          x={width - padRight - 2}
          y={yScale(desiredRetention) - 4}
          textAnchor="end"
          className="fill-slate-500 font-mono text-[9px]"
        >
          R* = {(desiredRetention * 100).toFixed(0)}%
        </text>

        {/* X axis ticks */}
        {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
          const d = frac * horizonDays;
          return (
            <text
              key={frac}
              x={xScale(d)}
              y={height - 8}
              textAnchor="middle"
              className="fill-slate-500 font-mono text-[10px]"
            >
              {d.toFixed(d < 10 ? 1 : 0)}d
            </text>
          );
        })}

        {/* Fast trace */}
        <path
          d={toPath((p) => p.fast)}
          fill="none"
          stroke="#D97706"
          strokeWidth={1.5}
          strokeDasharray="2 3"
        />
        {/* Slow trace */}
        <path
          d={toPath((p) => p.slow)}
          fill="none"
          stroke="#0D9488"
          strokeWidth={1.5}
          strokeDasharray="5 3"
        />
        {/* Combined Retrievability */}
        <path
          d={toPath((p) => p.r)}
          fill="none"
          stroke="#2563EB"
          strokeWidth={2.25}
        />

        {/* Current simulated clock marker */}
        {currentElapsedDays <= horizonDays && (
          <g>
            <line
              x1={xScale(currentElapsedDays)}
              y1={padTop}
              x2={xScale(currentElapsedDays)}
              y2={padTop + plotH}
              stroke="#0F172A"
              strokeWidth={1}
              strokeDasharray="2 2"
            />
            <circle
              cx={xScale(currentElapsedDays)}
              cy={yScale(currentCurve.retrievability)}
              r={4}
              fill="#0F172A"
              stroke="#FFFFFF"
              strokeWidth={1.5}
            />
          </g>
        )}

        {/* Hover crosshair */}
        {hoverDay !== null && hoveredCurve && (
          <g>
            <line
              x1={xScale(hoverDay)}
              y1={padTop}
              x2={xScale(hoverDay)}
              y2={padTop + plotH}
              stroke="#2563EB"
              strokeOpacity={0.5}
              strokeWidth={1}
            />
            <circle
              cx={xScale(hoverDay)}
              cy={yScale(hoveredCurve.retrievability)}
              r={3.5}
              fill="#2563EB"
              stroke="#FFFFFF"
              strokeWidth={1.5}
            />
          </g>
        )}
      </svg>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-600">
        {hoverDay !== null && hoveredCurve ? (
          <>
            <span>t = {hoverDay.toFixed(2)} d</span>
            <span>R = {(hoveredCurve.retrievability * 100).toFixed(2)}%</span>
            <span>slow = {(hoveredCurve.slow * 100).toFixed(1)}%</span>
            <span>fast = {(hoveredCurve.fast * 100).toFixed(1)}%</span>
            <span>dR/dt = {hoveredCurve.derivative.toFixed(4)}/d</span>
          </>
        ) : (
          <>
            <span>Now: t = {currentElapsedDays.toFixed(2)} d</span>
            <span>R(now) = {(currentCurve.retrievability * 100).toFixed(2)}%</span>
            <span>slow = {(currentCurve.slow * 100).toFixed(1)}%</span>
            <span>fast = {(currentCurve.fast * 100).toFixed(1)}%</span>
          </>
        )}
      </div>
    </div>
  );
};
