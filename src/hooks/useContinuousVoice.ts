import { useCallback, useEffect, useRef, useState } from "react";
import { LANGUAGE_META } from "../i18n/languages";
import type { LanguageCode } from "../types";

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  [altIndex: number]: {
    transcript: string;
    confidence: number;
  };
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onsoundstart: (() => void) | null;
  onspeechstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  }
}

const SILENCE_FINALIZE_MS = 700;
const AUTO_RESTART_DELAY_MS = 250;
const WATCHDOG_INTERVAL_MS = 2000;
const WATCHDOG_STALE_MS = 8000;
const TOTAL_SILENCE_SLEEP_MS = 3 * 60 * 1000; // 3 minutes
const POST_TTS_RESUME_DELAY_MS = 400;
const MIN_CONFIDENCE = 0.4;
const MIN_CHARS = 2;
const SOFT_ENERGY_FLOOR = 0.002;

export function describeMicError(err: unknown): string {
  const name = err instanceof Error ? err.name : typeof err === "string" ? err : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "not-allowed") {
    return "Microphone permission denied. Please allow microphone access in Chrome (click the lock icon in the address bar) and tap the mic again, or use Voice Simulator.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "audio-capture") {
    return "No microphone found. Connect a microphone in Chrome or use Voice Simulator in the top bar.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Microphone is busy in another app. Close other mic apps or use Voice Simulator.";
  }
  return "Speech recognition needs Google Chrome with microphone access. You can also test anytime using Voice Simulator.";
}

interface UseContinuousVoiceOptions {
  language: LanguageCode;
  isSpeaking: boolean;
  earphoneMode: boolean;
  disableShortcuts: boolean;
  onUtteranceFinalized: (transcript: string, confidence: number) => void;
  onBargeIn: () => void;
  onAutoSleep: () => void;
}

/**
 * One-tap continuous listening engine:
 * - Single tap or Spacebar toggles continuous SpeechRecognition ON/OFF
 * - getUserMedia with echoCancellation, noiseSuppression, autoGainControl + soft RMS energy level (never rejects by pitch)
 * - Auto-restarts on every onend/onerror after 250ms; silently handles no-speech, aborted, network
 * - 8s watchdog restarts stalled recognition; 3-minute total silence puts mic to sleep
 * - 700ms silence finalizes utterances immediately
 * - Ignores/pauses recognition while TTS is speaking and resumes 400ms after speech ends (unless Earphone Mode allows barge-in)
 * - Drops results with confidence < 0.4 or length < 2 chars
 */
export function useContinuousVoice({
  language,
  isSpeaking,
  earphoneMode,
  disableShortcuts,
  onUtteranceFinalized,
  onBargeIn,
  onAutoSleep,
}: UseContinuousVoiceOptions) {
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [micLevel, setMicLevel] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);

  const sessionActiveRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafIdRef = useRef<number | null>(null);

  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const silenceFinalizeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ttsResumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const watchdogTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const lastEventAtRef = useRef(Date.now());
  const lastActivityAtRef = useRef(Date.now());
  const pausedForTtsRef = useRef(false);
  const recentPeakEnergyRef = useRef(0.05);
  const audioSignalObservedRef = useRef(false);

  const bufferedFinalRef = useRef("");
  const bufferedInterimRef = useRef("");
  const bestConfidenceRef = useRef(0.85);

  const languageRef = useRef(language);
  const isSpeakingRef = useRef(isSpeaking);
  const earphoneModeRef = useRef(earphoneMode);
  const onUtteranceRef = useRef(onUtteranceFinalized);
  const onBargeInRef = useRef(onBargeIn);
  const onAutoSleepRef = useRef(onAutoSleep);

  languageRef.current = language;
  isSpeakingRef.current = isSpeaking;
  earphoneModeRef.current = earphoneMode;
  onUtteranceRef.current = onUtteranceFinalized;
  onBargeInRef.current = onBargeIn;
  onAutoSleepRef.current = onAutoSleep;

  const clearPendingTimers = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (silenceFinalizeTimerRef.current) {
      clearTimeout(silenceFinalizeTimerRef.current);
      silenceFinalizeTimerRef.current = null;
    }
    if (ttsResumeTimerRef.current) {
      clearTimeout(ttsResumeTimerRef.current);
      ttsResumeTimerRef.current = null;
    }
  }, []);

  const stopRecognitionInstance = useCallback(() => {
    const rec = recognitionRef.current;
    if (rec) {
      recognitionRef.current = null;
      rec.onstart = null;
      rec.onsoundstart = null;
      rec.onspeechstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // Ignore abort errors
      }
    }
  }, []);

  const teardownAudioMonitor = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    setMicLevel(0);
  }, []);

  const flushUtterance = useCallback(() => {
    if (silenceFinalizeTimerRef.current) {
      clearTimeout(silenceFinalizeTimerRef.current);
      silenceFinalizeTimerRef.current = null;
    }

    const combined = `${bufferedFinalRef.current} ${bufferedInterimRef.current}`
      .replace(/\s+/g, " ")
      .trim();
    const conf = bestConfidenceRef.current;

    bufferedFinalRef.current = "";
    bufferedInterimRef.current = "";
    bestConfidenceRef.current = 0.85;
    setInterimText("");

    if (!combined) return;
    // Drop short noise blips (< 2 chars) or very low confidence (< 0.4)
    if (combined.length < MIN_CHARS) return;
    if (conf > 0 && conf < MIN_CONFIDENCE) return;
    // Soft energy threshold check only when live audio samples are observed (never rejects by pitch!)
    if (audioSignalObservedRef.current && recentPeakEnergyRef.current < SOFT_ENERGY_FLOOR) return;

    lastActivityAtRef.current = Date.now();
    onUtteranceRef.current(combined, conf);
  }, []);

  const stopSession = useCallback(
    (notifySleep = false) => {
      sessionActiveRef.current = false;
      pausedForTtsRef.current = false;
      clearPendingTimers();
      if (watchdogTimerRef.current) {
        clearInterval(watchdogTimerRef.current);
        watchdogTimerRef.current = null;
      }
      stopRecognitionInstance();
      teardownAudioMonitor();
      bufferedFinalRef.current = "";
      bufferedInterimRef.current = "";
      setInterimText("");
      setIsListening(false);
      if (notifySleep) {
        onAutoSleepRef.current();
      }
    },
    [clearPendingTimers, stopRecognitionInstance, teardownAudioMonitor]
  );

  const spawnRecognition = useCallback(() => {
    if (!sessionActiveRef.current || pausedForTtsRef.current) return;

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setMicError(
        "Web SpeechRecognition is not available in this browser. Please open BhaiBol in Google Chrome or use Voice Simulator."
      );
      stopSession(false);
      return;
    }

    stopRecognitionInstance();

    try {
      const rec = new SpeechRec();
      rec.lang = LANGUAGE_META[languageRef.current].speechLocale;
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        lastEventAtRef.current = Date.now();
      };

      rec.onsoundstart = () => {
        lastEventAtRef.current = Date.now();
      };

      rec.onspeechstart = () => {
        lastEventAtRef.current = Date.now();
        lastActivityAtRef.current = Date.now();
        // Earphone Mode barge-in: immediately interrupt agent TTS when user starts speaking
        if (earphoneModeRef.current && isSpeakingRef.current) {
          onBargeInRef.current();
        }
      };

      rec.onresult = (event) => {
        lastEventAtRef.current = Date.now();
        lastActivityAtRef.current = Date.now();

        // Ignore echo while agent is speaking (unless Earphone Mode is ON)
        if (isSpeakingRef.current && !earphoneModeRef.current) {
          return;
        }

        // Barge-in on first recognized words in Earphone Mode
        if (isSpeakingRef.current && earphoneModeRef.current) {
          onBargeInRef.current();
        }

        let newFinals = "";
        let latestInterim = "";

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const alt = res?.[0];
          if (!alt) continue;
          const text = (alt.transcript || "").trim();
          const conf = typeof alt.confidence === "number" ? alt.confidence : 0.85;

          if (res.isFinal) {
            if (text.length >= MIN_CHARS && (conf === 0 || conf >= MIN_CONFIDENCE)) {
              newFinals += `${text} `;
              if (conf > 0) bestConfidenceRef.current = conf;
            }
          } else if (text.length > 0) {
            latestInterim += `${text} `;
          }
        }

        if (newFinals.trim()) {
          bufferedFinalRef.current = `${bufferedFinalRef.current} ${newFinals.trim()}`.trim();
        }
        bufferedInterimRef.current = latestInterim.trim();

        const preview = `${bufferedFinalRef.current} ${bufferedInterimRef.current}`.trim();
        setInterimText(preview);

        // Reset 700ms silence finalizer whenever fresh speech arrives
        if (preview.length >= MIN_CHARS) {
          if (silenceFinalizeTimerRef.current) {
            clearTimeout(silenceFinalizeTimerRef.current);
          }
          silenceFinalizeTimerRef.current = setTimeout(() => {
            flushUtterance();
          }, SILENCE_FINALIZE_MS);
        }
      };

      rec.onerror = (event) => {
        lastEventAtRef.current = Date.now();
        const code = event?.error || "";

        // Fatal permission denial: stop and show clear message
        if (code === "not-allowed" || code === "service-not-allowed") {
          setMicError(describeMicError("not-allowed"));
          stopSession(false);
          return;
        }
        if (code === "audio-capture") {
          setMicError(describeMicError("audio-capture"));
          stopSession(false);
          return;
        }

        // Handle no-speech, aborted, and network errors silently + auto-restart after 250ms
        if (sessionActiveRef.current && !pausedForTtsRef.current) {
          if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
          restartTimerRef.current = setTimeout(() => {
            spawnRecognition();
          }, AUTO_RESTART_DELAY_MS);
        }
      };

      rec.onend = () => {
        lastEventAtRef.current = Date.now();
        // Auto-restart after 250ms while continuous session is active
        if (sessionActiveRef.current && !pausedForTtsRef.current) {
          if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
          restartTimerRef.current = setTimeout(() => {
            spawnRecognition();
          }, AUTO_RESTART_DELAY_MS);
        }
      };

      recognitionRef.current = rec;
      lastEventAtRef.current = Date.now();
      rec.start();
    } catch {
      // Retry cleanly after 250ms if start threw InvalidStateError
      if (sessionActiveRef.current && !pausedForTtsRef.current) {
        if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
        restartTimerRef.current = setTimeout(() => {
          spawnRecognition();
        }, AUTO_RESTART_DELAY_MS);
      }
    }
  }, [flushUtterance, stopRecognitionInstance, stopSession]);

  const startSession = useCallback(async () => {
    if (sessionActiveRef.current) return;
    setMicError(null);

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setMicError(
        "Web SpeechRecognition is not available in this browser. Please open BhaiBol in Google Chrome or use Voice Simulator."
      );
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicError(describeMicError("NotFoundError"));
      return;
    }

    audioSignalObservedRef.current = false;

    try {
      // Enable noise suppression, echo cancellation, and auto gain control
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      streamRef.current = stream;

      // Soft RMS energy monitor only (never pitch-based rejection)
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        if (ctx.state === "suspended") {
          void ctx.resume().catch(() => undefined);
        }
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        source.connect(analyser);
        analyserRef.current = analyser;

        const data = new Float32Array(analyser.fftSize);
        const tick = () => {
          if (!analyserRef.current) return;
          analyserRef.current.getFloatTimeDomainData(data);
          let sumSq = 0;
          for (let i = 0; i < data.length; i++) {
            sumSq += data[i] * data[i];
          }
          const rms = Math.sqrt(sumSq / data.length);
          if (rms > 0.0005) {
            audioSignalObservedRef.current = true;
          }
          // Track soft energy floor with gentle decay so quiet voices always pass
          recentPeakEnergyRef.current = Math.max(rms, recentPeakEnergyRef.current * 0.985);
          setMicLevel(Math.min(1, rms * 7));
          rafIdRef.current = requestAnimationFrame(tick);
        };
        rafIdRef.current = requestAnimationFrame(tick);
      }
    } catch (err) {
      setMicError(describeMicError(err));
      return;
    }

    sessionActiveRef.current = true;
    pausedForTtsRef.current = false;
    lastEventAtRef.current = Date.now();
    lastActivityAtRef.current = Date.now();
    recentPeakEnergyRef.current = 0.05;
    setIsListening(true);

    // 8-second stall watchdog + 3-minute total silence auto-sleep
    watchdogTimerRef.current = setInterval(() => {
      if (!sessionActiveRef.current) return;
      const now = Date.now();

      if (now - lastActivityAtRef.current >= TOTAL_SILENCE_SLEEP_MS) {
        stopSession(true);
        return;
      }

      if (!pausedForTtsRef.current && now - lastEventAtRef.current >= WATCHDOG_STALE_MS) {
        lastEventAtRef.current = now;
        spawnRecognition();
      }
    }, WATCHDOG_INTERVAL_MS);

    spawnRecognition();
  }, [spawnRecognition, stopSession]);

  const toggleListening = useCallback(() => {
    if (sessionActiveRef.current) {
      stopSession(false);
    } else {
      void startSession();
    }
  }, [startSession, stopSession]);

  // Pause/ignore recognition while agent speaks (unless Earphone Mode is ON)
  // and resume 400ms after speech ends
  useEffect(() => {
    if (!sessionActiveRef.current) return;

    if (isSpeaking && !earphoneMode) {
      pausedForTtsRef.current = true;
      clearPendingTimers();
      bufferedFinalRef.current = "";
      bufferedInterimRef.current = "";
      setInterimText("");
      stopRecognitionInstance();
    } else if (!isSpeaking && pausedForTtsRef.current) {
      if (ttsResumeTimerRef.current) clearTimeout(ttsResumeTimerRef.current);
      ttsResumeTimerRef.current = setTimeout(() => {
        pausedForTtsRef.current = false;
        if (sessionActiveRef.current) {
          spawnRecognition();
        }
      }, POST_TTS_RESUME_DELAY_MS);
    }
  }, [clearPendingTimers, earphoneMode, isSpeaking, spawnRecognition, stopRecognitionInstance]);

  // Restart recognition cleanly when chosen language changes during an active session
  useEffect(() => {
    if (sessionActiveRef.current && !pausedForTtsRef.current) {
      spawnRecognition();
    }
  }, [language, spawnRecognition]);

  // Spacebar toggles continuous listening ON/OFF (never hijacks typing in inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && !e.repeat && !disableShortcuts) {
        const el = e.target as HTMLElement | null;
        const tag = el?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON" || el?.isContentEditable) {
          return;
        }
        e.preventDefault();
        toggleListening();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [disableShortcuts, toggleListening]);

  // Clean teardown on unmount
  useEffect(() => {
    return () => {
      stopSession(false);
    };
  }, [stopSession]);

  return {
    isListening,
    interimText,
    micLevel,
    micError,
    clearMicError: () => setMicError(null),
    toggleListening,
    stopListening: () => stopSession(false),
  };
}
