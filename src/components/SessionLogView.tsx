import React, { useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { DeckConfig, SessionRecord } from '../engine/types';

interface SessionLogViewProps {
  decks: DeckConfig[];
  sessions: SessionRecord[];
  selectedSessionIndex: number | null;
  onSelectSession: (sessionIndex: number) => void;
  onInspectCard: (cardId: string) => void;
}

const RATING_TEXT_CLASS: Record<1 | 2 | 3 | 4, string> = {
  1: 'text-rose-700 font-semibold',
  2: 'text-amber-700 font-medium',
  3: 'text-emerald-700 font-medium',
  4: 'text-[#2563EB] font-medium',
};

export const SessionLogView: React.FC<SessionLogViewProps> = ({
  decks,
  sessions,
  selectedSessionIndex,
  onSelectSession,
  onInspectCard,
}) => {
  const [deckFilter, setDeckFilter] = useState<string>('all');

  const filteredSessions = useMemo(() => {
    const list =
      deckFilter === 'all' ? sessions : sessions.filter((s) => s.deckId === deckFilter);
    return [...list].reverse(); // newest first
  }, [sessions, deckFilter]);

  const activeSession = useMemo(() => {
    if (sessions.length === 0) return null;
    if (selectedSessionIndex !== null) {
      const found = sessions.find((s) => s.index === selectedSessionIndex);
      if (found) return found;
    }
    return sessions[sessions.length - 1];
  }, [sessions, selectedSessionIndex]);

  if (sessions.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
        <p className="text-sm font-semibold text-slate-900">No Sessions Recorded Yet</p>
        <p className="text-xs text-slate-500 mt-1">
          Use Step +1 or Run Simulation to generate sessions and inspect DRR debts and FSRS-7 flashcard reviews.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Deck filter toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
          <button
            type="button"
            onClick={() => setDeckFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              deckFilter === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Decks ({sessions.length})
          </button>
          {decks.map((d) => {
            const count = sessions.filter((s) => s.deckId === d.id).length;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => setDeckFilter(d.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  deckFilter === d.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {d.name} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Master-Detail Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Session list */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col max-h-[720px]">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600 flex items-center justify-between">
            <span>Session Stream</span>
            <span className="font-mono tabular-nums text-slate-500">
              {filteredSessions.length} shown
            </span>
          </div>

          <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
            {filteredSessions.map((s) => {
              const isSelected = activeSession?.index === s.index;
              return (
                <button
                  key={s.index}
                  type="button"
                  onClick={() => onSelectSession(s.index)}
                  className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#2563EB]/[0.07]' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: s.deckColor }}
                      />
                      <span className="text-xs font-semibold text-slate-900 truncate">
                        {s.deckName}
                      </span>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                      #{s.index}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500 font-mono tabular-nums">
                    <span>
                      Day {s.dayNumber} · {(s.scheduledTimeMs / 60_000).toFixed(1)}m ·{' '}
                      {s.deckType === 'drill' ? 'Drill' : `${s.reviews.length} cards`}
                    </span>
                    <span className={isSelected ? 'text-[#2563EB] font-medium' : ''}>
                      debt {s.selectedDebt >= 0 ? '+' : ''}
                      {s.selectedDebt.toFixed(3)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Detail pane */}
        <div className="xl:col-span-8 space-y-5">
          {activeSession && (
            <>
              {/* Session Summary + DRR Debt Snapshot */}
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-xs shrink-0"
                        style={{ backgroundColor: activeSession.deckColor }}
                      />
                      <h3 className="text-sm font-semibold text-slate-900">
                        Session #{activeSession.index} — {activeSession.deckName}
                      </h3>
                    </div>
                    <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                      Day {activeSession.dayNumber}
                      <span aria-hidden="true"> · </span>
                      {activeSession.deckType === 'cards' ? 'Flashcard Session' : 'Drill Mini-Exercise'}
                      <span aria-hidden="true"> · </span>
                      Scheduled {(activeSession.scheduledTimeMs / 60_000).toFixed(1)}m
                      {activeSession.deckType === 'cards' && (
                        <>
                          <span aria-hidden="true"> · </span>
                          Actual {(activeSession.actualTimeMs / 60_000).toFixed(2)}m ({activeSession.reviews.length} reviews)
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* DRR Debt Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-500">
                        <th className="py-2 px-4">Candidate Deck</th>
                        <th className="py-2 px-3">Eligibility</th>
                        <th className="py-2 px-3 text-right">Session Deficit</th>
                        <th className="py-2 px-3 text-right">Time Deficit</th>
                        <th className="py-2 px-3 text-right">λ</th>
                        <th className="py-2 px-4 text-right">Computed Debt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs font-mono tabular-nums">
                      {activeSession.debts.map((snap) => {
                        const deck = decks.find((d) => d.id === snap.deckId);
                        const isWinner = snap.deckId === activeSession.deckId;
                        return (
                          <tr
                            key={snap.deckId}
                            className={isWinner ? 'bg-[#2563EB]/[0.05]' : ''}
                          >
                            <td className="py-2.5 px-4 font-sans">
                              <div className="flex items-center gap-2">
                                <span
                                  className="w-2 h-2 rounded-xs shrink-0"
                                  style={{ backgroundColor: deck?.color ?? '#64748B' }}
                                />
                                <span className={isWinner ? 'font-semibold text-slate-900' : 'text-slate-700'}>
                                  {deck?.name ?? snap.deckId}
                                </span>
                                {isWinner && (
                                  <span className="text-[11px] font-mono text-[#2563EB] font-medium">
                                    · selected
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-sans text-xs">
                              {snap.eligible ? (
                                <span className="text-slate-700">Eligible</span>
                              ) : (
                                <span className="text-slate-400">Filtered out</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right text-slate-700">
                              {snap.sessionDeficit >= 0 ? '+' : ''}
                              {(snap.sessionDeficit * 100).toFixed(2)}pp
                            </td>
                            <td className="py-2.5 px-3 text-right text-slate-700">
                              {snap.timeDeficit >= 0 ? '+' : ''}
                              {(snap.timeDeficit * 100).toFixed(2)}pp
                            </td>
                            <td className="py-2.5 px-3 text-right text-slate-500">
                              {(deck?.lambda ?? 0).toFixed(2)}
                            </td>
                            <td
                              className={`py-2.5 px-4 text-right ${
                                isWinner ? 'font-semibold text-[#2563EB]' : 'text-slate-700'
                              }`}
                            >
                              {snap.debt >= 0 ? '+' : ''}
                              {snap.debt.toFixed(4)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Card Reviews Trace OR Drill Explanation */}
              {activeSession.deckType === 'drill' ? (
                <div className="bg-white border border-slate-200 rounded-lg p-6">
                  <h4 className="text-sm font-semibold text-slate-900">
                    Drill Mini-Exercise — No FSRS-7 State Changes
                  </h4>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                    Drills count toward the DRR session and time ledger ({(activeSession.scheduledTimeMs / 60_000).toFixed(1)} min credited to {activeSession.deckName}), while leaving all flashcard pools untouched.
                  </p>
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">
                        Simulated FSRS-7 Flashcard Reviews
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Click any card ID to inspect its dual-trace forgetting curve and history
                      </p>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      {activeSession.reviews.length} cards
                    </span>
                  </div>

                  <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-medium text-slate-500">
                        <tr>
                          <th className="py-2 px-4">Card</th>
                          <th className="py-2 px-2.5">Rating</th>
                          <th className="py-2 px-2.5 text-right">Δt (d)</th>
                          <th className="py-2 px-2.5 text-right">Pre R</th>
                          <th className="py-2 px-2.5 text-right">S → S&apos; (d)</th>
                          <th className="py-2 px-2.5 text-right">S_fast → S&apos;_f</th>
                          <th className="py-2 px-2.5 text-right">D → D&apos;</th>
                          <th className="py-2 px-4 text-right">Next Ivl</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs font-mono tabular-nums">
                        {activeSession.reviews.map((rev, idx) => (
                          <tr key={`${rev.cardId}-${idx}`} className="hover:bg-slate-50/70">
                            <td className="py-2 px-4">
                              <button
                                type="button"
                                onClick={() => onInspectCard(rev.cardId)}
                                className="inline-flex items-center gap-1 text-[#2563EB] hover:underline font-medium cursor-pointer"
                              >
                                {rev.cardId}
                                <ArrowUpRight className="w-3 h-3" />
                              </button>
                            </td>
                            <td className={`py-2 px-2.5 font-sans ${RATING_TEXT_CLASS[rev.rating]}`}>
                              {rev.ratingLabel}
                            </td>
                            <td className="py-2 px-2.5 text-right text-slate-600">
                              {rev.stateBefore ? rev.elapsedDays.toFixed(2) : 'New'}
                            </td>
                            <td className="py-2 px-2.5 text-right text-slate-700">
                              {rev.retrievabilityBefore !== null
                                ? `${(rev.retrievabilityBefore * 100).toFixed(1)}%`
                                : '—'}
                            </td>
                            <td className="py-2 px-2.5 text-right text-slate-700">
                              {rev.stateBefore ? rev.stateBefore.stability.toFixed(1) : '—'} →{' '}
                              <span className="text-slate-900 font-medium">
                                {rev.stateAfter.stability.toFixed(1)}
                              </span>
                            </td>
                            <td className="py-2 px-2.5 text-right text-slate-600">
                              {rev.stateBefore ? rev.stateBefore.stabilityFast.toFixed(1) : '—'} →{' '}
                              {rev.stateAfter.stabilityFast.toFixed(1)}
                            </td>
                            <td className="py-2 px-2.5 text-right text-slate-600">
                              {rev.stateBefore ? rev.stateBefore.difficulty.toFixed(2) : '—'} →{' '}
                              {rev.stateAfter.difficulty.toFixed(2)}
                            </td>
                            <td className="py-2 px-4 text-right text-slate-800">
                              {rev.nextIntervalDays >= 1
                                ? `${rev.nextIntervalDays.toFixed(1)} d`
                                : `${Math.round(rev.nextIntervalDays * 24 * 60)} m`}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
