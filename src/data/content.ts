export const FAQS = [
  {
    q: 'Is Talkiee free?',
    a: 'Yes. Text, voice and video chat are 100% free with no sign-up. Talkiee Premium is optional and unlocks filters like gender, state/nearby, language and interests.',
  },
  {
    q: 'Do I need to sign up?',
    a: 'No. Just tap Start and you get an anonymous guest name automatically. You only sign in with your mobile number (OTP) if you want to buy Premium, so your subscription stays linked to you.',
  },
  {
    q: 'Why do I need a mobile number for Premium?',
    a: 'Your Indian mobile number (+91) is used only to secure your account and restore your subscription on any device. It is never shown to the people you chat with.',
  },
  {
    q: 'Is it only for India?',
    a: 'Yes. Talkiee is built for India: match across India by default, or go Premium to meet people from your own state, city or language.',
  },
  {
    q: 'Is Talkiee safe?',
    a: 'Every chat is moderated with real-time AI checks and one-tap reporting. You stay anonymous throughout; we never reveal your number, name or exact location. Talkiee is strictly for adults aged 18 and above.',
  },
  {
    q: 'Can I use Talkiee on mobile?',
    a: 'Yes. Talkiee works in Chrome, Safari and any modern mobile browser, including full video chat. No app download needed.',
  },
  {
    q: 'Can I use it without a camera?',
    a: 'Absolutely. Pick Text chat to just type, or Voice chat to talk without video. Switch modes any time.',
  },
  {
    q: 'How do I pay for Premium?',
    a: 'You can pay with UPI (GPay, PhonePe, Paytm, BHIM), cards, net banking or wallets. Payments are processed securely by Cashfree. Each payment is one-time: Premium lasts for your plan period and never renews automatically.',
  },
  {
    q: 'Will I be charged again automatically?',
    a: 'No. Premium is a one-time payment, so there is nothing to cancel. It simply ends after your plan period. To keep it, tap Account → Extend Premium.',
  },
];

export const HOW_IT_WORKS = [
  { title: 'Pick text, voice or video', text: 'Type, talk or go face-to-face. Switch whenever you like.' },
  { title: 'Get matched instantly', text: 'We connect you with a random person from across India in seconds.' },
  { title: 'Talk, skip, repeat', text: 'No profiles, no pressure. Tap Next to meet someone new.' },
];

export const WHY = [
  { icon: 'eye-off', title: 'Anonymous by default', text: 'No name, no email. Just a fun guest name that disappears when you leave.' },
  { icon: 'shield', title: 'Moderated 24/7', text: 'AI moderation and one-tap reporting keep chats respectful.' },
  { icon: 'layers', title: 'Text, voice or video', text: 'Three ways to connect: low-key text, voice, or face-to-face.' },
  { icon: 'map', title: 'Made for India', text: 'Meet people from your state, in your language. Premium unlocks Nearby.' },
];

export const USE_CASES = [
  { icon: 'users', title: 'Make new friends', text: 'Meet people from Delhi to Chennai without leaving your room.' },
  { icon: 'message-circle', title: 'Practise English or a new language', text: 'Speak Hindi, Tamil, Bengali or English with native speakers.' },
  { icon: 'heart', title: 'Vent anonymously', text: 'Sometimes the easiest person to open up to is a stranger.' },
  { icon: 'coffee', title: 'Kill time on a break', text: 'Pop in between classes or after work. Skip when you’re done.' },
];

export interface BlogPost {
  slug: string;
  title: string;
  excerpt: string;
  tag: string;
  date: string;
  readMins: number;
  cover: [string, string];
  emoji: string;
  body: { h?: string; p: string }[];
}

export const BLOG_POSTS: BlogPost[] = [
  {
    slug: 'safe-random-chat-india',
    title: '10 tips to stay safe while chatting with strangers in India',
    excerpt: 'From protecting your number to spotting scams, here is how to enjoy random chat without the risk.',
    tag: 'Safety',
    date: '2 Dec 2026',
    readMins: 5,
    cover: ['#065F46', '#10B981'],
    emoji: '🛡️',
    body: [
      { p: 'Random chat is a fun way to meet new people, but a little caution goes a long way. These are the habits we recommend to every Talkiee user.' },
      { h: 'Never share your number or UPI ID', p: 'Scammers often ask to “continue on WhatsApp”. Stay inside Talkiee until you truly trust someone, and never share OTPs, UPI PINs or bank details.' },
      { h: 'Keep your face and background neutral', p: 'On video, avoid showing your house number, college ID or anything that reveals where you live.' },
      { h: 'Use Report freely', p: 'If something feels off, tap Report. Our moderators review every report and repeat offenders are banned.' },
      { h: 'Skip without guilt', p: 'You never owe a stranger a conversation. Tap Next any time.' },
    ],
  },
  {
    slug: 'practice-english-speaking',
    title: 'How to practise spoken English with strangers (without feeling awkward)',
    excerpt: 'Voice chat is the fastest way to build fluency. Here is a simple 15-minute routine.',
    tag: 'Learning',
    date: '24 Nov 2026',
    readMins: 4,
    cover: ['#0F766E', '#2DD4BF'],
    emoji: '🗣️',
    body: [
      { p: 'Talking to real people is the quickest way to get comfortable with spoken English. Voice chat removes the pressure of being on camera.' },
      { h: 'Start with icebreakers', p: 'Use the icebreaker chips in Talkiee to open the conversation. Simple questions keep the conversation flowing.' },
      { h: 'Match by language (Premium)', p: 'Premium lets you match with people who list English as a language, so both of you are there to practise.' },
      { h: 'Make it a habit', p: 'Three short chats a day beats one long session a week.' },
    ],
  },
  {
    slug: 'meet-people-from-your-state',
    title: 'Meet people from your own state with Nearby matching',
    excerpt: 'Want to chat in Tamil, Marathi or Bengali with someone from your own region? Here is how Nearby works.',
    tag: 'Features',
    date: '15 Nov 2026',
    readMins: 3,
    cover: ['#B45309', '#F59E0B'],
    emoji: '📍',
    body: [
      { p: 'By default Talkiee matches you with anyone across India. With Premium, you can narrow that down to your own state.' },
      { h: 'How we pick “nearby”', p: 'We use the state you choose in your account (never your GPS) and match you with people in the same state first.' },
      { h: 'Combine with language', p: 'Pair Nearby with Language matching to find people who speak your mother tongue.' },
    ],
  },
  {
    slug: 'text-vs-voice-vs-video',
    title: 'Text, voice or video: which chat mode is right for you?',
    excerpt: 'Each mode has its vibe. A quick guide to picking the right one for your mood.',
    tag: 'Guides',
    date: '5 Nov 2026',
    readMins: 3,
    cover: ['#047857', '#0E7490'],
    emoji: '🎛️',
    body: [
      { p: 'Not every day is a video-chat day. Here is how to pick.' },
      { h: 'Text: low-key and quick', p: 'Great on slow data, in a hostel room or late at night. No camera or mic needed.' },
      { h: 'Voice: real conversation, no camera', p: 'Perfect for language practice or when you just want to talk.' },
      { h: 'Video: face-to-face', p: 'The most personal option. Remember our community guidelines and keep it respectful.' },
    ],
  },
];

export type LegalKey = 'privacy' | 'terms' | 'refund' | 'child-safety' | 'guidelines';

export interface LegalSection {
  h: string;
  p: string;
  /** Optional button under the paragraph, e.g. to open a support request. */
  link?: { label: string; href: string };
}

export const LEGAL: Record<LegalKey, { title: string; updated: string; sections: LegalSection[] }> = {
  privacy: {
    title: 'Privacy Policy',
    updated: '1 Dec 2026',
    sections: [
      { h: 'What we collect', p: 'Guests: a random guest ID stored on your device. Premium users: your mobile number, your plan, and the optional profile details you add (gender, state, languages).' },
      { h: 'What we don’t collect', p: 'We do not record or store your video or voice calls. Text messages are kept only briefly for moderation and abuse reports.' },
      { h: 'How we use data', p: 'To match you with others, keep the platform safe, process payments via our payment partner, and comply with Indian law including the DPDP Act, 2023.' },
      { h: 'Your rights', p: 'You can delete your account and data at any time from Account → Delete account. To request a copy of your data or ask a privacy question, send a privacy request to our team.', link: { label: 'Send a privacy request', href: '/support?category=privacy' } },
    ],
  },
  terms: {
    title: 'Terms & Conditions',
    updated: '1 Dec 2026',
    sections: [
      { h: 'Eligibility', p: 'You must be at least 18 years old and located in India to use Talkiee.' },
      { h: 'Acceptable use', p: 'No nudity, sexual content, harassment, hate speech, spam, scams, or sharing of others’ personal information. Violations lead to a ban.' },
      { h: 'Premium', p: 'Premium is a one-time payment for a fixed period and does not renew automatically. Prices are in INR and include GST.' },
      { h: 'Liability', p: 'Talkiee connects you with strangers. We moderate actively but cannot guarantee the behaviour of other users.' },
    ],
  },
  refund: {
    title: 'Refund Policy',
    updated: '10 Dec 2026',
    sections: [
      { h: 'Payments', p: 'Premium is a one-time payment processed by Cashfree Payments. It does not renew automatically, so there is nothing to cancel: Premium stays active until the end of the period you paid for.' },
      { h: 'Refunds', p: 'If you were charged by mistake or a payment failed but money was debited, contact support within 7 days and we will refund to the original method within 5–7 working days.', link: { label: 'Contact support about a payment', href: '/support?category=billing' } },
    ],
  },
  'child-safety': {
    title: 'Child Safety Policy',
    updated: '1 Dec 2026',
    sections: [
      { h: 'Zero tolerance', p: 'Talkiee is strictly 18+. Any account suspected to belong to a minor is blocked immediately.' },
      { h: 'Reporting', p: 'Use the “Appears underage” report reason in a chat. These reports are prioritised and handled within minutes. You can also send a safety request to our team.', link: { label: 'Report a safety issue', href: '/support?category=safety' } },
      { h: 'Cooperation with authorities', p: 'We cooperate fully with Indian law enforcement and report child sexual abuse material to the relevant authorities.' },
    ],
  },
  guidelines: {
    title: 'Community Guidelines',
    updated: '1 Dec 2026',
    sections: [
      { h: 'Be kind', p: 'Treat every stranger the way you would like to be treated.' },
      { h: 'Keep it clean', p: 'No nudity or sexual behaviour on camera. AI moderation will end the chat and may ban you.' },
      { h: 'No scams or selling', p: 'Do not ask for money, UPI transfers, or promote products.' },
      { h: 'Protect privacy', p: 'Do not share anyone’s personal information, including your own.' },
    ],
  },
};
