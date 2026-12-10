// Browser-only capture helpers for chat media (native will use expo-image-picker / expo-audio later).
import { Platform } from 'react-native';

export const canCaptureMedia = () => Platform.OS === 'web' && typeof (globalThis as any).document !== 'undefined';

/** Opens the file picker for one image. Resolves null if the user cancels. */
export function pickImage(): Promise<Blob | null> {
  return new Promise((resolve) => {
    const doc = (globalThis as any).document;
    const input = doc.createElement('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png,image/webp,image/gif';
    input.onchange = () => resolve(input.files?.[0] ?? null);
    // Browsers that support it tell us when the picker closes without a file.
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}

export interface VoiceRecorder {
  /** Stops and returns the recording (null if nothing was captured). */
  stop: () => Promise<Blob | null>;
  /** Stops and throws the recording away. */
  cancel: () => void;
}

const VOICE_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];

/** Starts recording from the microphone. Throws if the mic is blocked or unsupported. */
export async function startVoiceRecording(): Promise<VoiceRecorder> {
  const g = globalThis as any;
  if (!g.navigator?.mediaDevices?.getUserMedia || typeof g.MediaRecorder !== 'function') {
    throw new Error('Voice notes are not supported in this browser.');
  }
  const stream: MediaStream = await g.navigator.mediaDevices.getUserMedia({ audio: true });
  const mimeType = VOICE_TYPES.find((t) => g.MediaRecorder.isTypeSupported?.(t));
  const rec = new g.MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e: any) => e.data?.size && chunks.push(e.data);
  rec.start();
  const release = () => stream.getTracks().forEach((t) => t.stop());

  return {
    stop: () =>
      new Promise((resolve) => {
        rec.onstop = () => {
          release();
          const type = (rec.mimeType || mimeType || 'audio/webm').split(';')[0];
          resolve(chunks.length ? new Blob(chunks, { type }) : null);
        };
        rec.stop();
      }),
    cancel: () => {
      rec.onstop = release;
      if (rec.state !== 'inactive') rec.stop();
      else release();
    },
  };
}
