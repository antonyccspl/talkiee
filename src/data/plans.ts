import { Plan, PlanId } from '@/services/types';

export const PLANS: Plan[] = [
  { id: 'weekly', name: 'Weekly', price: 149, period: 'week', days: 7, perDay: '₹21/day', highlight: true },
  { id: 'monthly', name: 'Monthly', price: 399, period: 'month', days: 30, perDay: '₹13/day', save: 'Save 38%' },
  { id: 'yearly', name: 'Yearly', price: 1499, period: 'year', days: 365, perDay: '₹4/day', save: 'Save 80%' },
];

export const planById = (id: PlanId) => PLANS.find((p) => p.id === id)!;

export const PREMIUM_FEATURES = [
  { icon: 'users', title: 'Gender filter', text: 'Choose to meet women, men or everyone.' },
  { icon: 'map-pin', title: 'Nearby & state matching', text: 'Talk to people from your own state or city.' },
  { icon: 'globe', title: 'Language matching', text: 'Match in Hindi, Tamil, Telugu, Bengali and more.' },
  { icon: 'hash', title: 'Interest matching', text: 'Find people who love cricket, anime, coding…' },
  { icon: 'zap', title: 'Priority matching', text: 'Jump the queue and connect faster.' },
  { icon: 'image', title: 'Photos & voice notes', text: 'Send images and voice messages in text chat.' },
  { icon: 'eye', title: 'See stranger details', text: 'View gender, state and languages before you talk.' },
  { icon: 'slash', title: 'Ad-free', text: 'No ads, ever.' },
] as const;

export const formatINR = (n: number) => '₹' + n.toLocaleString('en-IN');
