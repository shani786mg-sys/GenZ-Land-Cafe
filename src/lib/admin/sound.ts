"use client";

import { createStore } from "@/lib/store";

const soundOn = createStore(true, { key: "genz-admin-sound", parse: (raw) => raw !== false });
/** Browsers keep audio silent until someone has clicked or tapped the page. */
const audioReady = createStore(false);
let context: AudioContext | undefined;

export const useSoundOn = soundOn.use;
export const useAudioReady = audioReady.use;

const sync = () => audioReady.set(context?.state === "running");

function getContext(): AudioContext | undefined {
  if (!context && typeof AudioContext !== "undefined") {
    context = new AudioContext();
    context.addEventListener("statechange", sync);
  }
  return context;
}

/** Works only from a click, tap or key press unless the browser already allows sound. */
export async function unlockAudio() {
  try {
    const audio = getContext();
    if (audio && audio.state !== "running") await audio.resume();
  } catch {
    // Still blocked. The badge, highlight and title keep working.
  }
  sync();
}

/** Two short bell notes. Generated, so there is no file to load at the wrong moment. */
export function playChime() {
  const audio = context;
  if (!soundOn.get() || audio?.state !== "running") return false;
  [880, 1318.5].forEach((frequency, i) => {
    const start = audio.currentTime + i * 0.18;
    const gain = audio.createGain();
    gain.connect(audio.destination);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.4, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
    const note = audio.createOscillator();
    note.frequency.value = frequency;
    note.connect(gain);
    note.start(start);
    note.stop(start + 1);
  });
  return true;
}

export async function setSound(on: boolean) {
  soundOn.set(on);
  if (!on) return;
  await unlockAudio();
  playChime();
}

/** Any tap on the page is enough to allow sound. */
export function listenForFirstTap() {
  void unlockAudio();
  const events = ["pointerdown", "keydown"] as const;
  const unlock = () => void unlockAudio();
  events.forEach((e) => document.addEventListener(e, unlock));
  return () => events.forEach((e) => document.removeEventListener(e, unlock));
}
