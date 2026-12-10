// Shared domain types. These mirror the tables we will later create in Supabase,
// so swapping the mock services for real ones should not change any screen code.

export type ChatMode = 'video' | 'text' | 'voice';

export type Gender = 'male' | 'female' | 'other';
export type GenderPreference = 'everyone' | 'female' | 'male';
export type LocationPreference = 'india' | 'nearby';

export interface GuestIdentity {
  id: string;
  handle: string; // e.g. masala_chai_panda
  createdAt: number;
}

export interface UserProfile {
  id: string;
  phone: string; // E.164, +91XXXXXXXXXX
  displayName: string;
  gender?: Gender;
  state?: string;
  city?: string;
  languages: string[];
  createdAt: number;
}

export type PlanId = 'weekly' | 'monthly' | 'yearly';

export interface Plan {
  id: PlanId;
  name: string;
  price: number; // INR
  period: string; // "week"
  days: number;
  perDay: string;
  save?: string;
  highlight?: boolean;
}

export interface Subscription {
  id: string;
  planId: PlanId;
  status: 'active' | 'cancelled' | 'expired';
  startedAt: number;
  renewsAt: number;
  autoRenew: boolean;
  method: string;
}

export interface Payment {
  id: string;
  planId: PlanId;
  amount: number;
  method: string;
  status: 'success' | 'failed' | 'refunded';
  createdAt: number;
}

export interface MatchPreferences {
  gender: GenderPreference;
  location: LocationPreference;
  languages: string[];
  interests: string[];
}

export interface Stranger {
  /** Real matches: the room id (also used for reports). Mock: a random id. */
  id: string;
  handle: string;
  // Gender/state/city/languages come from the server only for Premium viewers, and only if the
  // stranger shared them, so they can be missing.
  gender?: Gender;
  state?: string;
  city?: string;
  languages: string[];
  interests: string[];
  avatarColor: string;
  // Mock-only personality used by the fake chat engine.
  vibe: 'chatty' | 'shy' | 'funny' | 'curious';
  /** Set for real (Supabase) matches: the Realtime room both people join. */
  roomId?: string;
  /** Real matches: this side starts the WebRTC call (sends the offer). */
  initiator?: boolean;
}

export type MessageKind = 'text' | 'image' | 'voice' | 'sticker' | 'system';

export interface ChatMessage {
  id: string;
  from: 'me' | 'stranger' | 'system';
  kind: MessageKind;
  text?: string;
  sticker?: string;
  durationSec?: number;
  /** Real chats: Storage path of a photo/voice note (bucket chat-media, `<roomId>/<file>`). */
  mediaPath?: string;
  /** Sender only, never sent: a local object URL so you see your own photo/voice note instantly. */
  localUrl?: string;
  createdAt: number;
}

export type ReportReason =
  | 'nudity'
  | 'underage'
  | 'harassment'
  | 'hate'
  | 'spam'
  | 'scam'
  | 'other';

export interface ReportPayload {
  strangerId: string;
  strangerHandle: string;
  mode: ChatMode;
  reason: ReportReason;
  details?: string;
  /** Guest id of the reporter, so reports from guests can be grouped. */
  reporterGuestId?: string;
}
