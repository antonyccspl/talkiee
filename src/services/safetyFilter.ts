// Chat safety filter, run on every text message both when sending and when receiving (so a modified
// app on the other side can't get around it).
//  * Links, emails and phone numbers are hidden: they're how scams, spam and "add me on WhatsApp"
//    pressure start, and sharing them breaks the anonymity Talkiee promises.
//  * Common abusive words (English + Hinglish) are masked.

export interface FilterResult {
  text: string;
  /** Contact details (link / email / phone) were hidden. */
  hidContact: boolean;
  /** Abusive words were masked. */
  masked: boolean;
}

const URL_RE = /\b(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|in|net|org|io|me|co|app|xyz|link|ly|gg|info|biz|site|online|shop|live|tk|ru)(?:\/\S*)?\b/gi;
const EMAIL_RE = /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g;
// 10+ digits, allowing spaces, dots, dashes and a +country code between them.
const PHONE_RE = /(?:\+?\d[\s.-]?){9,}\d/g;
// "insta: abc", "snap - abc", "telegram @abc", "wa 98…" style handles.
const HANDLE_RE = /\b(?:insta(?:gram)?|ig|snap(?:chat)?|telegram|tg|whats\s?app|wa|discord|fb|facebook)\s*(?:id)?\s*[:\-@=]\s*@?[\w.]{3,}/gi;

const ABUSE = [
  'fuck', 'fucking', 'fucker', 'motherfucker', 'bitch', 'bastard', 'asshole', 'cunt', 'dick', 'pussy', 'slut', 'whore', 'nigga', 'nigger', 'retard',
  'madarchod', 'mc', 'bc', 'behenchod', 'bhenchod', 'benchod', 'chutiya', 'chutiye', 'chut', 'lund', 'lauda', 'loda', 'lavda',
  'gandu', 'gaand', 'gand', 'randi', 'harami', 'haramkhor', 'bhosdike', 'bhosdi', 'bhosda', 'kamina', 'kutta', 'kutti', 'saala', 'chod', 'chodu',
  'tatti', 'jhatu', 'jhaatu', 'muth', 'mutthal', 'suar',
];
const ABUSE_RE = new RegExp(`\\b(?:${[...new Set(ABUSE)].join('|')})\\b`, 'gi');

const mask = (w: string) => w[0] + '*'.repeat(Math.max(1, w.length - 1));

export function filterMessage(input: string): FilterResult {
  let hidContact = false;
  const hide = (label: string) => () => {
    hidContact = true;
    return `[${label} hidden]`;
  };
  let text = input
    .replace(EMAIL_RE, hide('email'))
    .replace(HANDLE_RE, hide('contact'))
    .replace(URL_RE, hide('link'))
    .replace(PHONE_RE, (m) => (m.replace(/\D/g, '').length >= 10 ? hide('number')() : m));
  let masked = false;
  text = text.replace(ABUSE_RE, (w) => {
    masked = true;
    return mask(w);
  });
  return { text, hidContact, masked };
}
