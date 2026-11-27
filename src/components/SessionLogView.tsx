import React, { useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import {
  CardUrgencyBucket,
  DeckConfig,
  DeckPreSelectionPool,
  SessionRecord,
} from '../engine/types';
import { InfoHint } from './InfoHint';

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

const BUCKET_META: Record<
  CardUrgencyBucket,
  { label: string; coeffText: string; textClass: string }
> = {
  urgent: { label: 'Urgent (R ≤ 85%)', coeffText: '×1.5', textClass: 'text-rose-700 font-medium' },
  moderate: { label: 'Moderate (85–90%)', coeffText: '×1.0', textClass: 'text-amber-700 font-medium' },
  new_available: { label: 'New (allowed)', coeffText: '×2.0', textClass: 'text-[#2563EB] font-medium' },
  new_capped: { label: 'New (daily cap)', coeffText: '×0', textClass: 'text-slate-400' },
  fresh: { label: 'Fresh (R > 90%)', coeffText: '×0', textClass: 'text-slate-500' },
};

const PoolCompositionBar: React.FC<{ pool: DeckPreSelectionPool }> = ({ pool }) => {
  const total = Math.max(1, pool.totalCards);
  const segments = [
    { count: pool.urgentCount, color: '#E11D48', title: `Urgent R ≤ 85%: ${pool.urgentCount}` },
    { count: pool.moderateCount, color: '#D97706', title: `Moderate 85–90%: ${pool.moderateCount}` },
    { count: pool.newAvailableToday, color: '#2563EB', title: `New allowed today: ${pool.newAvailableToday}` },
    { count: pool.newCappedToday, color: '#CBD5E1', title: `New capped today: ${pool.newCappedToday}` },
    { count: pool.freshCount, color: '#E2E8F0', title: `Fresh R > 90%: ${pool.freshCount}` },
  ];

  return (
    <div className="w-full h-2 rounded-xs overflow-hidden flex bg-slate-100">
      {segments.map((seg, i) =>
        seg.count > 0 ? (
          <div
            key={i}
            title={seg.title}
            style={{ width: `${(seg.count / total) * 100}%`, backgroundColor: seg.color }}
          />
        ) : null,
      )}
    </div>
  );
};

export const SessionLogView: React.FC<SessionLogViewProps> = ({
  decks,
  sessions,
  selectedSessionIndex,
  onSelectSession,
  onInspectCard,
}) => {
  const [deckFilter, setDeckFilter] = useState<string>('all');
  const [poolInspectDeckId, setPoolInspectDeckId] = useState<string | null>(null);
  const [bucketFilter, setBucketFilter] = useState<'all' | CardUrgencyBucket>('all');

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

  // Card decks with pre-selection snapshots in the active session
  const preSelectionCardDecks = useMemo(() => {
    if (!activeSession) return [];
    return activeSession.debts
      .filter((d) => d.poolSnapshot !== undefined)
      .map((d) => ({
        debtSnap: d,
        deck: decks.find((x) => x.id === d.deckId),
        pool: d.poolSnapshot!,
      }));
  }, [activeSession, decks]);

  const activePoolEntry = useMemo(() => {
    if (preSelectionCardDecks.length === 0) return null;
    if (poolInspectDeckId) {
      const match = preSelectionCardDecks.find((x) => x.debtSnap.deckId === poolInspectDeckId);
      if (match) return match;
    }
    // Default to the selected deck if it's a card deck, else first card deck
    const winnerCardDeck = preSelectionCardDecks.find(
      (x) => x.debtSnap.deckId === activeSession?.deckId,
    );
    return winnerCardDeck ?? preSelectionCardDecks[0];
  }, [preSelectionCardDecks, poolInspectDeckId, activeSession?.deckId]);

  const reviewedIdsInSession = useMemo(() => {
    return new Set(activeSession?.reviews.map((r) => r.cardId) ?? []);
  }, [activeSession]);

  const filteredPreCards = useMemo(() => {
    if (!activePoolEntry) return [];
    const list = activePoolEntry.pool.cards;
    if (bucketFilter === 'all') return list;
    return list.filter((c) => c.bucket === bucketFilter);
  }, [activePoolEntry, bucketFilter]);

  if (sessions.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
        <p className="text-sm font-semibold text-slate-900">No Sessions Recorded Yet</p>
        <p className="text-xs text-slate-500 mt-1">
          Use Step +1 or Run Simulation to generate sessions and inspect pre-selection card pools, DRR debts, and FSRS-7 reviews.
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
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col max-h-[820px]">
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
              {/* Session Summary + DRR Debt & Pre-Selection Overview */}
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
                      {activeSession.deckType === 'cards'
                        ? 'Flashcard Session'
                        : 'Drill Mini-Exercise'}
                      <span aria-hidden="true"> · </span>
                      Scheduled {(activeSession.scheduledTimeMs / 60_000).toFixed(1)}m
                      {activeSession.deckType === 'cards' && (
                        <>
                          <span aria-hidden="true"> · </span>
                          Actual {(activeSession.actualTimeMs / 60_000).toFixed(2)}m (
                          {activeSession.reviews.length} reviews)
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {activeSession.fallbackUsed && (
                  <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-800">
                    No deck passed the FSRS-7 urgency eligibility threshold before this pick — fallback returned all decks for DRR selection.
                  </div>
                )}

                {/* DRR Debt + Pre-Selection Readiness Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-500">
                        <th className="py-2 px-4">Candidate Deck</th>
                        <th className="py-2 px-3">
                          Urgency / Req
                          <InfoHint
                            text="Weighted pool time before pick: R ≤ 85% (×1.5), 85–90% (×1.0), R > 90% (×0), New within daily cap (×2.0). Must reach ≥ 50% of sessionTime when eligibility gate is on."
                            align="left"
                          />
                        </th>
                        <th className="py-2 px-3 min-w-[170px]">
                          Pre-Selection Pool
                          <InfoHint text="Card composition of each deck immediately before selectSession() chose a winner. Rose = R≤85%, Amber = 85–90%, Blue = New allowed today, Gray = Capped/Fresh." />
                        </th>
                        <th className="py-2 px-3 text-right">ΔSess / ΔTime</th>
                        <th className="py-2 px-4 text-right">
                          Debt
                          <InfoHint
                            text="debt = λ · sessionDeficit + (1 − λ) · timeDeficit. Highest debt among eligible decks wins."
                            align="right"
                          />
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs font-mono tabular-nums">
                      {activeSession.debts.map((snap) => {
                        const deck = decks.find((d) => d.id === snap.deckId);
                        const isWinner = snap.deckId === activeSession.deckId;
                        const pool = snap.poolSnapshot;
                        const passesUrgency =
                          pool !== undefined &&
                          pool.urgencyScoreMs >= pool.eligibilityThresholdMs;
                        return (
                          <tr
                            key={snap.deckId}
                            onClick={() => {
                              if (pool) setPoolInspectDeckId(snap.deckId);
                            }}
                            className={`${isWinner ? 'bg-[#2563EB]/[0.05]' : ''} ${
                              pool ? 'cursor-pointer hover:bg-slate-50/80' : ''
                            }`}
                          >
                            <td className="py-2.5 px-4 font-sans">
                              <div className="flex items-center gap-2">
                                <span
                                  className="w-2 h-2 rounded-xs shrink-0"
                                  style={{ backgroundColor: deck?.color ?? '#64748B' }}
                                />
                                <span
                                  className={
                                    isWinner
                                      ? 'font-semibold text-slate-900'
                                      : 'text-slate-700'
                                  }
                                >
                                  {deck?.name ?? snap.deckId}
                                </span>
                                {isWinner && (
                                  <span className="text-[11px] font-mono text-[#2563EB] font-medium">
                                    · selected
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5 font-sans">
                                {snap.eligible ? 'Eligible' : 'Filtered out'}
                                <span aria-hidden="true"> · </span>
                                <span className="font-mono">
                                  λ={(deck?.lambda ?? 0).toFixed(2)}
                                </span>
                              </div>
                            </td>

                            <td className="py-2.5 px-3">
                              {pool ? (
                                <div>
                                  <span
                                    className={
                                      passesUrgency
                                        ? 'text-emerald-700 font-medium'
                                        : 'text-slate-500'
                                    }
                                  >
                                    {(pool.urgencyScoreMs / 60_000).toFixed(2)}m
                                  </span>
                                  <span className="text-slate-400">
                                    {' '}
                                    / {(pool.eligibilityThresholdMs / 60_000).toFixed(1)}m
                                  </span>
                                  <div className="text-[10px] text-slate-500">
                                    new cap {pool.newUsedToday}/{pool.maxNewPerDay} today
                                  </div>
                                </div>
                              ) : (
                                <span className="font-sans text-slate-400">Drill (always)</span>
                              )}
                            </td>

                            <td className="py-2.5 px-3">
                              {pool ? (
                                <div className="space-y-1">
                                  <PoolCompositionBar pool={pool} />
                                  <div className="text-[10px] text-slate-600 flex flex-wrap gap-x-2">
                                    <span className="text-rose-700">
                                      {pool.urgentCount} ≤85%
                                    </span>
                                    <span className="text-amber-700">
                                      {pool.moderateCount} 85–90%
                                    </span>
                                    <span className="text-[#2563EB]">
                                      {pool.newAvailableToday} new
                                    </span>
                                    <span className="text-slate-400">
                                      {pool.freshCount} &gt;90%
                                    </span>
                                  </div>
                                </div>
                              ) : (
                                <span className="font-sans text-slate-400">No card pool</span>
                              )}
                            </td>

                            <td className="py-2.5 px-3 text-right text-slate-600">
                              <div>
                                {snap.sessionDeficit >= 0 ? '+' : ''}
                                {(snap.sessionDeficit * 100).toFixed(1)}pp
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {snap.timeDeficit >= 0 ? '+' : ''}
                                {(snap.timeDeficit * 100).toFixed(1)}pp
                              </div>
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

              {/* Pre-Selection Card Pool Inspector (exact card states BEFORE this selection) */}
              {activePoolEntry && (
                <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-200 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h4 className="text-sm font-semibold text-slate-900">
                          Deck Pool State Before Selection (#{activeSession.index})
                          <InfoHint
                            text="Exact snapshot of every card's FSRS-7 retrievability, stability, daily new-card quota, and urgency weight right before the scheduler picked this session."
                            align="left"
                          />
                        </h4>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Switch between candidate card decks to compare why each deck passed or failed urgency eligibility
                        </p>
                      </div>

                      {/* Candidate Card Deck Switcher */}
                      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
                        {preSelectionCardDecks.map(({ debtSnap, deck }) => {
                          const isCurr = activePoolEntry.debtSnap.deckId === debtSnap.deckId;
                          return (
                            <button
                              key={debtSnap.deckId}
                              type="button"
                              onClick={() => setPoolInspectDeckId(debtSnap.deckId)}
                              className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                                isCurr
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {deck?.name ?? debtSnap.deckId}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Pre-selection bucket counts & filter bar */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
                        {(
                          [
                            { id: 'all', label: `All (${activePoolEntry.pool.totalCards})` },
                            { id: 'urgent', label: `R ≤ 85% (${activePoolEntry.pool.urgentCount})` },
                            {
                              id: 'moderate',
                              label: `85–90% (${activePoolEntry.pool.moderateCount})`,
                            },
                            {
                              id: 'new_available',
                              label: `New Avail (${activePoolEntry.pool.newAvailableToday})`,
                            },
                            {
                              id: 'new_capped',
                              label: `New Capped (${activePoolEntry.pool.newCappedToday})`,
                            },
                            { id: 'fresh', label: `R > 90% (${activePoolEntry.pool.freshCount})` },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setBucketFilter(tab.id)}
                            className={`px-2 py-1 text-[11px] font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                              bucketFilter === tab.id
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>

                      <div className="text-[11px] font-mono tabular-nums text-slate-600">
                        Urgency {(activePoolEntry.pool.urgencyScoreMs / 60_000).toFixed(2)}m /{' '}
                        {(activePoolEntry.pool.eligibilityThresholdMs / 60_000).toFixed(1)}m req
                        <span aria-hidden="true"> · </span>
                        Mean R{' '}
                        {activePoolEntry.pool.avgRetrievability !== null
                          ? `${(activePoolEntry.pool.avgRetrievability * 100).toFixed(1)}%`
                          : '—'}
                      </div>
                    </div>
                  </div>

                  {activePoolEntry.pool.cards.length === 0 ? (
                    <div className="p-5 text-center text-xs text-slate-500">
                      Per-card pre-selection snapshots are retained for the latest 250 sessions; deck-level urgency totals above remain preserved.
                    </div>
                  ) : (
                    <div className="overflow-x-auto max-h-[300px] overflow-y-auto">
                      <table className="w-full text-left border-collapse">
                        <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-medium text-slate-500">
                          <tr>
                            <th className="py-2 px-4">Card</th>
                            <th className="py-2 px-2.5">Pre-Select Bucket</th>
                            <th className="py-2 px-2.5 text-right">R(t)</th>
                            <th className="py-2 px-2.5 text-right">S (d)</th>
                            <th className="py-2 px-2.5 text-right">S_fast</th>
                            <th className="py-2 px-2.5 text-right">D</th>
                            <th className="py-2 px-2.5 text-right">Est. Time</th>
                            <th className="py-2 px-4 text-right">Urgency Wt</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs font-mono tabular-nums">
                          {filteredPreCards.map((c) => {
                            const meta = BUCKET_META[c.bucket];
                            const wasReviewed =
                              activePoolEntry.debtSnap.deckId === activeSession.deckId &&
                              reviewedIdsInSession.has(c.cardId);
                            return (
                              <tr
                                key={c.cardId}
                                className={
                                  wasReviewed ? 'bg-[#2563EB]/[0.04] hover:bg-[#2563EB]/[0.08]' : 'hover:bg-slate-50/70'
                                }
                              >
                                <td className="py-2 px-4">
                                  <button
                                    type="button"
                                    onClick={() => onInspectCard(c.cardId)}
                                    className="inline-flex items-center gap-1 text-[#2563EB] hover:underline font-medium cursor-pointer"
                                  >
                                    {c.cardId}
                                    <ArrowUpRight className="w-3 h-3" />
                                  </button>
                                  {wasReviewed && (
                                    <span className="ml-1.5 text-[10px] font-sans text-[#2563EB]">
                                      · reviewed
                                    </span>
                                  )}
                                </td>
                                <td className={`py-2 px-2.5 font-sans ${meta.textClass}`}>
                                  {meta.label}{' '}
                                  <span className="font-mono text-[11px] opacity-80">
                                    {meta.coeffText}
                                  </span>
                                </td>
                                <td className="py-2 px-2.5 text-right text-slate-800">
                                  {c.retrievability !== null
                                    ? `${(c.retrievability * 100).toFixed(1)}%`
                                    : 'New'}
                                </td>
                                <td className="py-2 px-2.5 text-right text-slate-700">
                                  {c.stability !== null ? c.stability.toFixed(1) : '—'}
                                </td>
                                <td className="py-2 px-2.5 text-right text-slate-500">
                                  {c.stabilityFast !== null ? c.stabilityFast.toFixed(1) : '—'}
                                </td>
                                <td className="py-2 px-2.5 text-right text-slate-600">
                                  {c.difficulty !== null ? c.difficulty.toFixed(2) : '—'}
                                </td>
                                <td className="py-2 px-2.5 text-right text-slate-600">
                                  {(c.estimatedTimeMs / 1000).toFixed(1)}s
                                </td>
                                <td className="py-2 px-4 text-right text-slate-900">
                                  {c.urgencyWeightedMs > 0
                                    ? `+${(c.urgencyWeightedMs / 1000).toFixed(1)}s`
                                    : '0.0s'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Card Reviews Trace OR Drill Explanation */}
              {activeSession.deckType === 'drill' ? (
                <div className="bg-white border border-slate-200 rounded-lg p-6">
                  <h4 className="text-sm font-semibold text-slate-900">
                    Drill Mini-Exercise — No FSRS-7 State Changes
                  </h4>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                    Drills count toward the DRR session and time ledger (
                    {(activeSession.scheduledTimeMs / 60_000).toFixed(1)} min credited to{' '}
                    {activeSession.deckName}), while leaving all flashcard pools untouched.
                  </p>
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">
                        Simulated FSRS-7 Flashcard Reviews (During Session)
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        State transitions applied during this session · click any card ID to inspect its forgetting curve
                      </p>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      {activeSession.reviews.length} cards
                    </span>
                  </div>

                  {activeSession.reviews.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      No cards were reviewed in this session (all unseen cards hit today&apos;s maxNewPerDay cap and no reviewed cards exist yet).
                    </div>
                  ) : (
                    <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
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
                              <td
                                className={`py-2 px-2.5 font-sans ${RATING_TEXT_CLASS[rev.rating]}`}
                              >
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
                                {rev.stateBefore
                                  ? rev.stateBefore.stabilityFast.toFixed(1)
                                  : '—'}{' '}
                                → {rev.stateAfter.stabilityFast.toFixed(1)}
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
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
