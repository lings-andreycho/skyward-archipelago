// Skyward Archipelago — synthesized sound, no audio files, no network.
(function () {
  'use strict';
  var ctx = null, engineOsc = null, engineGain = null, windGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 62;
    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420; filter.Q.value = 2;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(filter); filter.connect(engineGain); engineGain.connect(ctx.destination);
    engineOsc.start();
    // Wind: filtered noise buffer.
    var len = ctx.sampleRate * 2;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    var src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    src.connect(bp); bp.connect(windGain); windGain.connect(ctx.destination);
    src.start();
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (muted || !ensure()) return;
    var t = ctx.currentTime + (delay || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol || 0.12, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.05);
  }

  window.SkyAudio = {
    unlock: function () { ensure(); },
    setMuted: function (m) {
      muted = !!m;
      if (engineGain) engineGain.gain.value = 0;
      if (windGain) windGain.gain.value = 0;
      return muted;
    },
    isMuted: function () { return muted; },
    engine: function (throttle, speedKt, flying) {
      if (!ctx || muted) return;
      var t = ctx.currentTime;
      engineOsc.frequency.setTargetAtTime(52 + throttle * 88 + speedKt * 0.12, t, 0.08);
      engineGain.gain.setTargetAtTime(flying ? 0.018 + throttle * 0.035 : 0, t, 0.1);
      windGain.gain.setTargetAtTime(flying ? Math.min(0.05, speedKt / 2600) : 0, t, 0.15);
    },
    ring: function (n) {
      var base = 523 * Math.pow(1.059, Math.min(n, 8));
      tone(base, 0.28, 'sine', 0.14);
      tone(base * 1.5, 0.38, 'sine', 0.11, null, 0.07);
      tone(base * 2, 0.5, 'triangle', 0.07, null, 0.14);
    },
    warn: function () { tone(880, 0.12, 'square', 0.035); },
    thud: function () { tone(72, 0.35, 'sine', 0.22, 34); },
    crash: function () {
      tone(160, 0.8, 'sawtooth', 0.16, 28);
      tone(58, 1.0, 'sine', 0.26, 24, 0.03);
    },
    fanfare: function () {
      var notes = [523, 659, 784, 1046, 784, 1046];
      for (var i = 0; i < notes.length; i++) tone(notes[i], 0.42, 'triangle', 0.13, null, i * 0.13);
    },
    click: function () { tone(660, 0.07, 'triangle', 0.06); }
  };
})();
