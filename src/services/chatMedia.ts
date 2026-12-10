// Premium photos & voice notes in real chats: files go to the private Storage bucket `chat-media`
// under `<roomId>/`. Storage policies allow uploads only from Premium room members while the room
// is active, and downloads only by the room's two members.
import { supabase } from '@/lib/supabase';
import { uid } from '@/data/names';

export const MAX_MEDIA_BYTES = 5 * 1024 * 1024;

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/mpeg': 'mp3',
};

export class MediaError extends Error {}

/** Uploads a photo/voice note for this room and returns its Storage path. */
export async function uploadChatMedia(roomId: string, blob: Blob): Promise<string> {
  if (!supabase) throw new MediaError('Media sharing needs the server connection.');
  const type = blob.type.split(';')[0];
  const ext = EXT[type];
  if (!ext) throw new MediaError('That file type is not supported. Use JPG, PNG, WebP or GIF.');
  if (blob.size > MAX_MEDIA_BYTES) throw new MediaError('That file is too big. The limit is 5 MB.');
  const path = `${roomId}/${uid('f_')}.${ext}`;
  const { error } = await supabase.storage.from('chat-media').upload(path, blob, { contentType: type, upsert: false });
  if (error) {
    if (__DEV__) console.warn('[media] upload failed', error);
    throw new MediaError(
      /row-level security|unauthorized|403/i.test(error.message)
        ? 'Photos and voice notes are a Premium feature.'
        : 'Could not send that file. Please try again.',
    );
  }
  return path;
}

const urlCache = new Map<string, { url: string; expires: number }>();

/** Short-lived download URL for a chat file (only works for the room's members). */
export async function chatMediaUrl(path: string): Promise<string> {
  const hit = urlCache.get(path);
  if (hit && hit.expires > Date.now()) return hit.url;
  if (!supabase) throw new MediaError('Media sharing needs the server connection.');
  const { data, error } = await supabase.storage.from('chat-media').createSignedUrl(path, 3600);
  if (error || !data) throw new MediaError('This file is no longer available.');
  urlCache.set(path, { url: data.signedUrl, expires: Date.now() + 55 * 60 * 1000 });
  return data.signedUrl;
}
