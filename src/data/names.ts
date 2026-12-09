const ADJECTIVES = [
  'masala', 'filmy', 'chill', 'desi', 'sleepy', 'spicy', 'jolly', 'sunny', 'monsoon', 'curious',
  'quiet', 'witty', 'cosmic', 'lazy', 'zesty', 'midnight', 'golden', 'breezy', 'peppy', 'mellow',
  'tangy', 'chatty', 'dreamy', 'shy', 'bold',
];

const NOUNS = [
  'chai', 'samosa', 'mango', 'jalebi', 'lassi', 'dosa', 'biryani', 'pakora', 'rasgulla', 'vada',
  'kulfi', 'paneer', 'ladoo', 'idli', 'chutney', 'pani_puri', 'filter_coffee', 'kachori', 'momo', 'halwa',
];

const ANIMALS = [
  'panda', 'tiger', 'peacock', 'elephant', 'koel', 'mongoose', 'langur', 'otter', 'parrot', 'cheetah',
  'gecko', 'owl', 'dolphin', 'myna', 'rhino', 'squirrel', 'falcon', 'turtle', 'firefly', 'lion',
];

const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

export function randomHandle() {
  return `${pick(ADJECTIVES)}_${pick(NOUNS)}_${pick(ANIMALS)}`;
}

export function uid(prefix = '') {
  return prefix + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export const AVATAR_COLORS = ['#047857', '#0D9488', '#0E7490', '#15803D', '#B45309', '#4D7C0F', '#0369A1', '#065F46', '#A16207'];

export function colorFor(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}
