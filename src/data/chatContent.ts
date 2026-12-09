export const ICEBREAKERS = [
  { emoji: '📍', text: 'Which city are you from?' },
  { emoji: '🎯', text: 'What brings you here today?' },
  { emoji: '🏏', text: 'Cricket or football?' },
  { emoji: '🎬', text: 'Last movie you watched?' },
  { emoji: '☕', text: 'Chai or coffee?' },
  { emoji: '🎧', text: 'What are you listening to these days?' },
  { emoji: '🍛', text: 'Best street food in your city?' },
  { emoji: '✈️', text: 'Dream place to travel?' },
];

export const STICKERS = ['😂', '🔥', '🥲', '😎', '🙏', '❤️', '👋', '🤯', '😴', '🎉', '🤝', '💯', '😅', '🫡', '🤌', '👀'];

/** Lines a mock stranger might send. Grouped by personality. */
export const OPENERS: Record<string, string[]> = {
  chatty: ['hiii 👋', 'heyy! finally someone 😄', 'hello hello! how’s your day going?'],
  shy: ['hi', 'hello :)', 'hey'],
  funny: ['namaste 🙏 aap kaise ho?', 'hey! do you also come here to avoid studying? 😂', 'yo! rate my wifi 1-10 😅'],
  curious: ['hey! where are you from?', 'hi 👋 what made you open Talkiee today?', 'hello! M or F? jk you don’t have to say 😄'],
};

export const GENERIC_REPLIES = [
  'haha nice 😄',
  'oh really? tell me more',
  'same here tbh',
  'that’s interesting!',
  'lol 😂',
  'hmm I get you',
  'what do you do btw? study or work?',
  'I’m just chilling at home, bored af',
  'nice! I love that too',
  'wait seriously? 😮',
  'ok that’s cool 😎',
  'monsoon here is crazy rn 🌧️',
];

export const KEYWORD_REPLIES: { match: RegExp; replies: string[] }[] = [
  { match: /\b(hi|hey|hello|hii+|namaste)\b/i, replies: ['hey! 😊', 'hello! how are you?', 'hii what’s up'] },
  { match: /\b(where|city|from)\b/i, replies: ['I’m from {city} 🙂 you?', '{city}, {state}! wbu?', 'near {city}. you?'] },
  { match: /\b(how are you|how r u|wassup|what'?s up|sup)\b/i, replies: ['all good! you?', 'bas chill 😌 you?', 'tired but ok haha'] },
  { match: /\b(cricket|ipl|kohli|dhoni|rohit)\b/i, replies: ['CSK forever 💛', 'RCB fan here, don’t judge 😭', 'cricket is life yaar 🏏'] },
  { match: /\b(movie|film|netflix|series)\b/i, replies: ['just watched a Malayalam thriller, so good', 'I binge too much 😅 any recs?', 'Bollywood or South?'] },
  { match: /\b(chai|coffee|tea)\b/i, replies: ['chai obviously ☕', 'filter coffee >>> everything', 'both depending on mood lol'] },
  { match: /\b(age|old)\b/i, replies: ['early 20s 🙂', 'let’s keep it a mystery 😄', 'old enough to be on here haha'] },
  { match: /\b(insta|instagram|snap|whatsapp|number)\b/i, replies: ['let’s just chat here for now 🙂', 'I prefer staying anonymous haha'] },
  { match: /\b(bye|gtg|go now)\b/i, replies: ['bye! nice talking 👋', 'take care!'] },
  { match: /\?$/, replies: ['hmm good question 🤔', 'honestly not sure haha', 'yes! why?'] },
];

export const SEARCH_TAGLINES = [
  'Finding someone fun for you…',
  'Brewing a fresh chai while we search ☕',
  'Scanning from Kashmir to Kanyakumari…',
  'Almost there, hang tight…',
];
