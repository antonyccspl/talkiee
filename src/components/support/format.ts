import type { TicketStatus } from '@/services/support';

export const STATUS_TONE: Record<TicketStatus, 'accent' | 'primary' | 'success' | 'neutral'> = {
  open: 'accent',
  answered: 'primary',
  resolved: 'success',
  closed: 'neutral',
};

export function fmtWhen(iso: string) {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)} h ago`;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
