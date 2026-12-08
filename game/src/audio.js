// All sound is synthesised with Web Audio, so the game ships no audio files: the crowd's bed of
// noise that swells with danger, a roar for goals and an "ooh" for near misses, the thump of a
// kick, the ring of the woodwork and the referee's whistle.

export function createAudio() {
  let ctx = null;
  let master = null;
  let crowdGain = null;
  let noise = null;
  let muted = false;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noise.getChannelData(0);
      let brown = 0;
      for (let i = 0; i < data.length; i += 1) {
        brown = (brown + (Math.random() * 2 - 1) * 0.08) * 0.985;
        data[i] = brown * 3 + (Math.random() * 2 - 1) * 0.15;
      }
      const bed = ctx.createBufferSource();
      bed.buffer = noise;
      bed.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 700;
      band.Q.value = 0.6;
      crowdGain = ctx.createGain();
      crowdGain.gain.value = 0.05;
      bed.connect(band).connect(crowdGain).connect(master);
      bed.start();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }

  function noiseBurst(duration, freq, q, peak, attack = 0.05, sweepTo = null) {
    if (!ctx || muted) return;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const t = ctx.currentTime;
    if (sweepTo) {
      f.frequency.setValueAtTime(freq, t);
      f.frequency.linearRampToValueAtTime(sweepTo, t + duration * 0.4);
      f.frequency.linearRampToValueAtTime(freq * 0.8, t + duration);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(f).connect(g).connect(master);
    src.start(t, Math.random());
    src.stop(t + duration + 0.05);
  }

  function tone(freq, duration, peak, type = 'sine', endFreq = null, start = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + start;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + duration + 0.02);
    return o;
  }

  function whistleBlast(start, duration) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + start;
    const o = ctx.createOscillator();
    o.frequency.value = 2750;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 32;
    const depth = ctx.createGain();
    depth.gain.value = 90;
    lfo.connect(depth).connect(o.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
    g.gain.setValueAtTime(0.16, t + duration - 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.connect(g).connect(master);
    o.start(t);
    lfo.start(t);
    o.stop(t + duration + 0.02);
    lfo.stop(t + duration + 0.02);
  }

  return {
    unlock: ensure,
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.55;
      return muted;
    },
    kick(power) {
      tone(150, 0.12, Math.min(0.5, 0.12 + power * 0.012), 'sine', 48);
      noiseBurst(0.05, 2400, 1.2, 0.08, 0.004);
    },
    whistle(kind) {
      if (kind === 'full') [0, 0.45, 0.9].forEach((s, i) => whistleBlast(s, i === 2 ? 1.1 : 0.32));
      else if (kind === 'half') [0, 0.45].forEach((s, i) => whistleBlast(s, i === 1 ? 0.9 : 0.32));
      else whistleBlast(0, kind === 'start' ? 0.55 : 0.25);
    },
    roar() {
      noiseBurst(4.2, 900, 0.5, 0.9, 0.18);
      noiseBurst(3.5, 2200, 0.8, 0.35, 0.25);
    },
    ooh() {
      noiseBurst(1.6, 380, 3, 0.5, 0.15, 820);
    },
    woodwork() {
      tone(880, 0.6, 0.18, 'triangle');
      tone(1320, 0.45, 0.1, 'sine');
    },
    /** Crowd bed volume from 0 (quiet) to 1 (bedlam). */
    setCrowd(level) {
      if (!ctx || !crowdGain) return;
      crowdGain.gain.setTargetAtTime(muted ? 0 : 0.04 + level * 0.32, ctx.currentTime, 0.4);
    },
  };
}
