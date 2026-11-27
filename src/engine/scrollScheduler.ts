import {Rating} from 'ts-fsrs';
import {
    FSRS7Algorithm,
    FSRS7_DEFAULT_WEIGHTS,
    FSRS7_MODEL_BOUNDS,
} from 'ts-fsrs/models/fsrs-7';
import {
    CardItem,
    CardReviewEntry,
    CardUrgencyBucket,
    DeckConfig,
    DeckDebtSnapshot,
    DeckPreSelectionPool,
    DeckSummaryStats,
    FSRS7CardState,
    PreSelectionCardSnapshot,
    SessionRecord,
    SimulationConfig,
} from './types';

export const DAY_MS = 86_400_000;

export const fsrs7 = new FSRS7Algorithm(FSRS7_DEFAULT_WEIGHTS, FSRS7_MODEL_BOUNDS);

/** Deterministic PRNG (Mulberry32) so pool generation & simulations are reproducible */
export function createRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Weighted random selection from the attached ScrollScheduler algorithm,
 * accepting an optional rng so simulations can be seeded.
 */
export function randomWeightedItem<T>(
    items: readonly T[],
    getWeight: (item: T) => number,
    rng: () => number = Math.random,
): T | undefined {
    const weights = items.map(getWeight);
    let totalWeight = 0;

    for (const weight of weights) {
        if (!Number.isFinite(weight) || weight < 0) {
            throw new RangeError('Weights must be finite, non-negative numbers');
        }

        totalWeight += weight;
        if (!Number.isFinite(totalWeight)) {
            throw new RangeError('Total weight must be finite');
        }
    }

    if (totalWeight === 0) {
        return undefined;
    }

    const threshold = rng() * totalWeight;
    let cumulativeWeight = 0;
    let lastPositiveIndex = -1;

    for (let i = 0; i < items.length; i++) {
        cumulativeWeight += weights[i];
        if (weights[i] > 0) {
            lastPositiveIndex = i;
        }
        if (threshold < cumulativeWeight) {
            return items[i];
        }
    }

    return items[lastPositiveIndex];
}

const RATING_LABELS: Record<1 | 2 | 3 | 4, 'Again' | 'Hard' | 'Good' | 'Easy'> = {
    1: 'Again',
    2: 'Hard',
    3: 'Good',
    4: 'Easy',
};

/** Compute current FSRS-7 retrievability at simTimeMs, or null if card is New */
export function getCardRetrievability(card: CardItem, simTimeMs: number): number | null {
    if (!card.fsrsState || card.lastReviewMs === null) return null;
    const elapsedDays = Math.max(0, (simTimeMs - card.lastReviewMs) / DAY_MS);
    return fsrs7.curve(elapsedDays, card.fsrsState).retrievability;
}

/**
 * Generate a credible random pool of flashcards for all card decks.
 * Non-new cards are initialized by replaying synthetic FSRS-7 review histories
 * so stability, stabilityFast, difficulty, and due dates are mathematically valid.
 */
export function generateCardPool(
    decks: DeckConfig[],
    desiredRetention: number,
    seed: number,
): CardItem[] {
    const rng = createRng(seed);
    const cards: CardItem[] = [];

    for (const deck of decks) {
        if (deck.type !== 'cards') continue;

        const count = Math.max(1, Math.round(deck.poolSize));
        const baseMs = Math.max(3, deck.avgCardTimeSec) * 1000;

        for (let i = 0; i < count; i++) {
            // Log-normal-ish jitter around avgCardTimeSec (0.65x .. 1.45x)
            const timeFactor = 0.65 + (rng() + rng()) * 0.4;
            const estimatedTime = Math.round(baseMs * timeFactor);

            // Determine initial maturity bucket
            const roll = rng();
            let targetReps = 0;
            if (deck.maturityProfile === 'all_new') {
                targetReps = 0;
            } else if (deck.maturityProfile === 'mixed') {
                if (roll < 0.35) targetReps = 0; // New
                else if (roll < 0.75) targetReps = 1 + Math.floor(rng() * 2); // Young (1-2 reps)
                else targetReps = 3 + Math.floor(rng() * 3); // Mature (3-5 reps)
            } else {
                // mature_heavy
                if (roll < 0.12) targetReps = 0;
                else if (roll < 0.45) targetReps = 1 + Math.floor(rng() * 2);
                else targetReps = 3 + Math.floor(rng() * 4);
            }

            let state: FSRS7CardState | undefined = undefined;
            let lapses = 0;
            let lastIntervalDays = 0;

            if (targetReps > 0) {
                for (let r = 0; r < targetReps; r++) {
                    const elapsedDays = r === 0 ? 0 : Math.max(0.05, lastIntervalDays * (0.85 + rng() * 0.35));
                    let rating: 1 | 2 | 3 | 4;
                    if (r === 0) {
                        rating =
                            randomWeightedItem<1 | 2 | 3 | 4>(
                                [1, 2, 3, 4],
                                (g) => (g === 3 ? 0.58 : g === 4 ? 0.16 : g === 2 ? 0.16 : 0.10),
                                rng,
                            ) ?? 3;
                    } else {
                        const R = fsrs7.curve(elapsedDays, state!).retrievability;
                        if (rng() > R) {
                            rating = 1;
                        } else {
                            rating =
                                randomWeightedItem<2 | 3 | 4>(
                                    [2, 3, 4],
                                    (g) => (g === 3 ? 0.68 : g === 2 ? 0.17 : 0.15),
                                    rng,
                                ) ?? 3;
                        }
                    }
                    if (rating === 1 && r > 0) lapses += 1;
                    const Rbefore = state ? fsrs7.curve(elapsedDays, state).retrievability : undefined;
                    state = fsrs7.next_state(state ?? null, elapsedDays, rating, Rbefore);
                    lastIntervalDays = Math.max(0.05, fsrs7.next_interval(state, desiredRetention));
                }
            }

            let lastReviewMs: number | null = null;
            let dueMs: number | null = null;

            if (state) {
                // Position card relative to t=0: some overdue, some due soon, some scheduled ahead
                const progressRatio = 0.25 + rng() * 1.15; // >1 means already overdue at t=0
                const daysSinceLast = lastIntervalDays * progressRatio;
                lastReviewMs = -Math.round(daysSinceLast * DAY_MS);
                dueMs = Math.round(lastReviewMs + lastIntervalDays * DAY_MS);
            }

            cards.push({
                id: `${deck.id}-c${String(i + 1).padStart(3, '0')}`,
                deckId: deck.id,
                label: `Card #${i + 1}`,
                estimatedTime,
                fsrsState: state,
                lastReviewMs,
                dueMs,
                reps: targetReps,
                lapses,
                history: [],
            });
        }
    }

    return cards;
}

/**
 * Faithful implementation of the user's ScrollScheduler DRR deficit algorithm,
 * extended with credible FSRS-7 flashcard session simulation and full trace snapshots.
 */
export class ScrollScheduler {
    decks: DeckConfig[];
    cards: CardItem[];
    sessions: SessionRecord[] = [];
    config: SimulationConfig;
    simTimeMs: number = 0;
    dayNumber: number = 1;
    dayStudyMs: number = 0;
    /** Number of unseen new cards introduced per deck on the current simulated day */
    newIntroducedToday: Record<string, number> = {};
    private rng: () => number;

    constructor(decks: DeckConfig[], cards: CardItem[], config: SimulationConfig) {
        this.decks = decks;
        // Deep clone cards so each simulation run mutates its own clean copy
        this.cards = cards.map((c) => ({
            ...c,
            fsrsState: c.fsrsState ? {...c.fsrsState} : undefined,
            history: c.history.map((h) => ({...h})),
        }));
        this.config = config;
        // Separate seed offset for review simulation so it doesn't correlate with pool generation
        this.rng = createRng((config.seed ^ 0x9e3779b9) >>> 0);
    }

    getUrgencyCoeff(r: number) {
        if (r > 0.9) {
            return 0;
        } else if (r > 0.85) {
            return 1;
        } else {
            return 1.5;
        }
    }

    /**
     * Evaluate a card deck's exact pre-selection pool state & urgency-weighted time score
     * at the current simulated clock, respecting the deck's maxNewPerDay cap.
     */
    evaluateDeckPoolSnapshot(deck: DeckConfig, includeCards: boolean): DeckPreSelectionPool {
        const deckCards = this.cards.filter((c) => c.deckId === deck.id);
        const newUsedToday = this.newIntroducedToday[deck.id] ?? 0;
        const maxNewPerDay = Math.max(0, Math.round(deck.maxNewPerDay ?? 20));
        let remainingNewQuota = Math.max(0, maxNewPerDay - newUsedToday);

        let newTotal = 0;
        let newAvailableToday = 0;
        let newCappedToday = 0;
        let urgentCount = 0;
        let moderateCount = 0;
        let freshCount = 0;
        let dueCount = 0;
        let rSum = 0;
        let rCount = 0;
        let urgencyScoreMs = 0;

        const cardSnapshots: PreSelectionCardSnapshot[] = [];

        for (const c of deckCards) {
            if (c.fsrsState) {
                const elapsedDays = Math.max(0, (this.simTimeMs - (c.lastReviewMs ?? 0)) / DAY_MS);
                const r = fsrs7.curve(elapsedDays, c.fsrsState).retrievability;
                const coeff = this.getUrgencyCoeff(r);
                const weightedMs = coeff * c.estimatedTime;
                urgencyScoreMs += weightedMs;

                rSum += r;
                rCount += 1;
                if (c.dueMs !== null && c.dueMs <= this.simTimeMs) dueCount += 1;

                let bucket: CardUrgencyBucket;
                if (r > 0.9) {
                    freshCount += 1;
                    bucket = 'fresh';
                } else if (r > 0.85) {
                    moderateCount += 1;
                    bucket = 'moderate';
                } else {
                    urgentCount += 1;
                    bucket = 'urgent';
                }

                if (includeCards) {
                    cardSnapshots.push({
                        cardId: c.id,
                        bucket,
                        estimatedTimeMs: c.estimatedTime,
                        retrievability: r,
                        stability: c.fsrsState.stability,
                        stabilityFast: c.fsrsState.stabilityFast,
                        difficulty: c.fsrsState.difficulty,
                        dueMs: c.dueMs,
                        urgencyCoeff: coeff,
                        urgencyWeightedMs: weightedMs,
                        reps: c.reps,
                        lapses: c.lapses,
                    });
                }
            } else {
                newTotal += 1;
                let coeff = 0;
                let bucket: CardUrgencyBucket = 'new_capped';
                if (remainingNewQuota > 0) {
                    remainingNewQuota -= 1;
                    newAvailableToday += 1;
                    coeff = 2;
                    bucket = 'new_available';
                } else {
                    newCappedToday += 1;
                }
                const weightedMs = coeff * c.estimatedTime;
                urgencyScoreMs += weightedMs;

                if (includeCards) {
                    cardSnapshots.push({
                        cardId: c.id,
                        bucket,
                        estimatedTimeMs: c.estimatedTime,
                        retrievability: null,
                        stability: null,
                        stabilityFast: null,
                        difficulty: null,
                        dueMs: null,
                        urgencyCoeff: coeff,
                        urgencyWeightedMs: weightedMs,
                        reps: c.reps,
                        lapses: c.lapses,
                    });
                }
            }
        }

        if (includeCards) {
            // Sort most urgent cards first, then by lowest retrievability
            cardSnapshots.sort((a, b) => {
                if (b.urgencyWeightedMs !== a.urgencyWeightedMs) {
                    return b.urgencyWeightedMs - a.urgencyWeightedMs;
                }
                const ra = a.retrievability ?? 2;
                const rb = b.retrievability ?? 2;
                return ra - rb;
            });
        }

        return {
            totalCards: deckCards.length,
            newTotal,
            newUsedToday,
            maxNewPerDay,
            newAvailableToday,
            newCappedToday,
            urgentCount,
            moderateCount,
            freshCount,
            dueCount,
            avgRetrievability: rCount > 0 ? rSum / rCount : null,
            urgencyScoreMs,
            eligibilityThresholdMs: deck.sessionTime * 0.5,
            cards: cardSnapshots,
        };
    }

    /**
     * Matches ScrollScheduler.getEligibleDecks():
     * Drills are always eligible. When FSRS-7 eligibility is enabled, card decks require
     * their urgency-weighted pool time (respecting maxNewPerDay) to reach >= 0.5 * sessionTime.
     */
    getEligibleDecks(
        poolSnapshots?: Map<string, DeckPreSelectionPool>,
    ): { decks: DeckConfig[]; fallbackUsed: boolean } {
        if (!this.config.enableFsrsEligibility) {
            return {decks: this.decks, fallbackUsed: false};
        }

        const drills = this.decks.filter((d) => d.type === 'drill');
        const cardDecks = this.decks.filter((d) => d.type === 'cards');
        const eligibleCards: DeckConfig[] = [];

        for (const deck of cardDecks) {
            const snap =
                poolSnapshots?.get(deck.id) ?? this.evaluateDeckPoolSnapshot(deck, false);
            if (snap.urgencyScoreMs >= snap.eligibilityThresholdMs) {
                eligibleCards.push(deck);
            }
        }

        const combined = [...eligibleCards, ...drills];
        if (combined.length > 0) {
            return {decks: combined, fallbackUsed: false};
        }
        // Safety fallback: if nothing meets urgency threshold, fall back to all decks
        return {decks: this.decks, fallbackUsed: true};
    }

    /** Compute DRR debts and pre-selection pool snapshots for all decks */
    computeDebts(includeCardSnapshots = false): {
        debts: DeckDebtSnapshot[];
        fallbackUsed: boolean;
    } {
        const poolSnapshots = new Map<string, DeckPreSelectionPool>();
        for (const deck of this.decks) {
            if (deck.type === 'cards') {
                poolSnapshots.set(
                    deck.id,
                    this.evaluateDeckPoolSnapshot(deck, includeCardSnapshots),
                );
            }
        }

        const {decks: eligibleDecks, fallbackUsed} = this.getEligibleDecks(poolSnapshots);
        const eligibleSet = new Set(eligibleDecks.map((d) => d.id));
        const totalSessions = this.sessions.length;
        const totalAllTime = this.sessions.reduce((acc, s) => acc + s.scheduledTimeMs, 0);

        const debts: DeckDebtSnapshot[] = this.decks.map((deck) => {
            const deckSessions = this.sessions.filter((s) => s.deckId === deck.id);
            const deckTime = deckSessions.reduce((acc, s) => acc + s.scheduledTimeMs, 0);

            const actualSessionProp = totalSessions === 0 ? 0 : deckSessions.length / totalSessions;
            const actualTimeProp = totalAllTime === 0 ? 0 : deckTime / totalAllTime;

            const sessionDeficit = deck.sessionProportion - actualSessionProp;
            const timeDeficit = deck.timeProportion - actualTimeProp;
            const debt = deck.lambda * sessionDeficit + (1 - deck.lambda) * timeDeficit;

            return {
                deckId: deck.id,
                eligible: eligibleSet.has(deck.id),
                actualSessionProp,
                actualTimeProp,
                sessionDeficit,
                timeDeficit,
                debt,
                poolSnapshot: poolSnapshots.get(deck.id),
            };
        });

        return {debts, fallbackUsed};
    }

    /**
     * Simulate a flashcard session for a "cards" deck until sessionTime is filled.
     * Prioritizes overdue / lowest-retrievability cards, then new cards, then lowest-R review cards.
     */
    private simulateCardSession(
        deck: DeckConfig,
        sessionIndex: number,
        sessionStartMs: number,
    ): { reviews: Array<CardReviewEntry & { cardId: string; cardLabel: string }>; actualTimeMs: number } {
        const deckCards = this.cards.filter((c) => c.deckId === deck.id);
        if (deckCards.length === 0) {
            return {reviews: [], actualTimeMs: deck.sessionTime};
        }

        const reviews: Array<CardReviewEntry & { cardId: string; cardLabel: string }> = [];
        const seenInSession = new Set<string>();
        let elapsedSessionMs = 0;

        // Loop until we hit or slightly cross sessionTime (cap iterations for safety)
        const maxReviews = Math.max(1, Math.min(200, Math.ceil(deck.sessionTime / 2000)));

        for (let step = 0; step < maxReviews; step++) {
            if (elapsedSessionMs >= deck.sessionTime && reviews.length > 0) break;

            const nowMs = sessionStartMs + elapsedSessionMs;

            // Prefer cards not yet reviewed in this exact session (unless pool is tiny or card lapsed)
            let candidates = deckCards.filter((c) => !seenInSession.has(c.id));
            if (candidates.length === 0) {
                candidates = deckCards;
            }

            // Partition into due cards, allowed new cards (respecting maxNewPerDay), and reviewed future cards
            const dueCards = candidates.filter(
                (c) => c.fsrsState !== undefined && c.dueMs !== null && c.dueMs <= nowMs,
            );
            const newUsedToday = this.newIntroducedToday[deck.id] ?? 0;
            const maxNewPerDay = Math.max(0, Math.round(deck.maxNewPerDay ?? 20));
            const newAllowedNow = Math.max(0, maxNewPerDay - newUsedToday);
            const newCards =
                newAllowedNow > 0 ? candidates.filter((c) => c.fsrsState === undefined) : [];
            const reviewedCandidates = candidates.filter((c) => c.fsrsState !== undefined);

            let chosen: CardItem | undefined;

            if (dueCards.length > 0) {
                // Weight due cards by urgency (1 - R + small floor), using user's randomWeightedItem
                chosen = randomWeightedItem(
                    dueCards,
                    (c) => {
                        const R = getCardRetrievability(c, nowMs) ?? 0.5;
                        return Math.max(0.05, 1.05 - R);
                    },
                    this.rng,
                );
            } else if (newCards.length > 0) {
                // Introduce a new card (within maxNewPerDay limit)
                chosen = newCards[Math.floor(this.rng() * newCards.length)];
            } else if (reviewedCandidates.length > 0) {
                // Ahead-of-schedule review of already-introduced cards weighted by lowest retrievability
                chosen = randomWeightedItem(
                    reviewedCandidates,
                    (c) => {
                        const R = getCardRetrievability(c, nowMs) ?? 0.5;
                        return Math.max(0.02, Math.pow(1.02 - R, 2));
                    },
                    this.rng,
                );
            } else {
                // Pool contains only capped new cards and zero reviewed cards — stop session cleanly
                break;
            }

            if (!chosen) break;

            const stateBefore: FSRS7CardState | null = chosen.fsrsState
                ? {...chosen.fsrsState}
                : null;
            const elapsedDays =
                chosen.lastReviewMs !== null ? Math.max(0, (nowMs - chosen.lastReviewMs) / DAY_MS) : 0;
            const retrievabilityBefore = stateBefore
                ? fsrs7.curve(elapsedDays, stateBefore).retrievability
                : null;

            // Credible recall simulation driven by FSRS-7 retrievability
            let rating: 1 | 2 | 3 | 4;
            if (retrievabilityBefore === null) {
                // New card first encounter distribution
                rating =
                    randomWeightedItem<1 | 2 | 3 | 4>(
                        [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy] as (1 | 2 | 3 | 4)[],
                        (g) => (g === 3 ? 0.52 : g === 2 ? 0.18 : g === 4 ? 0.15 : 0.15),
                        this.rng,
                    ) ?? 3;
            } else {
                // Recall succeeds with probability R; fails with probability (1 - R)
                const recallRoll = this.rng();
                if (recallRoll > retrievabilityBefore) {
                    rating = 1; // Again (lapse)
                } else {
                    // Higher R and lower difficulty skew toward Easy; lower R / high D skew toward Hard
                    const dNorm = (stateBefore!.difficulty - 1) / 9; // 0..1
                    const easyW = Math.max(0.04, 0.24 * retrievabilityBefore * (1 - 0.65 * dNorm));
                    const hardW = Math.max(0.06, 0.26 * (1.1 - retrievabilityBefore + 0.5 * dNorm));
                    const goodW = Math.max(0.35, 1 - easyW - hardW);
                    rating =
                        randomWeightedItem<2 | 3 | 4>(
                            [2, 3, 4],
                            (g) => (g === 2 ? hardW : g === 3 ? goodW : easyW),
                            this.rng,
                        ) ?? 3;
                }
            }

            // Apply real FSRS-7 state transition
            const stateAfter = fsrs7.next_state(
                stateBefore,
                elapsedDays,
                rating,
                retrievabilityBefore ?? undefined,
            );
            const nextIntervalDays = Math.max(
                0.0007, // ~1 min floor
                fsrs7.next_interval(stateAfter, this.config.desiredRetention),
            );

            // Estimate review duration (lapses & hard cards take slightly longer, easy faster)
            const ratingSpeedFactor =
                rating === 1 ? 1.35 : rating === 2 ? 1.18 : rating === 4 ? 0.72 : 1.0;
            const jitter = 0.8 + this.rng() * 0.4;
            const timeSpentMs = Math.round(chosen.estimatedTime * ratingSpeedFactor * jitter);

            const entry: CardReviewEntry = {
                sessionIndex,
                simTimeMs: nowMs,
                elapsedDays,
                rating,
                ratingLabel: RATING_LABELS[rating],
                retrievabilityBefore,
                stateBefore,
                stateAfter,
                nextIntervalDays,
                timeSpentMs,
            };

            // Mutate card state credibly
            chosen.fsrsState = stateAfter;
            chosen.lastReviewMs = nowMs;
            chosen.dueMs = Math.round(nowMs + nextIntervalDays * DAY_MS);
            chosen.reps += 1;
            if (stateBefore === null) {
                this.newIntroducedToday[deck.id] = (this.newIntroducedToday[deck.id] ?? 0) + 1;
            } else if (rating === 1) {
                chosen.lapses += 1;
            }
            chosen.history.push(entry);

            // If lapsed, allow card to potentially re-appear later in same session; otherwise mark seen
            if (rating !== 1) {
                seenInSession.add(chosen.id);
            }

            reviews.push({
                ...entry,
                cardId: chosen.id,
                cardLabel: chosen.label,
            });

            elapsedSessionMs += timeSpentMs;
        }

        return {reviews, actualTimeMs: elapsedSessionMs};
    }

    /** Select and execute one session step via the DRR algorithm */
    selectSession(): SessionRecord | null {
        if (this.decks.length === 0) return null;

        // Capture full pre-selection pool snapshots (deck buckets + per-card states) right BEFORE selection
        const {debts, fallbackUsed} = this.computeDebts(true);
        const eligibleDebts = debts.filter((d) => d.eligible);
        if (eligibleDebts.length === 0) return null;

        const maxDebt = Math.max(...eligibleDebts.map((d) => d.debt));
        const winnerSnap = eligibleDebts.find((d) => d.debt === maxDebt);
        if (!winnerSnap) return null;

        const selected = this.decks.find((d) => d.id === winnerSnap.deckId);
        if (!selected) return null;

        const sessionIndex = this.sessions.length + 1;
        const startTimeMs = this.simTimeMs;
        const currentDay = this.dayNumber;

        let reviews: Array<CardReviewEntry & { cardId: string; cardLabel: string }> = [];
        let actualTimeMs = selected.sessionTime;

        if (selected.type === 'cards') {
            const sim = this.simulateCardSession(selected, sessionIndex, startTimeMs);
            reviews = sim.reviews;
            actualTimeMs = sim.actualTimeMs;
        }
        // Note: drills are mini exercises — simulation intentionally does nothing with flashcards

        // Advance simulated clock; wrap to next day once daily study budget is reached
        this.simTimeMs += selected.sessionTime;
        this.dayStudyMs += selected.sessionTime;
        const dailyCapMs = Math.max(5, this.config.dailyBudgetMin) * 60_000;
        if (this.dayStudyMs >= dailyCapMs) {
            this.dayNumber += 1;
            this.simTimeMs = (this.dayNumber - 1) * DAY_MS;
            this.dayStudyMs = 0;
            this.newIntroducedToday = {};
        }

        // Create record and compute post-session empirical proportions
        const record: SessionRecord = {
            index: sessionIndex,
            deckId: selected.id,
            deckName: selected.name,
            deckType: selected.type,
            deckColor: selected.color,
            scheduledTimeMs: selected.sessionTime,
            actualTimeMs,
            startTimeMs,
            dayNumber: currentDay,
            debts,
            selectedDebt: winnerSnap.debt,
            fallbackUsed,
            reviews,
            postSessionProportions: {},
        };

        this.sessions.push(record);

        // Keep memory bounded on very long runs (>250 sessions) by trimming only per-card arrays on oldest sessions
        // while keeping all deck-level pre-selection pool aggregates intact
        if (this.sessions.length > 250) {
            const stale = this.sessions[this.sessions.length - 251];
            for (const d of stale.debts) {
                if (d.poolSnapshot && d.poolSnapshot.cards.length > 0) {
                    d.poolSnapshot.cards = [];
                }
            }
        }

        const totalSessions = this.sessions.length;
        const totalTime = this.sessions.reduce((acc, s) => acc + s.scheduledTimeMs, 0);
        for (const deck of this.decks) {
            const dSessions = this.sessions.filter((s) => s.deckId === deck.id);
            const dTime = dSessions.reduce((acc, s) => acc + s.scheduledTimeMs, 0);
            record.postSessionProportions[deck.id] = {
                sessionProp: totalSessions === 0 ? 0 : dSessions.length / totalSessions,
                timeProp: totalTime === 0 ? 0 : dTime / totalTime,
            };
        }

        return record;
    }

    /** Run N sessions sequentially */
    runSteps(count: number): SessionRecord[] {
        const added: SessionRecord[] = [];
        for (let i = 0; i < count; i++) {
            const rec = this.selectSession();
            if (!rec) break;
            added.push(rec);
        }
        return added;
    }

    /** Aggregate per-deck scheduling & FSRS-7 pool metrics */
    getDeckStats(): DeckSummaryStats[] {
        const totalSessions = this.sessions.length;
        const totalTime = this.sessions.reduce((acc, s) => acc + s.scheduledTimeMs, 0);
        const {debts: currentDebts} = this.computeDebts(false);
        const debtMap = new Map(currentDebts.map((d) => [d.deckId, d]));

        return this.decks.map((deck) => {
            const deckSessions = this.sessions.filter((s) => s.deckId === deck.id);
            const deckTime = deckSessions.reduce((acc, s) => acc + s.scheduledTimeMs, 0);
            const actualSessionProp = totalSessions === 0 ? 0 : deckSessions.length / totalSessions;
            const actualTimeProp = totalTime === 0 ? 0 : deckTime / totalTime;

            const deckCards = this.cards.filter((c) => c.deckId === deck.id);
            const reviewedCards = deckCards.filter((c) => c.fsrsState !== undefined);
            const dueCards = reviewedCards.filter((c) => c.dueMs !== null && c.dueMs <= this.simTimeMs);

            const allReviews = deckSessions.flatMap((s) => s.reviews);
            const passedReviews = allReviews.filter((r) => r.rating > 1).length;

            let avgStability: number | null = null;
            let avgStabilityFast: number | null = null;
            let avgDifficulty: number | null = null;
            let avgRetrievability: number | null = null;

            if (reviewedCards.length > 0) {
                avgStability =
                    reviewedCards.reduce((acc, c) => acc + c.fsrsState!.stability, 0) / reviewedCards.length;
                avgStabilityFast =
                    reviewedCards.reduce((acc, c) => acc + c.fsrsState!.stabilityFast, 0) /
                    reviewedCards.length;
                avgDifficulty =
                    reviewedCards.reduce((acc, c) => acc + c.fsrsState!.difficulty, 0) /
                    reviewedCards.length;
                const rValues = reviewedCards
                    .map((c) => getCardRetrievability(c, this.simTimeMs))
                    .filter((r): r is number => r !== null);
                avgRetrievability =
                    rValues.length > 0 ? rValues.reduce((a, b) => a + b, 0) / rValues.length : null;
            }

            const snap = debtMap.get(deck.id);
            const poolSnap = snap?.poolSnapshot;

            return {
                deckId: deck.id,
                sessionCount: deckSessions.length,
                totalTimeMs: deckTime,
                actualSessionProp,
                actualTimeProp,
                sessionError: actualSessionProp - deck.sessionProportion,
                timeError: actualTimeProp - deck.timeProportion,
                currentDebt: snap?.debt ?? 0,
                cardsTotal: deckCards.length,
                cardsNew: deckCards.length - reviewedCards.length,
                cardsDue: dueCards.length,
                newUsedToday: this.newIntroducedToday[deck.id] ?? 0,
                maxNewPerDay: deck.maxNewPerDay ?? 0,
                urgencyScoreMs: poolSnap?.urgencyScoreMs ?? 0,
                eligibilityThresholdMs: poolSnap?.eligibilityThresholdMs ?? deck.sessionTime * 0.5,
                totalReviews: allReviews.length,
                passRate: allReviews.length > 0 ? passedReviews / allReviews.length : null,
                avgStability,
                avgStabilityFast,
                avgDifficulty,
                avgRetrievability,
            };
        });
    }
}
