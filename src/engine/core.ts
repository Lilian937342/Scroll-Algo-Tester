import {
    FSRS7Algorithm,
    FSRS7_DEFAULT_WEIGHTS,
    FSRS7_MODEL_BOUNDS,
} from 'ts-fsrs/models/fsrs-7';
import type {DeckType, FSRS7CardState} from './types';

export const DAY_MS = 86_400_000;

export const fsrs7 = new FSRS7Algorithm(FSRS7_DEFAULT_WEIGHTS, FSRS7_MODEL_BOUNDS);

/** Minimal deck shape required by the scheduling algorithm */
export interface SchedulerDeck {
    id: string;
    type: DeckType;
    /** Target session duration in milliseconds */
    sessionTime: number;
    /** Target proportion of session count (0..1) */
    sessionProportion: number;
    /** Target proportion of total study time (0..1) */
    timeProportion: number;
    /** Weight between session deficit (1) and time deficit (0) */
    lambda: number;
    /** Optional daily cap on new cards introduced (defaults to Infinity when omitted) */
    maxNewPerDay?: number;
}

/** Minimal flashcard shape required by FSRS-7 urgency & eligibility checks */
export interface SchedulerCard {
    deckId: string;
    estimatedTime: number;
    fsrsState?: FSRS7CardState;
    lastReviewMs?: number | null;
    dueMs?: number | null;
}

/** Minimal historical session record required by DRR deficit calculation */
export interface SchedulerSession {
    deckId: string;
    /** Session duration in milliseconds */
    time: number;
}

export interface EligibilityOptions {
    /** Current wall-clock or simulated timestamp in ms (defaults to Date.now()) */
    nowMs?: number;
    /** Whether FSRS-7 urgency filtering is enabled (defaults to true) */
    enableFsrsEligibility?: boolean;
    /** Count of new cards already introduced today per deckId */
    newIntroducedToday?: Readonly<Record<string, number>>;
    /** Fraction of sessionTime required in urgency-weighted time (defaults to 0.5) */
    minSessionFraction?: number;
    /** Optional custom FSRS-7 algorithm instance (defaults to shared default-weight instance) */
    algorithm?: FSRS7Algorithm;
}

export interface DeckUrgencyResult {
    deckId: string;
    eligible: boolean;
    urgencyScoreMs: number;
    eligibilityThresholdMs: number;
    urgentCount: number;
    moderateCount: number;
    freshCount: number;
    dueCount: number;
    newTotal: number;
    newUsedToday: number;
    newAvailableToday: number;
    newCappedToday: number;
}

export interface DeckDebtResult {
    deckId: string;
    eligible: boolean;
    actualSessionProp: number;
    actualTimeProp: number;
    sessionDeficit: number;
    timeDeficit: number;
    debt: number;
}

export interface SelectNextDeckResult<D extends SchedulerDeck = SchedulerDeck> {
    selectedDeck: D | undefined;
    debts: DeckDebtResult[];
    fallbackUsed: boolean;
}

/** Weighted random selection accepting an optional RNG function */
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

/** Urgency multiplier mapped from FSRS-7 retrievability R */
export function getUrgencyCoeff(r: number): number {
    if (r > 0.9) {
        return 0;
    } else if (r > 0.85) {
        return 1;
    } else {
        return 1.5;
    }
}

/** Compute current FSRS-7 retrievability at nowMs, or null if card is New */
export function getCardRetrievability(
    card: Pick<SchedulerCard, 'fsrsState' | 'lastReviewMs'>,
    nowMs: number,
    algorithm: FSRS7Algorithm = fsrs7,
): number | null {
    if (!card.fsrsState || card.lastReviewMs == null) return null;
    const elapsedDays = Math.max(0, (nowMs - card.lastReviewMs) / DAY_MS);
    return algorithm.curve(elapsedDays, card.fsrsState).retrievability;
}

/**
 * Evaluate a single card deck's urgency-weighted time score and eligibility
 * against minSessionFraction * deck.sessionTime, respecting maxNewPerDay.
 */
export function evaluateDeckUrgency(
    deck: SchedulerDeck,
    deckCards: readonly SchedulerCard[],
    options: EligibilityOptions = {},
): DeckUrgencyResult {
    const nowMs = options.nowMs ?? Date.now();
    const minFraction = options.minSessionFraction ?? 0.5;
    const algorithm = options.algorithm ?? fsrs7;
    const newUsedToday = options.newIntroducedToday?.[deck.id] ?? 0;
    const maxNewPerDay =
        deck.maxNewPerDay === undefined ? Infinity : Math.max(0, Math.round(deck.maxNewPerDay));
    let remainingNewQuota = Number.isFinite(maxNewPerDay)
        ? Math.max(0, maxNewPerDay - newUsedToday)
        : Infinity;

    let urgencyScoreMs = 0;
    let urgentCount = 0;
    let moderateCount = 0;
    let freshCount = 0;
    let dueCount = 0;
    let newTotal = 0;
    let newAvailableToday = 0;
    let newCappedToday = 0;

    for (const card of deckCards) {
        if (card.fsrsState) {
            const elapsedDays = Math.max(0, (nowMs - (card.lastReviewMs ?? 0)) / DAY_MS);
            const r = algorithm.curve(elapsedDays, card.fsrsState).retrievability;
            const coeff = getUrgencyCoeff(r);
            urgencyScoreMs += coeff * card.estimatedTime;

            if (card.dueMs != null && card.dueMs <= nowMs) dueCount += 1;
            if (r > 0.9) freshCount += 1;
            else if (r > 0.85) moderateCount += 1;
            else urgentCount += 1;
        } else {
            newTotal += 1;
            if (remainingNewQuota > 0) {
                if (Number.isFinite(remainingNewQuota)) remainingNewQuota -= 1;
                newAvailableToday += 1;
                urgencyScoreMs += 2 * card.estimatedTime;
            } else {
                newCappedToday += 1;
            }
        }
    }

    const eligibilityThresholdMs = deck.sessionTime * minFraction;

    return {
        deckId: deck.id,
        eligible: urgencyScoreMs >= eligibilityThresholdMs,
        urgencyScoreMs,
        eligibilityThresholdMs,
        urgentCount,
        moderateCount,
        freshCount,
        dueCount,
        newTotal,
        newUsedToday,
        newAvailableToday,
        newCappedToday,
    };
}

/**
 * Filter candidate decks by FSRS-7 urgency criteria.
 * Drills are always eligible; falls back to all decks if none pass.
 */
export function getEligibleDecks<D extends SchedulerDeck>(
    decks: readonly D[],
    cards: readonly SchedulerCard[] = [],
    options: EligibilityOptions = {},
): { decks: D[]; fallbackUsed: boolean; urgencyByDeck: Map<string, DeckUrgencyResult> } {
    const urgencyByDeck = new Map<string, DeckUrgencyResult>();

    if (options.enableFsrsEligibility === false) {
        return {decks: [...decks], fallbackUsed: false, urgencyByDeck};
    }

    const drills = decks.filter((d) => d.type === 'drill');
    const cardDecks = decks.filter((d) => d.type === 'cards');
    const eligibleCards: D[] = [];

    for (const deck of cardDecks) {
        const deckCards = cards.filter((c) => c.deckId === deck.id);
        const result = evaluateDeckUrgency(deck, deckCards, options);
        urgencyByDeck.set(deck.id, result);
        if (result.eligible) {
            eligibleCards.push(deck);
        }
    }

    const combined = [...eligibleCards, ...drills];
    if (combined.length > 0) {
        return {decks: combined, fallbackUsed: false, urgencyByDeck};
    }
    return {decks: [...decks], fallbackUsed: true, urgencyByDeck};
}

/** Compute DRR session/time deficits and weighted debts for all decks */
export function computeDeckDebts(
    decks: readonly SchedulerDeck[],
    sessions: readonly SchedulerSession[],
    eligibleDeckIds?: ReadonlySet<string>,
): DeckDebtResult[] {
    const totalSessions = sessions.length;
    const totalAllTime = sessions.reduce((acc, s) => acc + s.time, 0);

    return decks.map((deck) => {
        const deckSessions = sessions.filter((s) => s.deckId === deck.id);
        const deckTime = deckSessions.reduce((acc, s) => acc + s.time, 0);

        const actualSessionProp = totalSessions === 0 ? 0 : deckSessions.length / totalSessions;
        const actualTimeProp = totalAllTime === 0 ? 0 : deckTime / totalAllTime;

        const sessionDeficit = deck.sessionProportion - actualSessionProp;
        const timeDeficit = deck.timeProportion - actualTimeProp;
        const debt = deck.lambda * sessionDeficit + (1 - deck.lambda) * timeDeficit;

        return {
            deckId: deck.id,
            eligible: eligibleDeckIds ? eligibleDeckIds.has(deck.id) : true,
            actualSessionProp,
            actualTimeProp,
            sessionDeficit,
            timeDeficit,
            debt,
        };
    });
}

/**
 * Stateless entry point to pick the next deck using FSRS-7 eligibility + DRR deficit math.
 */
export function selectNextDeck<D extends SchedulerDeck>(
    decks: readonly D[],
    sessions: readonly SchedulerSession[],
    cards: readonly SchedulerCard[] = [],
    options: EligibilityOptions = {},
): SelectNextDeckResult<D> {
    if (decks.length === 0) {
        return {selectedDeck: undefined, debts: [], fallbackUsed: false};
    }

    const {decks: eligibleDecks, fallbackUsed} = getEligibleDecks(decks, cards, options);
    const eligibleSet = new Set(eligibleDecks.map((d) => d.id));
    const debts = computeDeckDebts(decks, sessions, eligibleSet);
    const eligibleDebts = debts.filter((d) => d.eligible);

    if (eligibleDebts.length === 0) {
        return {selectedDeck: undefined, debts, fallbackUsed};
    }

    const maxDebt = Math.max(...eligibleDebts.map((d) => d.debt));
    const winner = eligibleDebts.find((d) => d.debt === maxDebt);
    const selectedDeck = winner ? decks.find((d) => d.id === winner.deckId) : undefined;

    return {selectedDeck, debts, fallbackUsed};
}
