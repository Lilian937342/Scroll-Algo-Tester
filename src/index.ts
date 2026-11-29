// Public library entry point — exports only the scheduling algorithm & types (no UI/React code)

export {
    DAY_MS,
    fsrs7,
    randomWeightedItem,
    getUrgencyCoeff,
    getCardRetrievability,
    evaluateDeckUrgency,
    getEligibleDecks,
    computeDeckDebts,
    selectNextDeck,
} from './engine/core';

export type {
    SchedulerDeck,
    SchedulerCard,
    SchedulerSession,
    EligibilityOptions,
    DeckUrgencyResult,
    DeckDebtResult,
    SelectNextDeckResult,
} from './engine/core';

export {
    ScrollScheduler,
    createRng,
    generateCardPool,
} from './engine/scrollScheduler';

export type {
    DeckType,
    PoolMaturityProfile,
    FSRS7CardState,
    DeckConfig,
    CardReviewEntry,
    CardItem,
    CardUrgencyBucket,
    PreSelectionCardSnapshot,
    DeckPreSelectionPool,
    DeckDebtSnapshot,
    SessionRecord,
    SimulationConfig,
    DeckSummaryStats,
} from './engine/types';
