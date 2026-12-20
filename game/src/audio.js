// Procedural sound: a puttering engine, slipstream wind and small
// musical cues. Everything is synthesised — no audio files ship.

export function createAudio() {
  let ctx = null, engine = null, wind = null, master = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);

    const engOsc = ctx.createOscillator(); engOsc.type = 'sawtooth';
    const engSub = ctx.createOscillator(); engSub.type = 'square';
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass'; engFilter.frequency.value = 420; engFilter.Q.value = 2.2;
    const engGain = ctx.createGain(); engGain.gain.value = 0;
    engOsc.connect(engFilter); engSub.connect(engFilter);
    engFilter.connect(engGain); engGain.connect(master);
    engOsc.start(); engSub.start();
    engine = { osc: engOsc, sub: engSub, filter: engFilter, gain: engGain };

    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buffer; noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.6;
    const windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
    noise.start();
    wind = { filter: windFilter, gain: windGain };
    return true;
  }

  function tone(freq, at, dur, type = 'sine', vol = 0.16) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g); g.connect(master); o.start(at); o.stop(at + dur + 0.05);
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; return muted; },
    update(throttle, speed, flying) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      const rpm = flying ? 52 + throttle * 88 : 0;
      engine.osc.frequency.setTargetAtTime(rpm, t, 0.08);
      engine.sub.frequency.setTargetAtTime(rpm * 0.5 + 1, t, 0.08);
      engine.filter.frequency.setTargetAtTime(300 + throttle * 900, t, 0.1);
      engine.gain.gain.setTargetAtTime(flying ? 0.05 + throttle * 0.075 : 0, t, 0.12);
      wind.filter.frequency.setTargetAtTime(380 + speed * 11, t, 0.15);
      wind.gain.gain.setTargetAtTime(flying ? Math.min(0.14, speed * 0.0016) : 0, t, 0.15);
    },
    ring(combo) {
      if (!ensure()) return;
      const base = 523 * Math.pow(1.059, Math.min(combo, 8));
      tone(base, ctx.currentTime, 0.5, 'sine', 0.18);
      tone(base * 1.5, ctx.currentTime + 0.07, 0.6, 'sine', 0.14);
    },
    thud() { if (ensure()) tone(58, ctx.currentTime, 0.4, 'sine', 0.3); },
    fanfare() {
      if (!ensure()) return;
      [392, 523, 659, 784].forEach((f, i) => tone(f, ctx.currentTime + i * 0.13, 0.7, 'triangle', 0.16));
    },
    click() { if (ensure()) tone(880, ctx.currentTime, 0.08, 'triangle', 0.08); },
  };
}
