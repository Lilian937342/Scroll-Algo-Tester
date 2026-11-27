import { DeckConfig } from './types';

export const DECK_PALETTE = [
  '#2563EB', // Cobalt
  '#0D9488', // Teal
  '#D97706', // Amber
  '#7C3AED', // Violet
  '#E11D48', // Rose
  '#0284C7', // Cerulean
  '#059669', // Emerald
  '#EA580C', // Orange
];

export interface DeckPreset {
  id: string;
  name: string;
  description: string;
  decks: DeckConfig[];
}

export const DECK_PRESETS: DeckPreset[] = [
  {
    id: 'user-default',
    name: 'Reference 3-Deck + Drill',
    description: 'Your 3 reference card decks (5m / 3m / 10m) plus a 2m quick drill to observe cards vs drills.',
    decks: [
      {
        id: '1',
        name: 'Deck 1 · Core Vocab',
        color: '#2563EB',
        type: 'cards',
        sessionTime: 5 * 60_000,
        timeProportion: 0.2,
        sessionProportion: 0.45,
        lambda: 0,
        poolSize: 120,
        avgCardTimeSec: 12,
        maturityProfile: 'mixed',
        maxNewPerDay: 15,
      },
      {
        id: '2',
        name: 'Deck 2 · Sentence Mining',
        color: '#0D9488',
        type: 'cards',
        sessionTime: 3 * 60_000,
        timeProportion: 0.45,
        sessionProportion: 0.35,
        lambda: 0,
        poolSize: 90,
        avgCardTimeSec: 15,
        maturityProfile: 'mixed',
        maxNewPerDay: 12,
      },
      {
        id: '3',
        name: 'Deck 3 · Deep Grammar',
        color: '#D97706',
        type: 'cards',
        sessionTime: 10 * 60_000,
        timeProportion: 0.25,
        sessionProportion: 0.1,
        lambda: 0.5,
        poolSize: 80,
        avgCardTimeSec: 22,
        maturityProfile: 'mature_heavy',
        maxNewPerDay: 8,
      },
      {
        id: '4',
        name: 'Drill 4 · Pitch Shadowing',
        color: '#7C3AED',
        type: 'drill',
        sessionTime: 2 * 60_000,
        timeProportion: 0.1,
        sessionProportion: 0.1,
        lambda: 0.5,
        poolSize: 0,
        avgCardTimeSec: 0,
        maturityProfile: 'all_new',
        maxNewPerDay: 0,
      },
    ],
  },
  {
    id: 'exact-snippet',
    name: 'Exact Algorithm Snippet (3 Card Decks)',
    description: 'Matches the exact 3 decks in your attached ScrollScheduler code without drills.',
    decks: [
      {
        id: '1',
        name: 'Deck 1',
        color: '#2563EB',
        type: 'cards',
        sessionTime: 5 * 60_000,
        timeProportion: 0.2,
        sessionProportion: 0.5,
        lambda: 0,
        poolSize: 100,
        avgCardTimeSec: 12,
        maturityProfile: 'mixed',
        maxNewPerDay: 20,
      },
      {
        id: '2',
        name: 'Deck 2',
        color: '#0D9488',
        type: 'cards',
        sessionTime: 3 * 60_000,
        timeProportion: 0.5,
        sessionProportion: 0.4,
        lambda: 0,
        poolSize: 100,
        avgCardTimeSec: 10,
        maturityProfile: 'mixed',
        maxNewPerDay: 20,
      },
      {
        id: '3',
        name: 'Deck 3',
        color: '#D97706',
        type: 'cards',
        sessionTime: 10 * 60_000,
        timeProportion: 0.3,
        sessionProportion: 0.1,
        lambda: 0.5,
        poolSize: 100,
        avgCardTimeSec: 18,
        maturityProfile: 'mixed',
        maxNewPerDay: 15,
      },
    ],
  },
  {
    id: 'language-scroller',
    name: 'Language Scroller (Cards + 2 Drills)',
    description: 'Balanced feed alternating vocabulary flashcards, kanji recall, cloze drills, and listening sprints.',
    decks: [
      {
        id: 'vocab',
        name: 'Frequency Vocab',
        color: '#2563EB',
        type: 'cards',
        sessionTime: 4 * 60_000,
        timeProportion: 0.35,
        sessionProportion: 0.35,
        lambda: 0.3,
        poolSize: 160,
        avgCardTimeSec: 10,
        maturityProfile: 'mixed',
        maxNewPerDay: 20,
      },
      {
        id: 'kanji',
        name: 'Kanji Recognition',
        color: '#0D9488',
        type: 'cards',
        sessionTime: 3 * 60_000,
        timeProportion: 0.25,
        sessionProportion: 0.25,
        lambda: 0.5,
        poolSize: 120,
        avgCardTimeSec: 9,
        maturityProfile: 'all_new',
        maxNewPerDay: 15,
      },
      {
        id: 'cloze',
        name: 'Conjugation Drill',
        color: '#7C3AED',
        type: 'drill',
        sessionTime: 2 * 60_000,
        timeProportion: 0.15,
        sessionProportion: 0.25,
        lambda: 0.7,
        poolSize: 0,
        avgCardTimeSec: 0,
        maturityProfile: 'all_new',
        maxNewPerDay: 0,
      },
      {
        id: 'listening',
        name: 'Dictation Sprint',
        color: '#E11D48',
        type: 'drill',
        sessionTime: 6 * 60_000,
        timeProportion: 0.25,
        sessionProportion: 0.15,
        lambda: 0.2,
        poolSize: 0,
        avgCardTimeSec: 0,
        maturityProfile: 'all_new',
        maxNewPerDay: 0,
      },
    ],
  },
];
