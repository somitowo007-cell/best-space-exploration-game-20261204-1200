// Sound for Farreach Survey: a few WebAudio blips, no audio files.
//
// The scan answers with a rising ping, a discovery lands with a two-note chime, a hull strike
// thuds. Everything is wrapped so a browser that refuses audio (or a muted player) simply
// hears nothing; M toggles mute. The context is created on the first user gesture.

let context = null;
let muted = false;

/** Create the audio context if the browser allows it; safe to call repeatedly. */
export function ensureAudio() {
  if (context !== null) return;
  try {
    const AudioCtor = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (AudioCtor) context = new AudioCtor();
  } catch {
    context = null;
  }
}

/** Toggle mute; returns the new muted state. */
export function toggleMute() {
  muted = !muted;
  return muted;
}

/** One short tone: frequency in Hz, length in seconds, optional slide to a second frequency. */
function tone(frequency, seconds, slideTo) {
  if (muted || context === null) return;
  try {
    const osc = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    osc.connect(gain).connect(context.destination);
    osc.start(now);
    osc.stop(now + seconds);
  } catch {
    // A refused context must never stop the game.
  }
}

/** The scan ping, rising while the sweep runs. */
export function scanPing() {
  tone(620, 0.35, 1180);
}

/** The discovery chime: two notes, the second higher. */
export function discoveryChime() {
  tone(784, 0.16);
  globalThis.setTimeout(() => tone(1175, 0.28), 130);
}

/** The hull-strike thud. */
export function hullThud() {
  tone(110, 0.3, 55);
}

/** The docking clunk. */
export function dockClunk() {
  tone(220, 0.2, 160);
}
