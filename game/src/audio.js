// Sound, synthesised live with WebAudio — no audio files, no network. Short
// oscillator blips with a quick decay: a woody knock for chopping, a bright
// tick for pickups, a warm chord for crafting, a low howl when night falls,
// a dull thud for a bite. The context only starts after the first gesture,
// so browsers never block it.
export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return context;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      return null;
    }
    return context;
  }

  function tone(frequency, seconds, type, gainValue, slideTo) {
    if (muted) return;
    const audio = ensure();
    if (!audio) return;
    const now = audio.currentTime;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = type || 'sine';
    oscillator.frequency.setValueAtTime(frequency, now);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
    gain.gain.setValueAtTime(gainValue || 0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(now);
    oscillator.stop(now + seconds + 0.02);
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    chop() {
      tone(180, 0.09, 'triangle', 0.16, 90);
      tone(1200, 0.03, 'square', 0.04);
    },
    pickup() {
      tone(660, 0.08, 'sine', 0.1, 880);
    },
    craft() {
      tone(392, 0.14, 'sine', 0.12);
      setTimeout(() => tone(523, 0.16, 'sine', 0.12), 90);
      setTimeout(() => tone(659, 0.2, 'sine', 0.1), 180);
    },
    eat() {
      tone(300, 0.07, 'sine', 0.1, 420);
      setTimeout(() => tone(420, 0.07, 'sine', 0.08, 520), 80);
    },
    hurt() {
      tone(140, 0.18, 'sawtooth', 0.14, 70);
    },
    wolfDown() {
      tone(220, 0.2, 'triangle', 0.12, 110);
    },
    howl() {
      tone(520, 0.9, 'sine', 0.06, 780);
      setTimeout(() => tone(660, 0.7, 'sine', 0.05, 520), 500);
    },
    daybreak() {
      tone(523, 0.2, 'sine', 0.09);
      setTimeout(() => tone(784, 0.3, 'sine', 0.09), 140);
    },
  };
}
