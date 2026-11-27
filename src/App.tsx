import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FastForward, Pause, Play, RotateCcw, StepForward } from 'lucide-react';
import { CardInspectorView } from './components/CardInspectorView';
import { DecksPoolView } from './components/DecksPoolView';
import { InfoHint } from './components/InfoHint';
import { OverviewStage } from './components/OverviewStage';
import { SessionLogView } from './components/SessionLogView';
import { DECK_PALETTE, DECK_PRESETS } from './engine/presets';
import { ScrollScheduler, generateCardPool } from './engine/scrollScheduler';
import {
  CardItem,
  DeckConfig,
  DeckType,
  SimulationConfig,
} from './engine/types';

type ActiveView = 'overview' | 'decks' | 'sessions' | 'cards';

const INITIAL_CONFIG: SimulationConfig = {
  batchCount: 100,
  dailyBudgetMin: 30,
  desiredRetention: 0.9,
  enableFsrsEligibility: false,
  eligibilityRetrievabilityThreshold: 0.9,
  seed: 42197,
};

function createInitialSimulation(decks: DeckConfig[], config: SimulationConfig, initialSteps: number) {
  const basePool = generateCardPool(decks, config.desiredRetention, config.seed);
  const scheduler = new ScrollScheduler(decks, basePool, config);
  if (initialSteps > 0) {
    scheduler.runSteps(initialSteps);
  }
  return { basePool, scheduler };
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('overview');
  const [decks, setDecks] = useState<DeckConfig[]>(() =>
    DECK_PRESETS[0].decks.map((d) => ({ ...d })),
  );
  const [config, setConfig] = useState<SimulationConfig>(INITIAL_CONFIG);

  // Build initial base pool + 60-session warm run so stage is rich on first render
  const initialRef = useRef<{ basePool: CardItem[]; scheduler: ScrollScheduler } | null>(null);
  if (!initialRef.current) {
    initialRef.current = createInitialSimulation(decks, config, 60);
  }

  const basePoolRef = useRef<CardItem[]>(initialRef.current.basePool);
  const schedulerRef = useRef<ScrollScheduler>(initialRef.current.scheduler);
  const [tick, setTick] = useState(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [selectedSessionIndex, setSelectedSessionIndex] = useState<number | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);

  const bump = useCallback(() => setTick((t) => t + 1), []);

  // Rebuild pool & reset scheduler cleanly whenever decks or pool seed / desired retention change
  const rebuildPoolAndReset = useCallback(
    (nextDecks: DeckConfig[], nextConfig: SimulationConfig, runInitialSteps = 0) => {
      setIsPlaying(false);
      const freshPool = generateCardPool(
        nextDecks,
        nextConfig.desiredRetention,
        nextConfig.seed,
      );
      basePoolRef.current = freshPool;
      const sched = new ScrollScheduler(nextDecks, freshPool, nextConfig);
      if (runInitialSteps > 0) {
        sched.runSteps(runInitialSteps);
      }
      schedulerRef.current = sched;
      setSelectedSessionIndex(null);
      setSelectedCardId(null);
      bump();
    },
    [bump],
  );

  // Reset simulation keeping the same generated base card pool
  const handleResetSimulation = useCallback(() => {
    setIsPlaying(false);
    schedulerRef.current = new ScrollScheduler(decks, basePoolRef.current, config);
    setSelectedSessionIndex(null);
    bump();
  }, [decks, config, bump]);

  // Step 1 session
  const handleStepOnce = useCallback(() => {
    schedulerRef.current.config = config;
    const rec = schedulerRef.current.selectSession();
    if (rec) {
      setSelectedSessionIndex(rec.index);
    }
    bump();
  }, [config, bump]);

  // Batch run N sessions
  const handleRunBatch = useCallback(
    (count?: number) => {
      setIsPlaying(false);
      schedulerRef.current.config = config;
      const n = count ?? config.batchCount;
      const added = schedulerRef.current.runSteps(n);
      if (added.length > 0) {
        setSelectedSessionIndex(added[added.length - 1].index);
      }
      bump();
    },
    [config, bump],
  );

  // Auto-step playback loop
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      schedulerRef.current.config = config;
      const rec = schedulerRef.current.selectSession();
      if (!rec) {
        setIsPlaying(false);
      }
      bump();
    }, 180);
    return () => window.clearInterval(timer);
  }, [isPlaying, config, bump]);

  // Keep live scheduler config synchronized when toggling runtime sliders
  const updateConfig = useCallback(
    (patch: Partial<SimulationConfig>, shouldRebuildPool = false) => {
      setConfig((prev) => {
        const next = { ...prev, ...patch };
        schedulerRef.current.config = next;
        if (shouldRebuildPool) {
          rebuildPoolAndReset(decks, next, 0);
        }
        return next;
      });
    },
    [decks, rebuildPoolAndReset],
  );

  // Deck CRUD handlers
  const handleUpdateDeck = useCallback(
    (id: string, patch: Partial<DeckConfig>) => {
      const nextDecks = decks.map((d) => (d.id === id ? { ...d, ...patch } : d));
      setDecks(nextDecks);
      const poolChanged =
        patch.type !== undefined ||
        patch.poolSize !== undefined ||
        patch.avgCardTimeSec !== undefined ||
        patch.maturityProfile !== undefined;
      if (poolChanged) {
        rebuildPoolAndReset(nextDecks, config, 0);
      } else {
        // Update live deck config & reset run cleanly so DRR shares stay consistent
        setIsPlaying(false);
        schedulerRef.current = new ScrollScheduler(nextDecks, basePoolRef.current, config);
        bump();
      }
    },
    [decks, config, rebuildPoolAndReset, bump],
  );

  const handleAddDeck = useCallback(
    (type: DeckType) => {
      const nextNum = decks.length + 1;
      const existingIds = new Set(decks.map((d) => d.id));
      let newId = String(nextNum);
      let k = nextNum;
      while (existingIds.has(newId)) {
        k += 1;
        newId = String(k);
      }
      const color = DECK_PALETTE[(nextNum - 1) % DECK_PALETTE.length];
      const newDeck: DeckConfig = {
        id: newId,
        name: type === 'cards' ? `Deck ${newId} · Flashcards` : `Drill ${newId} · Mini Exercise`,
        color,
        type,
        sessionTime: (type === 'cards' ? 4 : 2) * 60_000,
        sessionProportion: 0.15,
        timeProportion: 0.15,
        lambda: 0.5,
        poolSize: type === 'cards' ? 80 : 0,
        avgCardTimeSec: type === 'cards' ? 12 : 0,
        maturityProfile: 'mixed',
        maxNewPerDay: type === 'cards' ? 15 : 0,
      };
      const nextDecks = [...decks, newDeck];
      setDecks(nextDecks);
      rebuildPoolAndReset(nextDecks, config, 0);
    },
    [decks, config, rebuildPoolAndReset],
  );

  const handleDuplicateDeck = useCallback(
    (id: string) => {
      const src = decks.find((d) => d.id === id);
      if (!src) return;
      const existingIds = new Set(decks.map((d) => d.id));
      let suffix = 2;
      let newId = `${src.id}_${suffix}`;
      while (existingIds.has(newId)) {
        suffix += 1;
        newId = `${src.id}_${suffix}`;
      }
      const copy: DeckConfig = {
        ...src,
        id: newId,
        name: `${src.name} (Copy)`,
        color: DECK_PALETTE[decks.length % DECK_PALETTE.length],
      };
      const nextDecks = [...decks, copy];
      setDecks(nextDecks);
      rebuildPoolAndReset(nextDecks, config, 0);
    },
    [decks, config, rebuildPoolAndReset],
  );

  const handleDeleteDeck = useCallback(
    (id: string) => {
      if (decks.length <= 1) return;
      const nextDecks = decks.filter((d) => d.id !== id);
      setDecks(nextDecks);
      rebuildPoolAndReset(nextDecks, config, 0);
    },
    [decks, config, rebuildPoolAndReset],
  );

  const handleNormalizeProportions = useCallback(() => {
    const sSum = decks.reduce((acc, d) => acc + d.sessionProportion, 0) || 1;
    const tSum = decks.reduce((acc, d) => acc + d.timeProportion, 0) || 1;
    const nextDecks = decks.map((d) => ({
      ...d,
      sessionProportion: +(d.sessionProportion / sSum).toFixed(4),
      timeProportion: +(d.timeProportion / tSum).toFixed(4),
    }));
    setDecks(nextDecks);
    setIsPlaying(false);
    schedulerRef.current = new ScrollScheduler(nextDecks, basePoolRef.current, config);
    bump();
  }, [decks, config, bump]);

  const handleApplyPreset = useCallback(
    (presetId: string) => {
      const preset = DECK_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      const cloned = preset.decks.map((d) => ({ ...d }));
      setDecks(cloned);
      rebuildPoolAndReset(cloned, config, 60);
    },
    [config, rebuildPoolAndReset],
  );

  const handleRegeneratePool = useCallback(
    (newSeed?: number) => {
      const nextConfig =
        newSeed !== undefined ? { ...config, seed: newSeed } : config;
      setConfig(nextConfig);
      rebuildPoolAndReset(decks, nextConfig, 0);
    },
    [config, decks, rebuildPoolAndReset],
  );

  // Derived readouts (recomputed when `tick` increments)
  const snapshot = useMemo(() => {
    const sched = schedulerRef.current;
    const stats = sched.getDeckStats();
    const { debts: nextDebts, fallbackUsed: nextFallbackUsed } = sched.computeDebts(false);
    const poolCardCounts: Record<string, number> = {};
    for (const c of sched.cards) {
      poolCardCounts[c.deckId] = (poolCardCounts[c.deckId] ?? 0) + 1;
    }
    return {
      sessions: [...sched.sessions],
      cards: sched.cards,
      stats,
      nextDebts,
      nextFallbackUsed,
      simTimeMs: sched.simTimeMs,
      dayNumber: sched.dayNumber,
      poolCardCounts,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, decks]);

  const handleInspectSession = useCallback((sessionIdx: number) => {
    setSelectedSessionIndex(sessionIdx);
    setActiveView('sessions');
  }, []);

  const handleInspectCard = useCallback((cardId: string) => {
    setSelectedCardId(cardId);
    setActiveView('cards');
  }, []);

  const navItems: Array<{ id: ActiveView; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'decks', label: 'Decks & Pool' },
    { id: 'sessions', label: 'Session Log' },
    { id: 'cards', label: 'Card Inspector' },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-6 h-14 flex items-center justify-between gap-8">
        {/* Zone 1: Single text wordmark */}
        <button
          type="button"
          onClick={() => setActiveView('overview')}
          className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
        >
          ScrollLab
        </button>

        {/* Zone 2: 4 clean single-line text nav links */}
        <nav className="flex items-center gap-6 overflow-x-auto" aria-label="Primary navigation">
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`py-4 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#2563EB] text-slate-900'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary CTA */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => handleRunBatch()}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            Run +{config.batchCount} Sessions
          </button>
        </div>
      </header>

      {/* Main Split Scientific Console */}
      <div className="flex-1 w-full max-w-[1520px] mx-auto px-6 py-6 flex flex-col lg:flex-row gap-6 items-start">
        {/* Left Control & Parameter Column */}
        <aside className="w-full lg:w-[320px] shrink-0 space-y-5">
          {/* Playback Controls Panel */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h1 className="text-sm font-semibold text-slate-900">Simulation Controls</h1>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                Day {snapshot.dayNumber} · #{snapshot.sessions.length}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleStepOnce}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap transition-colors cursor-pointer"
              >
                <StepForward className="w-3.5 h-3.5" />
                Step +1
              </button>
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                  isPlaying
                    ? 'text-white bg-slate-900 hover:bg-slate-800'
                    : 'text-slate-800 bg-white border border-slate-300 hover:bg-slate-50'
                }`}
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isPlaying ? 'Pause' : 'Auto Step'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleRunBatch(config.batchCount)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-md whitespace-nowrap transition-colors cursor-pointer"
              >
                <FastForward className="w-3.5 h-3.5" />
                Run +{config.batchCount}
              </button>
              <button
                type="button"
                onClick={handleResetSimulation}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-md whitespace-nowrap transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Run
              </button>
            </div>

            {/* Batch size selector */}
            <div className="pt-3 border-t border-slate-100 space-y-3">
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-slate-600 font-medium">Batch Step Count</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {config.batchCount} sessions
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-md">
                  {[25, 100, 250, 500].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => updateConfig({ batchCount: n })}
                      className={`py-1 text-xs font-mono tabular-nums rounded transition-colors cursor-pointer ${
                        config.batchCount === n
                          ? 'bg-white text-slate-900 font-medium shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              {/* Daily Study Budget */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-slate-600 font-medium">
                    Daily Study Budget
                    <InfoHint
                      text="Once scheduled session time for the current day reaches this cap, the simulated clock jumps to Day N+1 and each deck's daily new-card counter resets."
                      align="left"
                    />
                  </span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {config.dailyBudgetMin} min/d
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={120}
                  step={5}
                  value={config.dailyBudgetMin}
                  onChange={(e) => updateConfig({ dailyBudgetMin: Number(e.target.value) })}
                  className="w-full"
                />
              </div>

              {/* Desired Retention */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-slate-600 font-medium">
                    FSRS-7 Desired Retention
                    <InfoHint
                      text="Target recall probability R* used by FSRS7Algorithm.next_interval() to schedule each card's next due date."
                      align="left"
                    />
                  </span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {(config.desiredRetention * 100).toFixed(0)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={0.97}
                  step={0.01}
                  value={config.desiredRetention}
                  onChange={(e) => updateConfig({ desiredRetention: Number(e.target.value) })}
                  className="w-full"
                />
              </div>

              {/* FSRS-7 Urgency Eligibility Gate */}
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-medium text-slate-800">
                      FSRS-7 Eligibility Gate
                      <InfoHint
                        text="Enables getEligibleDecks(): sums urgencyCoeff(R) × estimatedTime across reviewed cards plus 2× estimatedTime for new cards within maxNewPerDay. Deck qualifies if sum ≥ 50% of sessionTime."
                        align="left"
                      />
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Urgency time ≥ 50% sessionTime
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={config.enableFsrsEligibility}
                    onClick={() =>
                      updateConfig({ enableFsrsEligibility: !config.enableFsrsEligibility })
                    }
                    className={`w-10 h-5 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                      config.enableFsrsEligibility ? 'bg-[#2563EB]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                        config.enableFsrsEligibility ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {config.enableFsrsEligibility && (
                  <div className="text-[11px] font-mono tabular-nums text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-2.5 py-2 space-y-0.5">
                    <div className="flex justify-between">
                      <span className="text-rose-700">R ≤ 85%</span>
                      <span>×1.5 est. time</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-amber-700">85% &lt; R ≤ 90%</span>
                      <span>×1.0 est. time</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#2563EB]">New (≤ daily cap)</span>
                      <span>×2.0 est. time</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">R &gt; 90% / capped</span>
                      <span>×0.0</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Live Next-Pick DRR Debt & Pre-Selection Pool Queue */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Pre-Selection State
                <InfoHint
                  text="Live DRR debt and card pool composition right before the next session is picked. Click Step +1 to observe how the winning deck shifts."
                  align="left"
                />
              </h2>
              <button
                type="button"
                onClick={() => setActiveView('decks')}
                className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
              >
                Edit decks
              </button>
            </div>

            {snapshot.nextFallbackUsed && config.enableFsrsEligibility && (
              <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5">
                All card decks below urgency threshold — fallback active.
              </div>
            )}

            <div className="divide-y divide-slate-100">
              {(() => {
                const eligible = snapshot.nextDebts.filter((d) => d.eligible);
                const maxDebt =
                  eligible.length > 0 ? Math.max(...eligible.map((d) => d.debt)) : -Infinity;
                return decks.map((deck) => {
                  const snap = snapshot.nextDebts.find((d) => d.deckId === deck.id);
                  const pool = snap?.poolSnapshot;
                  const isNext = snap && snap.eligible && snap.debt === maxDebt;
                  const total = Math.max(1, pool?.totalCards ?? 1);
                  return (
                    <div key={deck.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: deck.color }}
                          />
                          <span className="font-medium text-slate-800 truncate">{deck.name}</span>
                        </div>
                        <span
                          className={`font-mono tabular-nums shrink-0 ${
                            isNext ? 'text-[#2563EB] font-semibold' : 'text-slate-600'
                          }`}
                        >
                          {snap ? `${snap.debt >= 0 ? '+' : ''}${snap.debt.toFixed(3)}` : '0.000'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>
                          {deck.type === 'cards' ? 'Cards' : 'Drill'} · {(deck.sessionTime / 60_000).toFixed(1)}m · λ={deck.lambda.toFixed(2)}
                        </span>
                        <span
                          className={`font-mono ${
                            !snap?.eligible
                              ? 'text-slate-400'
                              : isNext
                                ? 'text-[#2563EB] font-medium'
                                : 'text-slate-500'
                          }`}
                        >
                          {!snap?.eligible ? 'filtered out' : isNext ? 'next pick' : ''}
                        </span>
                      </div>

                      {pool && (
                        <div className="space-y-1 pt-0.5">
                          <div className="w-full h-1.5 rounded-xs overflow-hidden flex bg-slate-100">
                            {pool.urgentCount > 0 && (
                              <div
                                style={{
                                  width: `${(pool.urgentCount / total) * 100}%`,
                                  backgroundColor: '#E11D48',
                                }}
                                title={`R ≤ 85%: ${pool.urgentCount}`}
                              />
                            )}
                            {pool.moderateCount > 0 && (
                              <div
                                style={{
                                  width: `${(pool.moderateCount / total) * 100}%`,
                                  backgroundColor: '#D97706',
                                }}
                                title={`85–90%: ${pool.moderateCount}`}
                              />
                            )}
                            {pool.newAvailableToday > 0 && (
                              <div
                                style={{
                                  width: `${(pool.newAvailableToday / total) * 100}%`,
                                  backgroundColor: '#2563EB',
                                }}
                                title={`New allowed today: ${pool.newAvailableToday}`}
                              />
                            )}
                            {pool.newCappedToday > 0 && (
                              <div
                                style={{
                                  width: `${(pool.newCappedToday / total) * 100}%`,
                                  backgroundColor: '#CBD5E1',
                                }}
                                title={`New capped today: ${pool.newCappedToday}`}
                              />
                            )}
                            {pool.freshCount > 0 && (
                              <div
                                style={{
                                  width: `${(pool.freshCount / total) * 100}%`,
                                  backgroundColor: '#E2E8F0',
                                }}
                                title={`R > 90%: ${pool.freshCount}`}
                              />
                            )}
                          </div>
                          <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500">
                            <span>
                              <span className="text-rose-700">{pool.urgentCount}≤85%</span>{' '}
                              <span className="text-amber-700">{pool.moderateCount}m</span>{' '}
                              <span className="text-[#2563EB]">
                                {pool.newAvailableToday}new
                              </span>{' '}
                              ({pool.newUsedToday}/{pool.maxNewPerDay})
                            </span>
                            <span
                              className={
                                pool.urgencyScoreMs >= pool.eligibilityThresholdMs
                                  ? 'text-emerald-700'
                                  : 'text-slate-400'
                              }
                            >
                              {(pool.urgencyScoreMs / 60_000).toFixed(1)}m/
                              {(pool.eligibilityThresholdMs / 60_000).toFixed(1)}m
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                });
              })()}
            </div>
          </section>
        </aside>

        {/* Main Viewport Stage */}
        <main className="flex-1 min-w-0 w-full">
          {activeView === 'overview' && (
            <OverviewStage
              decks={decks}
              sessions={snapshot.sessions}
              deckStats={snapshot.stats}
              simDay={snapshot.dayNumber}
              onInspectSession={handleInspectSession}
            />
          )}

          {activeView === 'decks' && (
            <DecksPoolView
              decks={decks}
              poolCardCounts={snapshot.poolCardCounts}
              seed={config.seed}
              onUpdateDeck={handleUpdateDeck}
              onAddDeck={handleAddDeck}
              onDuplicateDeck={handleDuplicateDeck}
              onDeleteDeck={handleDeleteDeck}
              onNormalizeProportions={handleNormalizeProportions}
              onApplyPreset={handleApplyPreset}
              onRegeneratePool={handleRegeneratePool}
              onSeedChange={(newSeed) => updateConfig({ seed: newSeed }, true)}
            />
          )}

          {activeView === 'sessions' && (
            <SessionLogView
              decks={decks}
              sessions={snapshot.sessions}
              selectedSessionIndex={selectedSessionIndex}
              onSelectSession={setSelectedSessionIndex}
              onInspectCard={handleInspectCard}
            />
          )}

          {activeView === 'cards' && (
            <CardInspectorView
              decks={decks}
              cards={snapshot.cards}
              simTimeMs={snapshot.simTimeMs}
              desiredRetention={config.desiredRetention}
              selectedCardId={selectedCardId}
              onSelectCard={setSelectedCardId}
            />
          )}
        </main>
      </div>
    </div>
  );
}
