import { getSettings, updateSettings } from "../db/bhaibolDb";

let cachedVoice: SpeechSynthesisVoice | null = null;
let cachedVoiceName = "";
let initialized = false;
let initPromise: Promise<string> | null = null;

function pickPreferredHindiVoice(
  voices: SpeechSynthesisVoice[],
  savedName: string
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;

  // 1. Check previously stored voice name in Dexie settings for session-to-session stability
  if (savedName) {
    const saved = voices.find((v) => v.name === savedName);
    if (saved) return saved;
  }

  // 2. Strict preference order: Google Hindi -> Microsoft Swara -> Microsoft Madhur -> any hi-IN -> any en-IN
  const matchers: Array<(v: SpeechSynthesisVoice) => boolean> = [
    (v) =>
      /google/i.test(v.name) &&
      (/hindi|हिन्दी|hi[-_]?in/i.test(v.name) || v.lang.toLowerCase() === "hi-in"),
    (v) => /swara/i.test(v.name),
    (v) => /madhur/i.test(v.name),
    (v) => v.lang.toLowerCase() === "hi-in",
    (v) => v.lang.toLowerCase().startsWith("hi"),
    (v) => v.lang.toLowerCase() === "en-in",
  ];

  for (const matcher of matchers) {
    const found = voices.find(matcher);
    if (found) return found;
  }

  return voices[0] ?? null;
}

/**
 * Waits for browser speechSynthesis voiceschanged on startup, picks ONE stable hi-IN voice,
 * persists its name in Dexie settings, and reuses it across the entire session.
 */
export function initStableVoice(): Promise<string> {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return Promise.resolve("");
  }
  if (initialized && cachedVoiceName) {
    return Promise.resolve(cachedVoiceName);
  }
  if (initPromise) return initPromise;

  initPromise = (async () => {
    let savedName = "";
    try {
      const settings = await getSettings();
      savedName = settings.voiceName || "";
    } catch {
      // Ignore Dexie read failure in constrained contexts
    }

    return new Promise<string>((resolve) => {
      const synth = window.speechSynthesis;

      const selectAndLock = (): boolean => {
        const voices = synth.getVoices();
        if (!voices || voices.length === 0) return false;
        const chosen = pickPreferredHindiVoice(voices, savedName);
        if (chosen) {
          cachedVoice = chosen;
          cachedVoiceName = chosen.name;
          initialized = true;
          if (chosen.name !== savedName) {
            void updateSettings({ voiceName: chosen.name }).catch(() => {
              // Ignore persistence error
            });
          }
        }
        return true;
      };

      if (selectAndLock()) {
        resolve(cachedVoiceName);
        return;
      }

      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        synth.removeEventListener("voiceschanged", onVoicesChanged);
        selectAndLock();
        initialized = true;
        resolve(cachedVoiceName);
      };

      const onVoicesChanged = () => {
        if (selectAndLock()) {
          finish();
        }
      };

      synth.addEventListener("voiceschanged", onVoicesChanged);
      setTimeout(finish, 1500);
    });
  })();

  return initPromise;
}

export function getStableVoiceName(): string {
  return cachedVoiceName;
}

export function stopSpeaking(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore cancel errors
    }
  }
}

/**
 * Speaks with ONE locked hi-IN voice at fixed rate=0.95 and pitch=1.0.
 */
export async function speakStable(
  text: string,
  onStart?: () => void,
  onEnd?: () => void
): Promise<void> {
  const cleanText = text.trim();
  if (!cleanText || typeof window === "undefined" || !("speechSynthesis" in window)) {
    onEnd?.();
    return;
  }

  await initStableVoice();
  stopSpeaking();

  await new Promise<void>((resolve) => {
    const synth = window.speechSynthesis;
    const utter = new SpeechSynthesisUtterance(cleanText);
    utter.lang = cachedVoice?.lang || "hi-IN";
    utter.rate = 0.95;
    utter.pitch = 1.0;

    if (cachedVoice) {
      utter.voice = cachedVoice;
    } else if (cachedVoiceName) {
      const refetched = synth.getVoices().find((v) => v.name === cachedVoiceName);
      if (refetched) {
        cachedVoice = refetched;
        utter.voice = refetched;
      }
    }

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(safetyTimer);
      onEnd?.();
      resolve();
    };

    const safetyTimer = setTimeout(finish, Math.max(2500, cleanText.length * 105));

    utter.onstart = () => onStart?.();
    utter.onend = finish;
    utter.onerror = finish;

    try {
      onStart?.();
      synth.speak(utter);
    } catch {
      finish();
    }
  });
}
