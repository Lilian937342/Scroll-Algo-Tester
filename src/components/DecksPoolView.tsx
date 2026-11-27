import React from 'react';
import { Copy, Plus, RefreshCw, Scale, Trash2 } from 'lucide-react';
import { DECK_PALETTE, DECK_PRESETS } from '../engine/presets';
import { DeckConfig, DeckType, PoolMaturityProfile } from '../engine/types';
import { InfoHint } from './InfoHint';

interface DecksPoolViewProps {
  decks: DeckConfig[];
  poolCardCounts: Record<string, number>;
  seed: number;
  onUpdateDeck: (id: string, patch: Partial<DeckConfig>) => void;
  onAddDeck: (type: DeckType) => void;
  onDuplicateDeck: (id: string) => void;
  onDeleteDeck: (id: string) => void;
  onNormalizeProportions: () => void;
  onApplyPreset: (presetId: string) => void;
  onRegeneratePool: (newSeed?: number) => void;
  onSeedChange: (seed: number) => void;
}

export const DecksPoolView: React.FC<DecksPoolViewProps> = ({
  decks,
  poolCardCounts,
  seed,
  onUpdateDeck,
  onAddDeck,
  onDuplicateDeck,
  onDeleteDeck,
  onNormalizeProportions,
  onApplyPreset,
  onRegeneratePool,
  onSeedChange,
}) => {
  const sessionSum = decks.reduce((acc, d) => acc + d.sessionProportion, 0);
  const timeSum = decks.reduce((acc, d) => acc + d.timeProportion, 0);
  const needsNormalization =
    Math.abs(sessionSum - 1) > 0.005 || Math.abs(timeSum - 1) > 0.005;

  const totalPoolCards = Object.values(poolCardCounts).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-6">
      {/* Presets & Pool Generation Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Deck Configuration &amp; Random Card Pool
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Define card decks and drill exercises, calibrate DRR targets, daily new-card caps, and synthesize a seeded FSRS-7 card pool.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onAddDeck('cards')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Card Deck
            </button>
            <button
              type="button"
              onClick={() => onAddDeck('drill')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Drill
            </button>
          </div>
        </div>

        {/* Presets Row */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500 mr-1">Presets:</span>
            {DECK_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyPreset(preset.id)}
                title={preset.description}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                {preset.name}
              </button>
            ))}
          </div>

          {/* Seed + Regenerate Pool */}
          <div className="flex items-center gap-2.5">
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <span>
                Pool Seed
                <InfoHint
                  text="Deterministic RNG seed for card pool generation and recall simulation. Use the same seed to compare parameter tweaks apples-to-apples."
                  align="right"
                />
              </span>
              <input
                type="number"
                value={seed}
                onChange={(e) => onSeedChange(Number(e.target.value) || 1)}
                className="w-24 px-2 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:border-[#2563EB]"
              />
            </label>
            <button
              type="button"
              onClick={() => onRegeneratePool(Math.floor(Math.random() * 900_000) + 100_000)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Randomize Pool ({totalPoolCards} cards)
            </button>
          </div>
        </div>

        {/* Proportion Balance Check */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
            <span className={Math.abs(sessionSum - 1) > 0.005 ? 'text-amber-700 font-medium' : 'text-slate-600'}>
              Σ sessionProportion = {(sessionSum * 100).toFixed(1)}%
              {Math.abs(sessionSum - 1) > 0.005 ? ' (unbalanced)' : ' · balanced'}
            </span>
            <span className="text-slate-300" aria-hidden="true">/</span>
            <span className={Math.abs(timeSum - 1) > 0.005 ? 'text-amber-700 font-medium' : 'text-slate-600'}>
              Σ timeProportion = {(timeSum * 100).toFixed(1)}%
              {Math.abs(timeSum - 1) > 0.005 ? ' (unbalanced)' : ' · balanced'}
            </span>
          </div>

          {needsNormalization && (
            <button
              type="button"
              onClick={onNormalizeProportions}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100/70 rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Scale className="w-3.5 h-3.5" />
              Normalize Proportions to 100%
            </button>
          )}
        </div>
      </div>

      {/* Deck List Editor */}
      <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        {decks.map((deck) => {
          const isCards = deck.type === 'cards';
          const durationMin = +(deck.sessionTime / 60_000).toFixed(2);

          return (
            <div key={deck.id} className="p-5 space-y-4">
              {/* Deck Header Row */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
                  {/* Color selector */}
                  <div className="flex items-center gap-1">
                    {DECK_PALETTE.slice(0, 6).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => onUpdateDeck(deck.id, { color: c })}
                        style={{ backgroundColor: c }}
                        className={`w-4 h-4 rounded-xs cursor-pointer transition-transform ${
                          deck.color === c ? 'ring-2 ring-offset-1 ring-slate-900 scale-110' : 'opacity-45 hover:opacity-85'
                        }`}
                        aria-label={`Set color ${c}`}
                      />
                    ))}
                  </div>

                  <input
                    type="text"
                    value={deck.name}
                    onChange={(e) => onUpdateDeck(deck.id, { name: e.target.value })}
                    className="px-2.5 py-1.5 text-sm font-semibold text-slate-900 border border-slate-200 rounded-md bg-white focus:outline-none focus:border-[#2563EB] min-w-[180px] flex-1 max-w-xs"
                    aria-label="Deck name"
                  />

                  <span className="text-xs font-mono text-slate-400">id: {deck.id}</span>
                </div>

                <div className="flex items-center gap-3">
                  {/* Cards vs Drill segmented control */}
                  <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateDeck(deck.id, {
                          type: 'cards',
                          poolSize: deck.poolSize > 0 ? deck.poolSize : 80,
                          avgCardTimeSec: deck.avgCardTimeSec > 0 ? deck.avgCardTimeSec : 12,
                          maxNewPerDay: deck.maxNewPerDay > 0 ? deck.maxNewPerDay : 15,
                        })
                      }
                      className={`px-3 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        isCards
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Cards (FSRS-7)
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateDeck(deck.id, { type: 'drill' })}
                      className={`px-3 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        !isCards
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Drill (Exercise)
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDuplicateDeck(deck.id)}
                    title="Duplicate deck"
                    className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                    aria-label={`Duplicate ${deck.name}`}
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteDeck(deck.id)}
                    disabled={decks.length <= 1}
                    title="Delete deck"
                    className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 disabled:pointer-events-none rounded-md transition-colors cursor-pointer"
                    aria-label={`Delete ${deck.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* DRR Parameters Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {/* Session Time */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-600 font-medium">
                      Session Duration
                      <InfoHint
                        text="Target length of one session for this deck. Also sets the FSRS-7 eligibility threshold (50% of sessionTime)."
                        align="left"
                      />
                    </span>
                    <span className="font-mono tabular-nums text-slate-900 font-medium">
                      {durationMin} min
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={20}
                    step={0.5}
                    value={durationMin}
                    onChange={(e) =>
                      onUpdateDeck(deck.id, {
                        sessionTime: Math.round(Number(e.target.value) * 60_000),
                      })
                    }
                    className="w-full"
                  />
                </div>

                {/* Session Proportion */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-600 font-medium">
                      sessionProportion
                      <InfoHint text="Desired share of total session count (0–100%). Weighted by λ in the DRR debt calculation." />
                    </span>
                    <span className="font-mono tabular-nums text-slate-900 font-medium">
                      {(deck.sessionProportion * 100).toFixed(0)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={deck.sessionProportion}
                    onChange={(e) =>
                      onUpdateDeck(deck.id, { sessionProportion: Number(e.target.value) })
                    }
                    className="w-full"
                  />
                </div>

                {/* Time Proportion */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-600 font-medium">
                      timeProportion
                      <InfoHint text="Desired share of total scheduled study time (0–100%). Weighted by (1 − λ) in the DRR debt calculation." />
                    </span>
                    <span className="font-mono tabular-nums text-slate-900 font-medium">
                      {(deck.timeProportion * 100).toFixed(0)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={deck.timeProportion}
                    onChange={(e) =>
                      onUpdateDeck(deck.id, { timeProportion: Number(e.target.value) })
                    }
                    className="w-full"
                  />
                </div>

                {/* Lambda */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-600 font-medium">
                      λ (Time ↔ Session)
                      <InfoHint
                        text="Balances time deficit (λ = 0) vs session count deficit (λ = 1): debt = λ·sessionDeficit + (1−λ)·timeDeficit."
                        align="right"
                      />
                    </span>
                    <span className="font-mono tabular-nums text-slate-900 font-medium">
                      {deck.lambda.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={deck.lambda}
                    onChange={(e) =>
                      onUpdateDeck(deck.id, { lambda: Number(e.target.value) })
                    }
                    className="w-full"
                  />
                </div>
              </div>

              {/* Card Pool Settings (only for cards type) */}
              {isCards ? (
                <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-slate-600">Random Pool Size</span>
                      <span className="font-mono tabular-nums text-slate-900">
                        {deck.poolSize} cards
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={300}
                      step={10}
                      value={deck.poolSize}
                      onChange={(e) =>
                        onUpdateDeck(deck.id, { poolSize: Number(e.target.value) })
                      }
                      className="w-full"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-slate-600 font-medium">
                        Max New / Day
                        <InfoHint text="Daily cap on unseen new cards introduced for this deck. Also caps how many new cards count toward the 2× urgency score in getEligibleDecks()." />
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={200}
                        value={deck.maxNewPerDay}
                        onChange={(e) =>
                          onUpdateDeck(deck.id, {
                            maxNewPerDay: Math.max(0, Math.min(200, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-14 px-1.5 py-0.5 text-right text-xs font-mono tabular-nums border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:border-[#2563EB]"
                        aria-label={`Max new cards per day for ${deck.name}`}
                      />
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={60}
                      step={1}
                      value={Math.min(60, deck.maxNewPerDay)}
                      onChange={(e) =>
                        onUpdateDeck(deck.id, { maxNewPerDay: Number(e.target.value) })
                      }
                      className="w-full"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-slate-600">Mean Time / Card</span>
                      <span className="font-mono tabular-nums text-slate-900">
                        {deck.avgCardTimeSec} s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={45}
                      step={1}
                      value={deck.avgCardTimeSec}
                      onChange={(e) =>
                        onUpdateDeck(deck.id, { avgCardTimeSec: Number(e.target.value) })
                      }
                      className="w-full"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-slate-600 mb-1.5">
                      Initial FSRS-7 Maturity
                      <InfoHint
                        text="Controls how many cards start unseen vs pre-aged through synthetic FSRS-7 histories at Day 1."
                        align="right"
                      />
                    </label>
                    <select
                      value={deck.maturityProfile}
                      onChange={(e) =>
                        onUpdateDeck(deck.id, {
                          maturityProfile: e.target.value as PoolMaturityProfile,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:border-[#2563EB]"
                    >
                      <option value="all_new">All New (unseen pool)</option>
                      <option value="mixed">Mixed (35% new / 40% young / 25% mature)</option>
                      <option value="mature_heavy">Mature Heavy (12% new / 33% young / 55% mature)</option>
                    </select>
                  </div>
                </div>
              ) : (
                <div className="pt-2 text-xs text-slate-500">
                  Drill exercise — always eligible and scheduled by DRR deficit math using{' '}
                  <span className="font-mono tabular-nums">{durationMin} min</span> sessionTime; no flashcards are generated or mutated during simulation.
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
