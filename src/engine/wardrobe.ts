import type { OutfitId, ResolvedOutfitId } from './types';

export interface OutfitOption {
  id: OutfitId;
  label: string;
  accent: string;
}

export const OUTFIT_OPTIONS: OutfitOption[] = [
  { id: 'auto', label: 'Auto (seasons)', accent: '#60A5FA' },
  { id: 'none', label: 'None', accent: '#94A3B8' },
  { id: 'beanie', label: 'Beanie', accent: '#3B82F6' },
  { id: 'crown', label: 'Crown', accent: '#FBBF24' },
  { id: 'partyHat', label: 'Party hat', accent: '#F15BAE' },
  { id: 'santaHat', label: 'Santa hat', accent: '#EF4444' },
  { id: 'witchHat', label: 'Witch hat', accent: '#7C3AED' },
  { id: 'sunglasses', label: 'Sunglasses', accent: '#334155' },
  { id: 'roundGlasses', label: 'Round glasses', accent: '#B45309' },
  { id: 'scarf', label: 'Scarf', accent: '#DC2626' },
  { id: 'pumpkin', label: 'Pumpkin', accent: '#F97316' },
  { id: 'bow', label: 'Bow', accent: '#EC4899' },
  { id: 'bunnyEars', label: 'Bunny ears', accent: '#F9A8D4' },
];

/**
 * Meeus/Jones/Butcher algorithm — returns { month (1-12), day (1-31) } of Easter Sunday.
 * Ported directly from NotchBuddy/Sources/CoucouKit/MochiWardrobe.swift.
 */
export function easterDate(year: number): { month: number; day: number } {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { month, day };
}

/**
 * Seasonal outfit priority: partyHat > santaHat > witchHat > bunnyEars > sunglasses > none.
 */
export function seasonalOutfit(date: Date): ResolvedOutfitId {
  const year = date.getFullYear();
  const month = date.getMonth() + 1; // 1-based
  const day = date.getDate();

  // Dec 31 – Jan 2 → party hat
  if ((month === 12 && day === 31) || (month === 1 && day <= 2)) {
    return 'partyHat';
  }

  // Dec 1–26 → santa hat
  if (month === 12 && day <= 26) {
    return 'santaHat';
  }

  // Oct 1 – Nov 1 → witch hat
  if (month === 10 || (month === 11 && day === 1)) {
    return 'witchHat';
  }

  // Easter -2 / +1 → bunny ears
  const easter = easterDate(year);
  const easterMidnight = Date.UTC(year, easter.month - 1, easter.day);
  const dateMidnight = Date.UTC(year, month - 1, day);
  const deltaDays = Math.round((dateMidnight - easterMidnight) / 86_400_000);
  if (deltaDays >= -2 && deltaDays <= 1) {
    return 'bunnyEars';
  }

  // Jun 21 – Aug 31 → sunglasses
  if ((month === 6 && day >= 21) || month === 7 || month === 8) {
    return 'sunglasses';
  }

  return 'none';
}

export function resolveOutfit(selection: OutfitId, date: Date = new Date()): ResolvedOutfitId {
  return selection === 'auto' ? seasonalOutfit(date) : selection;
}
