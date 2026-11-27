import React, { useState } from 'react';
import { ConvergenceChart, ConvergenceMode } from './ConvergenceChart';
import { InfoHint } from './InfoHint';
import { DeckConfig, DeckSummaryStats, SessionRecord } from '../engine/types';

interface OverviewStageProps {
  decks: DeckConfig[];
  sessions: SessionRecord[];
  deckStats: DeckSummaryStats[];
  simDay: number;
  onInspectSession: (sessionIndex: number) => void;
}

export const OverviewStage: React.FC<OverviewStageProps> = ({
  decks,
  sessions,
  deckStats,
  simDay,
  onInspectSession,
}) => {
  const [chartMode, setChartMode] = useState<ConvergenceMode>('time');

  const totalSessions = sessions.length;
  const totalStudyMin = sessions.reduce((acc, s) => acc + s.scheduledTimeMs, 0) / 60_000;
  const totalReviews = sessions.reduce((acc, s) => acc + s.reviews.length, 0);
  const totalPassed = sessions.reduce(
    (acc, s) => acc + s.reviews.filter((r) => r.rating > 1).length,
    0,
  );
  const overallRetention = totalReviews > 0 ? (totalPassed / totalReviews) * 100 : null;

  // Mean absolute weighted deficit error across decks
  const meanAbsError =
    totalSessions > 0 && deckStats.length > 0
      ? deckStats.reduce((acc, st) => {
          const deck = decks.find((d) => d.id === st.deckId);
          if (!deck) return acc;
          const weightedErr =
            deck.lambda * Math.abs(st.sessionError) + (1 - deck.lambda) * Math.abs(st.timeError);
          return acc + weightedErr;
        }, 0) / deckStats.length
      : null;

  // Recent 120 sessions for timeline ribbon
  const ribbonSessions = sessions.slice(-120);
  const ribbonTotalMs = ribbonSessions.reduce((acc, s) => acc + s.scheduledTimeMs, 0) || 1;

  return (
    <div className="space-y-6">
      {/* 4-column KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">
            Simulated Sessions
            <InfoHint
              text="Total deck and drill sessions picked by ScrollScheduler. Days advance once daily study budget is filled."
              align="left"
            />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {totalSessions}
            </span>
            <span className="text-xs font-mono text-slate-400">
              day {simDay}
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {totalStudyMin.toFixed(0)} min total scheduled
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">
            Flashcard Reviews
            <InfoHint text="Total individual card reviews simulated with FSRS-7 across all card sessions. Drill sessions do not mutate cards." />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {totalReviews.toLocaleString()}
            </span>
            <span className="text-xs font-mono text-slate-400">FSRS-7</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {sessions.filter((s) => s.deckType === 'drill').length} drill sessions skipped
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">
            Empirical Retention
            <InfoHint text="Share of simulated reviews rated Hard, Good, or Easy (recall probability sampled from each card's live FSRS-7 retrievability R)." />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {overallRetention !== null ? overallRetention.toFixed(1) : '—'}
            </span>
            {overallRetention !== null && (
              <span className="text-xs font-mono text-slate-400">%</span>
            )}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {totalReviews > 0 ? `${totalPassed} pass / ${totalReviews - totalPassed} lapse` : 'No reviews yet'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">
            Mean Weighted Deficit
            <InfoHint
              text="Average absolute gap between each deck's empirical share and target share weighted by λ. Approaches 0 pp as DRR converges."
              align="right"
            />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {meanAbsError !== null ? (meanAbsError * 100).toFixed(2) : '—'}
            </span>
            {meanAbsError !== null && (
              <span className="text-xs font-mono text-slate-400">pp</span>
            )}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            λ · |Δsession| + (1−λ) · |Δtime|
          </div>
        </div>
      </div>

      {/* Main Focal Anchor: Convergence Chart */}
      <ConvergenceChart
        decks={decks}
        sessions={sessions}
        mode={chartMode}
        onModeChange={setChartMode}
        onSelectSession={onInspectSession}
      />

      {/* Scroller Sequence Ribbon */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Scroller Sequence Feed
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {sessions.length > 120
                ? `Showing latest 120 of ${sessions.length} sessions · widths proportional to duration · hatched blocks are drills · click any block to inspect pre-selection pool`
                : 'Chronological deck picks · widths proportional to session duration · hatched blocks are drills · click any block to inspect pre-selection pool'}
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {sessions.length} items
          </span>
        </div>

        {ribbonSessions.length === 0 ? (
          <div className="h-11 border border-dashed border-slate-200 rounded-md flex items-center justify-center text-xs text-slate-400">
            No sessions generated yet
          </div>
        ) : (
          <div className="flex items-stretch h-11 w-full rounded-md overflow-hidden border border-slate-200 bg-slate-50">
            {ribbonSessions.map((s) => {
              const widthPct = (s.scheduledTimeMs / ribbonTotalMs) * 100;
              const isDrill = s.deckType === 'drill';
              return (
                <button
                  key={s.index}
                  type="button"
                  onClick={() => onInspectSession(s.index)}
                  title={`#${s.index} (Day ${s.dayNumber}) · ${s.deckName} [${isDrill ? 'Drill' : `${s.reviews.length} cards`}] · ${(s.scheduledTimeMs / 60_000).toFixed(1)}m · debt ${s.selectedDebt >= 0 ? '+' : ''}${s.selectedDebt.toFixed(3)}`}
                  style={{
                    width: `${widthPct}%`,
                    backgroundColor: s.deckColor,
                    backgroundImage: isDrill
                      ? 'repeating-linear-gradient(135deg, rgba(255,255,255,0.34) 0px, rgba(255,255,255,0.34) 4px, transparent 4px, transparent 8px)'
                      : undefined,
                  }}
                  className="h-full border-r border-white/40 last:border-r-0 hover:opacity-80 focus-visible:outline-2 focus-visible:outline-slate-900 transition-opacity cursor-pointer"
                  aria-label={`Inspect session ${s.index}, ${s.deckName}`}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Deck Convergence & FSRS-7 State Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Deck Deficit Ledger &amp; FSRS-7 Pool Health
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Compares DRR targets against empirical run shares alongside urgency readiness, daily new-card caps, and FSRS-7 memory state
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-500">
                <th className="py-2.5 px-4">Deck</th>
                <th className="py-2.5 px-3 text-right">
                  λ
                  <InfoHint text="0 = track timeProportion only, 1 = track sessionProportion only, 0.5 = equal blend." />
                </th>
                <th className="py-2.5 px-3 text-right">Sessions (Act / Tgt)</th>
                <th className="py-2.5 px-3 text-right">Time (Act / Tgt)</th>
                <th className="py-2.5 px-3 text-right">
                  Next Debt
                  <InfoHint text="Current DRR debt before the next step. Highest eligible debt is picked next." />
                </th>
                <th className="py-2.5 px-3 text-right">
                  Urgency · New/d
                  <InfoHint text="Current urgency-weighted time vs 50% sessionTime eligibility threshold, plus today's introduced new cards vs maxNewPerDay." />
                </th>
                <th className="py-2.5 px-3 text-right">
                  Avg S / S_fast
                  <InfoHint text="FSRS-7 dual-trace memory: slow stability S (days to 90% recall) and intrinsic fast trace S_fast." />
                </th>
                <th className="py-2.5 px-4 text-right">
                  Avg D · Mean R
                  <InfoHint
                    text="Mean card difficulty D (1–10) and mean current retrievability R(t) across reviewed cards."
                    align="right"
                  />
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {decks.map((deck) => {
                const st = deckStats.find((x) => x.deckId === deck.id);
                if (!st) return null;
                const meetsUrgency = st.urgencyScoreMs >= st.eligibilityThresholdMs;
                return (
                  <tr key={deck.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: deck.color }}
                        />
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate">{deck.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {deck.type === 'cards' ? 'Cards' : 'Drill'}
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono tabular-nums">
                              {(deck.sessionTime / 60_000).toFixed(1)}m
                            </span>
                            {deck.type === 'cards' && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span className="font-mono tabular-nums">
                                  {st.cardsDue} due / {st.cardsNew} new
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                      {deck.lambda.toFixed(2)}
                    </td>

                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      <div className="text-slate-900">
                        {(st.actualSessionProp * 100).toFixed(1)}%{' '}
                        <span className="text-slate-400">
                          / {(deck.sessionProportion * 100).toFixed(0)}%
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {st.sessionCount} runs ({st.sessionError >= 0 ? '+' : ''}
                        {(st.sessionError * 100).toFixed(1)}pp)
                      </div>
                    </td>

                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      <div className="text-slate-900">
                        {(st.actualTimeProp * 100).toFixed(1)}%{' '}
                        <span className="text-slate-400">
                          / {(deck.timeProportion * 100).toFixed(0)}%
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {(st.totalTimeMs / 60_000).toFixed(0)}m ({st.timeError >= 0 ? '+' : ''}
                        {(st.timeError * 100).toFixed(1)}pp)
                      </div>
                    </td>

                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      <span
                        className={
                          st.currentDebt > 0.01
                            ? 'text-[#2563EB] font-medium'
                            : st.currentDebt < -0.01
                              ? 'text-slate-500'
                              : 'text-slate-800'
                        }
                      >
                        {st.currentDebt >= 0 ? '+' : ''}
                        {st.currentDebt.toFixed(4)}
                      </span>
                    </td>

                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {deck.type === 'drill' ? (
                        <span className="text-slate-400">Drill (always)</span>
                      ) : (
                        <>
                          <div>
                            <span className={meetsUrgency ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                              {(st.urgencyScoreMs / 60_000).toFixed(1)}m
                            </span>
                            <span className="text-slate-400">
                              /{(st.eligibilityThresholdMs / 60_000).toFixed(1)}m
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            new {st.newUsedToday}/{st.maxNewPerDay} today
                          </div>
                        </>
                      )}
                    </td>

                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {deck.type === 'drill' ? (
                        <span className="text-slate-400">—</span>
                      ) : st.avgStability !== null ? (
                        <>
                          <div>{st.avgStability.toFixed(1)} d</div>
                          <div className="text-[11px] text-slate-500">
                            fast {st.avgStabilityFast?.toFixed(1)} d
                          </div>
                        </>
                      ) : (
                        <span className="text-slate-400">All new</span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {deck.type === 'drill' ? (
                        <span className="text-slate-400">—</span>
                      ) : st.avgDifficulty !== null ? (
                        <>
                          <div>D {st.avgDifficulty.toFixed(2)}</div>
                          <div className="text-[11px] text-slate-500">
                            R {st.avgRetrievability !== null ? `${(st.avgRetrievability * 100).toFixed(1)}%` : '—'}
                          </div>
                        </>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
