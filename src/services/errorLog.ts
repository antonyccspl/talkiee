// Sends crashes and failed calls to the database (client_errors), where the admin portal shows
// them. Deliberately small: no third-party SDK, no personal data, a few reports per page load.
import { Platform } from 'react-native';
import { supabase } from '@/lib/supabase';

const MAX_PER_PAGE = 15;
let sent = 0;
const seen = new Set<string>();

export function logError(kind: string, message: string, detail: Record<string, unknown> = {}) {
  if (!supabase || __DEV__) {
    if (__DEV__) console.warn(`[talkiee:${kind}]`, message, detail);
    return;
  }
  const key = `${kind}:${message}`;
  if (seen.has(key) || sent >= MAX_PER_PAGE) return;
  seen.add(key);
  sent += 1;
  const g = globalThis as any;
  supabase
    .rpc('log_client_error', {
      p_kind: kind,
      p_message: String(message).slice(0, 500),
      p_detail: detail,
      p_url: Platform.OS === 'web' ? String(g.location?.pathname ?? '').slice(0, 300) : Platform.OS,
      p_user_agent: Platform.OS === 'web' ? String(g.navigator?.userAgent ?? '').slice(0, 300) : `${Platform.OS} ${Platform.Version}`,
    })
    .then(undefined, () => {});
}

let installed = false;

/** Catches uncaught errors and promise rejections on the website. Call once at startup. */
export function installErrorLogging() {
  if (installed || Platform.OS !== 'web') return;
  installed = true;
  const g = globalThis as any;
  g.addEventListener?.('error', (e: any) => {
    const err = e?.error;
    // Browser extensions and cross-origin scripts produce "Script error." with nothing useful.
    if (!e?.message || e.message === 'Script error.') return;
    logError('crash', e.message, { stack: String(err?.stack ?? '').slice(0, 1500), source: e.filename, line: e.lineno });
  });
  g.addEventListener?.('unhandledrejection', (e: any) => {
    const r = e?.reason;
    const message = r instanceof Error ? r.message : typeof r === 'string' ? r : '';
    if (!message) return;
    logError('promise', message, { stack: String(r?.stack ?? '').slice(0, 1500) });
  });
}
