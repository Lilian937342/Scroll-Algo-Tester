import React, { useMemo, useState } from 'react';
import { DAY_MS, getCardRetrievability } from '../engine/scrollScheduler';
import { CardItem, DeckConfig } from '../engine/types';
import { ForgettingCurveChart } from './ForgettingCurveChart';

interface CardInspectorViewProps {
  decks: DeckConfig[];
  cards: CardItem[];
  simTimeMs: number;
  desiredRetention: number;
  selectedCardId: string | null;
  onSelectCard: (cardId: string) => void;
}

type CardStatusFilter = 'all' | 'due' | 'new' | 'scheduled';
type CardSortKey = 'lowest_r' | 'most_reviews' | 'stability' | 'difficulty' | 'id';

export const CardInspectorView: React.FC<CardInspectorViewProps> = ({
  decks,
  cards,
  simTimeMs,
  desiredRetention,
  selectedCardId,
  onSelectCard,
}) => {
  const cardDecks = useMemo(() => decks.filter((d) => d.type === 'cards'), [decks]);
  const [deckFilter, setDeckFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<CardStatusFilter>('all');
  const [sortBy, setSortBy] = useState<CardSortKey>('most_reviews');

  const deckMap = useMemo(() => new Map(decks.map((d) => [d.id, d])), [decks]);

  const enrichedCards = useMemo(() => {
    return cards.map((card) => {
      const r = getCardRetrievability(card, simTimeMs);
      const status: 'new' | 'due' | 'scheduled' = !card.fsrsState
        ? 'new'
        : card.dueMs !== null && card.dueMs <= simTimeMs
          ? 'due'
          : 'scheduled';
      return { card, r, status };
    });
  }, [cards, simTimeMs]);

  const filtered = useMemo(() => {
    const list = enrichedCards.filter((item) => {
      if (deckFilter !== 'all' && item.card.deckId !== deckFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'lowest_r') {
        const ra = a.r ?? 2;
        const rb = b.r ?? 2;
        return ra - rb;
      }
      if (sortBy === 'most_reviews') {
        return b.card.history.length - a.card.history.length || b.card.reps - a.card.reps;
      }
      if (sortBy === 'stability') {
        return (b.card.fsrsState?.stability ?? -1) - (a.card.fsrsState?.stability ?? -1);
      }
      if (sortBy === 'difficulty') {
        return (b.card.fsrsState?.difficulty ?? -1) - (a.card.fsrsState?.difficulty ?? -1);
      }
      return a.card.id.localeCompare(b.card.id);
    });

    return list;
  }, [enrichedCards, deckFilter, statusFilter, sortBy]);

  const activeItem = useMemo(() => {
    if (selectedCardId) {
      const found = enrichedCards.find((x) => x.card.id === selectedCardId);
      if (found) return found;
    }
    return filtered[0] ?? enrichedCards[0] ?? null;
  }, [enrichedCards, filtered, selectedCardId]);

  if (cards.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
        <p className="text-sm font-semibold text-slate-900">No Flashcard Pools Configured</p>
        <p className="text-xs text-slate-500 mt-1">
          Add at least one Cards deck in Decks &amp; Pool to inspect FSRS-7 card states and forgetting curves.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => setDeckFilter('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                deckFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Card Decks
            </button>
            {cardDecks.map((d) => (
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
                {d.name}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'due', label: 'Due' },
                { id: 'new', label: 'New' },
                { id: 'scheduled', label: 'Scheduled' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-600">
          <span>Sort</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as CardSortKey)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:border-[#2563EB]"
          >
            <option value="most_reviews">Most Simulated Reviews</option>
            <option value="lowest_r">Lowest Retrievability R(t)</option>
            <option value="stability">Highest Stability S</option>
            <option value="difficulty">Highest Difficulty D</option>
            <option value="id">Card ID</option>
          </select>
        </label>
      </div>

      {/* Split Explorer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Card Table */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col max-h-[740px]">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs font-medium text-slate-600">
            <span>Flashcard Pool</span>
            <span className="font-mono tabular-nums text-slate-500">
              {filtered.length} / {cards.length}
            </span>
          </div>

          <div className="overflow-y-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-white border-b border-slate-200 text-[11px] font-medium text-slate-500">
                <tr>
                  <th className="py-2 px-3">Card</th>
                  <th className="py-2 px-2">State</th>
                  <th className="py-2 px-2 text-right">S (d)</th>
                  <th className="py-2 px-2 text-right">D</th>
                  <th className="py-2 px-3 text-right">R(t)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs font-mono tabular-nums">
                {filtered.slice(0, 200).map(({ card, r, status }) => {
                  const deck = deckMap.get(card.deckId);
                  const isSelected = activeItem?.card.id === card.id;
                  return (
                    <tr
                      key={card.id}
                      onClick={() => onSelectCard(card.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-[#2563EB]/[0.08]' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2 h-2 rounded-xs shrink-0"
                            style={{ backgroundColor: deck?.color ?? '#64748B' }}
                          />
                          <div>
                            <div className="font-medium text-slate-900">{card.id}</div>
                            <div className="text-[10px] text-slate-400">
                              {card.reps} reps · {card.history.length} sim
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 font-sans text-xs">
                        <span
                          className={
                            status === 'due'
                              ? 'text-amber-700 font-medium'
                              : status === 'new'
                                ? 'text-[#2563EB]'
                                : 'text-slate-600'
                          }
                        >
                          {status === 'due' ? 'Due' : status === 'new' ? 'New' : 'Sched'}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-right text-slate-700">
                        {card.fsrsState ? card.fsrsState.stability.toFixed(1) : '—'}
                      </td>
                      <td className="py-2.5 px-2 text-right text-slate-700">
                        {card.fsrsState ? card.fsrsState.difficulty.toFixed(2) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-900">
                        {r !== null ? `${(r * 100).toFixed(1)}%` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Detail Panel */}
        <div className="xl:col-span-7 space-y-5">
          {activeItem && (
            <>
              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{
                          backgroundColor: deckMap.get(activeItem.card.deckId)?.color ?? '#64748B',
                        }}
                      />
                      <h3 className="text-sm font-semibold text-slate-900 font-mono">
                        {activeItem.card.id}
                      </h3>
                      <span className="text-xs text-slate-500">
                        · {deckMap.get(activeItem.card.deckId)?.name}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                      Est. {(activeItem.card.estimatedTime / 1000).toFixed(1)}s/review
                      <span aria-hidden="true"> · </span>
                      Total reps: {activeItem.card.reps}
                      <span aria-hidden="true"> · </span>
                      Lapses: {activeItem.card.lapses}
                      {activeItem.card.dueMs !== null && (
                        <>
                          <span aria-hidden="true"> · </span>
                          Due {activeItem.card.dueMs <= simTimeMs
                            ? `overdue by ${((simTimeMs - activeItem.card.dueMs) / DAY_MS).toFixed(1)}d`
                            : `in ${((activeItem.card.dueMs - simTimeMs) / DAY_MS).toFixed(1)}d`}
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* FSRS-7 State Vector Readout */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
                  <div>
                    <div className="text-[11px] text-slate-500">Stability (S)</div>
                    <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                      {activeItem.card.fsrsState
                        ? `${activeItem.card.fsrsState.stability.toFixed(2)} d`
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Fast Stability (S_f)</div>
                    <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                      {activeItem.card.fsrsState
                        ? `${activeItem.card.fsrsState.stabilityFast.toFixed(2)} d`
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Difficulty (D)</div>
                    <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                      {activeItem.card.fsrsState
                        ? activeItem.card.fsrsState.difficulty.toFixed(2)
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Live R(t)</div>
                    <div className="text-lg font-semibold font-mono tabular-nums text-[#2563EB] mt-0.5">
                      {activeItem.r !== null ? `${(activeItem.r * 100).toFixed(2)}%` : 'New'}
                    </div>
                  </div>
                </div>

                {/* Live FSRS-7 Forgetting Curve */}
                <div className="pt-2">
                  <ForgettingCurveChart
                    card={activeItem.card}
                    simTimeMs={simTimeMs}
                    desiredRetention={desiredRetention}
                  />
                </div>
              </div>

              {/* Per-Card Simulated History */}
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-slate-900">
                    Simulated Review History
                  </h4>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {activeItem.card.history.length} events in run
                  </span>
                </div>

                {activeItem.card.history.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    This card has not been reviewed during the current simulation run yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-[260px] overflow-y-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-medium text-slate-500">
                        <tr>
                          <th className="py-2 px-4">Session</th>
                          <th className="py-2 px-3">Rating</th>
                          <th className="py-2 px-3 text-right">Δt (d)</th>
                          <th className="py-2 px-3 text-right">Pre R</th>
                          <th className="py-2 px-3 text-right">S&apos; (d)</th>
                          <th className="py-2 px-3 text-right">S&apos;_fast</th>
                          <th className="py-2 px-3 text-right">D&apos;</th>
                          <th className="py-2 px-4 text-right">Next Ivl</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs font-mono tabular-nums">
                        {activeItem.card.history.map((h, i) => (
                          <tr key={i}>
                            <td className="py-2 px-4 text-slate-800">#{h.sessionIndex}</td>
                            <td
                              className={`py-2 px-3 font-sans ${
                                h.rating === 1
                                  ? 'text-rose-700 font-semibold'
                                  : h.rating === 2
                                    ? 'text-amber-700'
                                    : h.rating === 4
                                      ? 'text-[#2563EB]'
                                      : 'text-emerald-700'
                              }`}
                            >
                              {h.ratingLabel}
                            </td>
                            <td className="py-2 px-3 text-right text-slate-600">
                              {h.stateBefore ? h.elapsedDays.toFixed(2) : 'New'}
                            </td>
                            <td className="py-2 px-3 text-right text-slate-700">
                              {h.retrievabilityBefore !== null
                                ? `${(h.retrievabilityBefore * 100).toFixed(1)}%`
                                : '—'}
                            </td>
                            <td className="py-2 px-3 text-right text-slate-900">
                              {h.stateAfter.stability.toFixed(2)}
                            </td>
                            <td className="py-2 px-3 text-right text-slate-600">
                              {h.stateAfter.stabilityFast.toFixed(2)}
                            </td>
                            <td className="py-2 px-3 text-right text-slate-600">
                              {h.stateAfter.difficulty.toFixed(2)}
                            </td>
                            <td className="py-2 px-4 text-right text-slate-800">
                              {h.nextIntervalDays >= 1
                                ? `${h.nextIntervalDays.toFixed(1)} d`
                                : `${Math.round(h.nextIntervalDays * 24 * 60)} m`}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
