export type DeckType = 'cards' | 'drill';

export type PoolMaturityProfile = 'all_new' | 'mixed' | 'mature_heavy';

export interface FSRS7CardState {
  stability: number;
  stabilityFast: number;
  difficulty: number;
}

export interface DeckConfig {
  id: string;
  name: string;
  color: string;
  type: DeckType;
  /** Session duration in milliseconds (matches ScrollScheduler.sessionTime) */
  sessionTime: number;
  /** Target proportion of session count (0..1) */
  sessionProportion: number;
  /** Target proportion of total study time (0..1) */
  timeProportion: number;
  /** Weight between session deficit (1) and time deficit (0) */
  lambda: number;
  /** Card pool generation settings (used only when type === 'cards') */
  poolSize: number;
  avgCardTimeSec: number;
  maturityProfile: PoolMaturityProfile;
  /** Maximum number of unseen new cards allowed to be introduced per simulated day */
  maxNewPerDay: number;
}

export interface CardReviewEntry {
  sessionIndex: number;
  simTimeMs: number;
  elapsedDays: number;
  rating: 1 | 2 | 3 | 4;
  ratingLabel: 'Again' | 'Hard' | 'Good' | 'Easy';
  retrievabilityBefore: number | null;
  stateBefore: FSRS7CardState | null;
  stateAfter: FSRS7CardState;
  nextIntervalDays: number;
  timeSpentMs: number;
}

export interface CardItem {
  id: string;
  deckId: string;
  label: string;
  estimatedTime: number; // ms
  fsrsState?: FSRS7CardState;
  lastReviewMs: number | null;
  dueMs: number | null;
  reps: number;
  lapses: number;
  history: CardReviewEntry[];
}

export type CardUrgencyBucket =
  | 'urgent'
  | 'moderate'
  | 'new_available'
  | 'new_capped'
  | 'fresh';

export interface PreSelectionCardSnapshot {
  cardId: string;
  bucket: CardUrgencyBucket;
  estimatedTimeMs: number;
  retrievability: number | null;
  stability: number | null;
  stabilityFast: number | null;
  difficulty: number | null;
  dueMs: number | null;
  urgencyCoeff: number;
  urgencyWeightedMs: number;
  reps: number;
  lapses: number;
}

export interface DeckPreSelectionPool {
  totalCards: number;
  newTotal: number;
  newUsedToday: number;
  maxNewPerDay: number;
  newAvailableToday: number;
  newCappedToday: number;
  /** Cards with R <= 0.85 (urgency 1.5x) */
  urgentCount: number;
  /** Cards with 0.85 < R <= 0.90 (urgency 1.0x) */
  moderateCount: number;
  /** Cards with R > 0.90 (urgency 0x) */
  freshCount: number;
  dueCount: number;
  avgRetrievability: number | null;
  /** Weighted urgency time score in ms */
  urgencyScoreMs: number;
  /** Required urgency threshold in ms (0.5 * sessionTime) */
  eligibilityThresholdMs: number;
  /** Per-card state snapshot captured immediately before selection */
  cards: PreSelectionCardSnapshot[];
}

export interface DeckDebtSnapshot {
  deckId: string;
  eligible: boolean;
  actualSessionProp: number;
  actualTimeProp: number;
  sessionDeficit: number;
  timeDeficit: number;
  debt: number;
  poolSnapshot?: DeckPreSelectionPool;
}

export interface SessionRecord {
  index: number;
  deckId: string;
  deckName: string;
  deckType: DeckType;
  deckColor: string;
  /** Configured sessionTime in ms */
  scheduledTimeMs: number;
  /** Actual simulated time spent in ms (for drills equals scheduledTimeMs; for cards sum of reviewed cards) */
  actualTimeMs: number;
  /** Simulation timestamp at session start (ms since day 0) */
  startTimeMs: number;
  dayNumber: number;
  debts: DeckDebtSnapshot[];
  selectedDebt: number;
  /** True if FSRS-7 eligibility gate filtered out all decks and fell back to all decks */
  fallbackUsed: boolean;
  reviews: Array<CardReviewEntry & { cardId: string; cardLabel: string }>;
  /** Snapshot of empirical proportions immediately after this session */
  postSessionProportions: Record<string, { sessionProp: number; timeProp: number }>;
}

export interface SimulationConfig {
  /** Number of sessions for batch run */
  batchCount: number;
  /** Simulated daily study cap in minutes before jumping to next day */
  dailyBudgetMin: number;
  /** Desired FSRS-7 retention target (0.70 .. 0.97) */
  desiredRetention: number;
  /** Optional FSRS-7 eligibility gate for getEligibleDecks() */
  enableFsrsEligibility: boolean;
  /** Retrievability threshold (retained for config compatibility) */
  eligibilityRetrievabilityThreshold: number;
  /** RNG seed for reproducible pool & review simulation */
  seed: number;
}

export interface DeckSummaryStats {
  deckId: string;
  sessionCount: number;
  totalTimeMs: number;
  actualSessionProp: number;
  actualTimeProp: number;
  sessionError: number;
  timeError: number;
  currentDebt: number;
  cardsTotal: number;
  cardsNew: number;
  cardsDue: number;
  newUsedToday: number;
  maxNewPerDay: number;
  urgencyScoreMs: number;
  eligibilityThresholdMs: number;
  totalReviews: number;
  passRate: number | null;
  avgStability: number | null;
  avgStabilityFast: number | null;
  avgDifficulty: number | null;
  avgRetrievability: number | null;
}
