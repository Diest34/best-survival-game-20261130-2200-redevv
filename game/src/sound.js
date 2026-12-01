// All of Fernfall Vale's sound, synthesised with WebAudio: no audio files,
// no network, everything the ear hears is made here from oscillators and noise.
export function createSound() {
  let ctx = null;
  let muted = false;
  let crackleTimer = null;
  let crackleGain = null;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    const ac = ensure();
    if (!ac || muted) return;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
    gain.gain.setValueAtTime(vol || 0.12, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur + 0.02);
  }

  function noise(dur, vol, filterFreq) {
    const ac = ensure();
    if (!ac || muted) return;
    const len = Math.floor(ac.sampleRate * dur);
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq || 1200;
    const gain = ac.createGain();
    gain.gain.value = vol || 0.15;
    src.connect(filter).connect(gain).connect(ac.destination);
    src.start();
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      if (muted) this.stopCrackle();
      return muted;
    },
    get muted() {
      return muted;
    },
    // A hatchet biting wood: short filtered knock.
    chop() {
      noise(0.09, 0.22, 900);
      tone(140, 0.08, 'triangle', 0.1, 70);
    },
    // Stone struck: bright tick.
    mine() {
      tone(1900, 0.05, 'square', 0.05);
      noise(0.05, 0.1, 3000);
    },
    // Something pocketed: soft two-note blip.
    pickup() {
      tone(620, 0.07, 'sine', 0.1);
      setTimeout(() => tone(880, 0.09, 'sine', 0.1), 60);
    },
    // Eating: low munch.
    eat() {
      noise(0.08, 0.16, 500);
      setTimeout(() => noise(0.08, 0.14, 450), 120);
    },
    // Meat on the fire: a sizzle.
    cook() {
      noise(0.5, 0.12, 4200);
    },
    // A wolf's warning: low sawtooth growl sliding down.
    growl() {
      tone(95, 0.7, 'sawtooth', 0.09, 55);
    },
    // The forager hurt: short yelp.
    hurt() {
      tone(320, 0.16, 'square', 0.08, 160);
    },
    // A wolf driven off: yelp fading up.
    yelp() {
      tone(500, 0.25, 'sawtooth', 0.07, 900);
    },
    // Dawn breaks: a small major chime.
    chime() {
      tone(523, 0.5, 'sine', 0.09);
      setTimeout(() => tone(659, 0.5, 'sine', 0.09), 140);
      setTimeout(() => tone(784, 0.7, 'sine', 0.09), 280);
    },
    // A build placed: wooden thunk + click.
    build() {
      tone(180, 0.1, 'triangle', 0.14, 90);
      setTimeout(() => tone(1200, 0.04, 'square', 0.04), 80);
    },
    // The fire's voice: looping filtered noise, louder near a fire.
    startCrackle() {
      const ac = ensure();
      if (!ac || muted || crackleTimer) return;
      const len = ac.sampleRate * 2;
      const buffer = ac.createBuffer(1, len, ac.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = ac.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = ac.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      filter.Q.value = 0.6;
      crackleGain = ac.createGain();
      crackleGain.gain.value = 0.0;
      src.connect(filter).connect(crackleGain).connect(ac.destination);
      src.start();
      crackleTimer = src;
    },
    setCrackle(level) {
      if (crackleGain && !muted) {
        crackleGain.gain.setTargetAtTime(Math.max(0, Math.min(0.12, level)), crackleGain.context.currentTime, 0.2);
      }
    },
    stopCrackle() {
      if (crackleTimer) {
        try { crackleTimer.stop(); } catch { /* already stopped */ }
        crackleTimer = null;
        crackleGain = null;
      }
    },
  };
}
