// Skyward Archipelago — Ring Runner: flight model, mission, input, screens.
// Fly the golden rings around the archipelago, then grease the landing home.
(function () {
  'use strict';
  var W = window.SkyWorld, R = window.SkyRender, A = window.SkyAudio;
  var canvas = document.getElementById('sky');
  var ctx = canvas.getContext('2d');
  var view = { w: 1280, h: 720 };

  var shotMode = new URLSearchParams(window.location.search).get('shot');
  function resize() {
    if (shotMode) {
      view.w = 1280; view.h = 720;
      canvas.width = 1280; canvas.height = 720;
      canvas.style.width = '1280px'; canvas.style.height = '720px';
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      return;
    }
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    view.w = window.innerWidth; view.h = window.innerHeight;
    canvas.width = Math.round(view.w * dpr);
    canvas.height = Math.round(view.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  var DIFFS = [
    { name: 'Cadet', wind: 0, ringBonus: 800, timeBonus: 4 },
    { name: 'Pilot', wind: 2.2, ringBonus: 1000, timeBonus: 6 },
    { name: 'Ace', wind: 4.5, ringBonus: 1300, timeBonus: 9 }
  ];

  var g = {
    state: 'title', // title | fly | pause | crash | win
    view: 'chase',
    time: 0, elapsed: 0, score: 0, ringIndex: 0,
    difficulty: 1, message: '', messageUntil: 0,
    particles: [], shake: 0, endReason: '', grade: '',
    plane: null, keys: {}, mouse: { x: 0, y: 0, down: false, seen: false },
    warnAt: 0, landed: false
  };

  function resetPlane(airborne) {
    g.plane = {
      x: 0, y: airborne ? 118 : W.RUNWAY.deck + 2.2, z: airborne ? 260 : -215,
      heading: 0, pitch: airborne ? 0.02 : 0, roll: 0,
      speed: airborne ? 96 : 0, throttle: airborne ? 0.62 : 0,
      vs: 0, gear: airborne ? 0 : 1, gearTarget: airborne ? 0 : 1,
      rollInput: 0, pitchInput: 0, onGround: !airborne
    };
  }

  function startRun(difficulty) {
    g.difficulty = difficulty;
    g.state = 'fly';
    g.elapsed = 0; g.score = 0; g.ringIndex = 0;
    g.particles = []; g.landed = false; g.endReason = ''; g.grade = '';
    resetPlane(true);
    say('Through the golden rings — then land home!', 3.4);
    A.unlock(); A.click();
  }

  function say(msg, secs) {
    g.message = msg;
    g.messageUntil = g.time + (secs || 2.4);
  }

  function burst(x, y, z, color, n, spread) {
    for (var i = 0; i < n; i++) {
      g.particles.push({
        x: x, y: y, z: z,
        vx: (Math.random() - 0.5) * spread,
        vy: (Math.random() - 0.3) * spread,
        vz: (Math.random() - 0.5) * spread,
        life: 0.9 + Math.random() * 0.9, maxLife: 1.8,
        size: 0.7 + Math.random() * 1.3, color: color
      });
    }
  }

  function crash(reason) {
    if (g.state !== 'fly') return;
    g.state = 'crash';
    g.endReason = reason;
    g.shake = 14;
    burst(g.plane.x, g.plane.y + 2, g.plane.z, '#ff9a3e', 46, 26);
    burst(g.plane.x, g.plane.y + 2, g.plane.z, '#5a6672', 34, 17);
    A.crash();
    A.engine(0, 0, false);
  }

  function win() {
    g.state = 'win';
    var diff = DIFFS[g.difficulty];
    var timeLeft = Math.max(0, 420 - g.elapsed);
    g.score += Math.round(timeLeft * diff.timeBonus) + 1500;
    g.grade = g.score >= 11500 ? 'S — Sky Legend'
      : g.score >= 9500 ? 'A — Archipelago Ace'
      : g.score >= 7800 ? 'B — Smooth Operator'
      : g.score >= 6000 ? 'C — Safe Home' : 'D — Home, somehow';
    burst(g.plane.x, g.plane.y + 14, g.plane.z, '#ffc440', 60, 30);
    burst(g.plane.x, g.plane.y + 14, g.plane.z, '#6ee6a0', 44, 24);
    A.fanfare();
    A.engine(0, 0, false);
  }

  function key(name) { return !!g.keys[name]; }

  function update(dt) {
    g.time += dt;
    // Particles always drift.
    for (var i = g.particles.length - 1; i >= 0; i--) {
      var pt = g.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
      pt.vy -= 4.5 * dt;
      if (pt.life <= 0) g.particles.splice(i, 1);
    }
    if (g.shake > 0) g.shake = Math.max(0, g.shake - dt * 26);

    if (g.state === 'title') {
      // Attract mode: gentle circuit over the home island.
      if (!g.plane) resetPlane(true);
      var tp = g.plane;
      tp.heading += dt * 0.11;
      tp.roll = 0.34;
      tp.pitch = Math.sin(g.time * 0.4) * 0.05;
      tp.x += Math.sin(tp.heading) * 46 * dt;
      tp.z += Math.cos(tp.heading) * 46 * dt;
      tp.y = 132 + Math.sin(g.time * 0.33) * 16;
      tp.speed = 92; tp.throttle = 0.6; tp.gear = 0;
      return;
    }
    if (g.state !== 'fly') return;

    g.elapsed += dt;
    var p = g.plane;
    var diff = DIFFS[g.difficulty];

    // --- Controls ---
    var rollIn = (key('ArrowRight') || key('d') ? 1 : 0) - (key('ArrowLeft') || key('a') ? 1 : 0);
    var pitchIn = (key('ArrowUp') ? 1 : 0) - (key('ArrowDown') ? 1 : 0);
    if (g.mouse.down) {
      rollIn = clamp(g.mouse.x * 2.2, -1, 1);
      pitchIn = clamp(-g.mouse.y * 2.2, -1, 1);
    }
    p.rollInput = rollIn; p.pitchInput = pitchIn;
    if (key('w')) p.throttle = clamp(p.throttle + dt * 0.55, 0, 1);
    if (key('s')) p.throttle = clamp(p.throttle - dt * 0.55, 0, 1);
    if (key('Shift')) p.throttle = clamp(p.throttle + dt * 1.4, 0, 1);
    if (key('Control')) p.throttle = clamp(p.throttle - dt * 1.4, 0, 1);
    p.gear += clamp(p.gearTarget - p.gear, -dt * 0.55, dt * 0.55);

    // --- Flight model (arcade-honest: energy, stall, coordinated turns) ---
    var targetRoll = rollIn * 0.85;
    p.roll += clamp(targetRoll - p.roll, -dt * 2.6, dt * 2.6);
    if (!rollIn) p.roll += clamp(0 - p.roll, -dt * 1.5, dt * 1.5);
    var pitchRate = pitchIn * 0.62;
    p.pitch = clamp(p.pitch + pitchRate * dt, -0.62, 0.55);
    if (!pitchIn) p.pitch += clamp(0.015 - p.pitch, -dt * 0.34, dt * 0.34);

    var thrustSpeed = 34 + p.throttle * 122;
    p.speed += (thrustSpeed - p.speed) * dt * 0.34;
    p.speed -= Math.sin(p.pitch) * 26 * dt;          // climb bleeds speed
    if (p.gear > 0.5) p.speed -= 4.5 * dt;            // gear drag
    if (key('b')) p.speed -= 20 * dt;                 // air brake
    p.speed = clamp(p.speed, 0, 178);

    var stalled = p.speed < 56 && !p.onGround;
    if (stalled) {
      p.pitch = clamp(p.pitch - dt * 0.75, -0.62, 0.55);
      if (g.time - g.warnAt > 0.85) { A.warn(); g.warnAt = g.time; }
    }
    var lift = clamp((p.speed - 48) / 52, 0, 1);
    var speedMs = p.speed * 0.514;
    p.vs = Math.sin(p.pitch) * speedMs * lift - (stalled ? 7.5 : 0) - (1 - lift) * 5;

    var turnRate = Math.tan(clamp(p.roll, -1.1, 1.1)) * 9.81 / Math.max(speedMs, 24);
    p.heading += clamp(turnRate, -0.85, 0.85) * dt * (p.onGround ? 0.25 : 1);

    // Wind pushes the airframe on Pilot/Ace.
    var windX = Math.sin(g.time * 0.07) * diff.wind;
    var windZ = Math.cos(g.time * 0.05) * diff.wind * 0.6;
    p.x += (Math.sin(p.heading) * speedMs + windX) * dt;
    p.z += (Math.cos(p.heading) * speedMs + windZ) * dt;
    p.y += p.vs * dt;
    p.y = Math.min(p.y, 620);

    // Contrail puffs at speed / hard bank.
    if (p.speed > 118 || Math.abs(p.roll) > 0.8) {
      if (Math.random() < 0.65) {
        g.particles.push({
          x: p.x - Math.sin(p.heading) * 6, y: p.y - 0.5, z: p.z - Math.cos(p.heading) * 6,
          vx: 0, vy: -0.6, vz: 0, life: 0.8, maxLife: 0.8,
          size: 0.9, color: 'rgba(255,255,255,0.85)'
        });
      }
    }

    // --- Rings ---
    if (g.ringIndex < W.RINGS.length) {
      var ring = W.RINGS[g.ringIndex];
      var dx = p.x - ring.x, dy = p.y - ring.y, dz = p.z - ring.z;
      var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist < W.RING_RADIUS) {
        g.ringIndex++;
        var centreBonus = Math.round((1 - dist / W.RING_RADIUS) * 350);
        g.score += diff.ringBonus + centreBonus;
        burst(ring.x, ring.y, ring.z, '#ffc440', 40, 22);
        burst(ring.x, ring.y, ring.z, '#fff3c4', 22, 15);
        A.ring(g.ringIndex);
        if (g.ringIndex >= W.RINGS.length) {
          say('All rings clear! Gear down (G) and land on the home runway', 4.2);
        } else {
          say('Ring ' + g.ringIndex + '/' + W.RINGS.length + '  +' + (diff.ringBonus + centreBonus), 2.0);
        }
      }
    }

    // Ground effect over the runway cushions the flare.
    if (p.gear > 0.85 && W.onRunway(p.x, p.z, 26) && p.y < W.RUNWAY.deck + 20 && p.vs < -4.2) {
      p.vs = -4.2;
    }

    // --- Ground contact ---
    var ground = Math.max(W.terrainHeight(p.x, p.z), 0);
    var deckY = W.onRunway(p.x, p.z, 2) ? W.RUNWAY.deck : ground;
    if (p.y <= deckY + 2.2) {
      var overWater = ground <= 0.4 && !W.onRunway(p.x, p.z, 2);
      if (W.onRunway(p.x, p.z, 1) && p.gear > 0.85 && p.vs > -8 &&
          Math.abs(p.roll) < 0.52 && Math.abs(p.pitch) < 0.38 && p.speed < 115) {
        p.y = W.RUNWAY.deck + 2.2;
        p.vs = 0; p.onGround = true;
        p.pitch += clamp(0 - p.pitch, -dt * 2, dt * 2);
        p.roll += clamp(0 - p.roll, -dt * 2, dt * 2);
        if (!g.landed) {
          g.landed = true;
          A.thud();
          burst(p.x, p.y, p.z, '#e8e2d4', 18, 9);
          if (g.ringIndex >= W.RINGS.length) {
            var grease = p.vs > -2.2 ? 600 : 250;
            g.score += grease;
            say(grease === 600 ? 'Greased it! +' + grease : 'Touchdown! +' + grease, 2.6);
          } else {
            say('Touchdown — but rings remain. Take off again!', 3.0);
          }
        }
        if (g.ringIndex >= W.RINGS.length && p.speed < 26) { win(); return; }
        if (p.speed > 62 && pitchIn > 0) { p.onGround = false; g.landed = false; }
      } else if (p.onGround && W.onRunway(p.x, p.z, 1)) {
        p.y = W.RUNWAY.deck + 2.2; p.vs = 0;
      } else {
        crash(overWater ? 'You ditched in the lagoon.'
          : W.onRunway(p.x, p.z, 8) && p.gear <= 0.85 ? 'Belly landing — the gear was still up (G).'
          : p.vs <= -8 ? 'You arrived too fast and too steep.'
          : 'You clipped the island.');
        return;
      }
    } else {
      p.onGround = false;
      if (p.y > deckY + 14) g.landed = false;
    }

    // Soft world edge: nudge the pilot home.
    if (Math.abs(p.x) > 3400 || p.z > 5600 || p.z < -2400) {
      say('Edge of the chart — turn back to the archipelago', 1.6);
      p.heading += dt * 0.5;
    }

    A.engine(p.throttle, p.speed, true);
  }

  // --- Screens drawn over the live world ---
  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(8,22,36,0.78)';
    R.roundRect(ctx, x, y, w, h, 20); ctx.fill();
    ctx.strokeStyle = 'rgba(255,196,64,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  }

  function drawTitle() {
    var w = Math.min(view.w * 0.92, 760), h = 470;
    var x = (view.w - w) / 2, y = Math.max(18, view.h * 0.07);
    panel(x, y, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8fc3e2';
    ctx.font = '700 15px Trebuchet MS, sans-serif';
    ctx.fillText('✈  T H E   A R C H I P E L A G O   R I N G   C U P  ✈', view.w / 2, y + 44);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 54px Trebuchet MS, sans-serif';
    ctx.fillText('SKYWARD ARCHIPELAGO', view.w / 2, y + 102);
    ctx.fillStyle = '#ffc440';
    ctx.font = '800 27px Trebuchet MS, sans-serif';
    ctx.fillText('— Ring Runner —', view.w / 2, y + 140);
    ctx.fillStyle = '#dceef8';
    ctx.font = '600 16.5px Trebuchet MS, sans-serif';
    ctx.fillText('Thread 8 golden rings over emerald islands, harbours and cloud stairs,', view.w / 2, y + 178);
    ctx.fillText('then drop the gear and grease the landing on the home runway.', view.w / 2, y + 202);
    // Difficulty buttons.
    DIFFS.forEach(function (d, i) {
      var bw = 196, bh = 58;
      var bx = view.w / 2 - bw * 1.5 - 14 + i * (bw + 14);
      var by = y + 228;
      var sel = g.difficulty === i;
      ctx.fillStyle = sel ? '#ffc440' : 'rgba(30,58,82,0.92)';
      R.roundRect(ctx, bx, by, bw, bh, 14); ctx.fill();
      ctx.strokeStyle = sel ? '#fff3c4' : 'rgba(140,190,225,0.6)';
      ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = sel ? '#3a2a00' : '#eaf5fc';
      ctx.font = '800 20px Trebuchet MS, sans-serif';
      ctx.fillText((i + 1) + ' · ' + d.name.toUpperCase(), bx + bw / 2, by + 27);
      ctx.font = '600 12.5px Trebuchet MS, sans-serif';
      ctx.fillText(d.wind === 0 ? 'calm air' : d.wind < 3 ? 'sea breeze' : 'gusty crosswind', bx + bw / 2, by + 47);
      d._box = { x: bx, y: by, w: bw, h: bh };
    });
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 21px Trebuchet MS, sans-serif';
    ctx.fillText('Press ENTER or click a difficulty to take off', view.w / 2, y + 330);
    ctx.fillStyle = '#b9d9ec';
    ctx.font = '600 15px Trebuchet MS, sans-serif';
    ctx.fillText('← → roll    ↑ climb    ↓ descend    W / S throttle    B brake', view.w / 2, y + 368);
    ctx.fillText('G gear    C cockpit / chase    P pause    M mute    R restart    ·    or hold mouse & steer', view.w / 2, y + 394);
    ctx.fillStyle = '#8fc3e2';
    ctx.font = '600 13.5px Trebuchet MS, sans-serif';
    ctx.fillText('Centre-of-ring passes and a greased touchdown earn bonus points. Mind the stall!', view.w / 2, y + 428);
  }

  function drawEnd() {
    var w = Math.min(view.w * 0.92, 640), h = 380;
    var x = (view.w - w) / 2, y = (view.h - h) / 2 - 30;
    panel(x, y, w, h);
    ctx.textAlign = 'center';
    if (g.state === 'win') {
      ctx.fillStyle = '#6ee6a0';
      ctx.font = '900 46px Trebuchet MS, sans-serif';
      ctx.fillText('🏆 CUP WON!', view.w / 2, y + 76);
      ctx.fillStyle = '#ffc440';
      ctx.font = '800 25px Trebuchet MS, sans-serif';
      ctx.fillText(g.grade, view.w / 2, y + 118);
    } else {
      ctx.fillStyle = '#ff8a70';
      ctx.font = '900 46px Trebuchet MS, sans-serif';
      ctx.fillText('💥 DOWN YOU GO', view.w / 2, y + 76);
      ctx.fillStyle = '#dceef8';
      ctx.font = '600 17px Trebuchet MS, sans-serif';
      ctx.fillText(g.endReason, view.w / 2, y + 116);
    }
    ctx.fillStyle = '#eaf5fc';
    ctx.font = '700 20px Trebuchet MS, sans-serif';
    ctx.fillText('Rings  ' + g.ringIndex + ' / ' + W.RINGS.length +
      '      Time  ' + R.fmtTime(g.elapsed) +
      '      Score  ' + Math.round(g.score), view.w / 2, y + 172);
    ctx.font = '600 15.5px Trebuchet MS, sans-serif';
    ctx.fillStyle = '#b9d9ec';
    ctx.fillText(g.state === 'win'
      ? 'The harbour bell rings for you, pilot. Fancy the Ace crosswind?'
      : 'The rescue boat is already on its way. Shake it off and fly again.', view.w / 2, y + 208);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 21px Trebuchet MS, sans-serif';
    ctx.fillText('ENTER — fly again        T — title', view.w / 2, y + 276);
    ctx.fillStyle = '#8fc3e2';
    ctx.font = '600 14px Trebuchet MS, sans-serif';
    ctx.fillText('Difficulty: ' + DIFFS[g.difficulty].name + '  (1 / 2 / 3 to change)', view.w / 2, y + 316);
  }

  function drawPause() {
    ctx.fillStyle = 'rgba(6,16,26,0.55)';
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px Trebuchet MS, sans-serif';
    ctx.fillText('⏸ PAUSED', view.w / 2, view.h / 2 - 10);
    ctx.font = '700 18px Trebuchet MS, sans-serif';
    ctx.fillStyle = '#b9d9ec';
    ctx.fillText('P or ENTER to resume · R to restart · T for title', view.w / 2, view.h / 2 + 34);
  }

  // --- Input ---
  window.addEventListener('keydown', function (e) {
    var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].indexOf(e.key) >= 0) e.preventDefault();
    if (g.keys[k]) return;
    g.keys[k] = true;
    A.unlock();
    if (k === '1' || k === '2' || k === '3') {
      g.difficulty = +k - 1;
      if (g.state === 'title') A.click();
    }
    if (k === 'Enter') {
      if (g.state === 'title' || g.state === 'crash' || g.state === 'win') startRun(g.difficulty);
      else if (g.state === 'pause') g.state = 'fly';
    }
    if (k === 'p' && (g.state === 'fly' || g.state === 'pause')) {
      g.state = g.state === 'fly' ? 'pause' : 'fly';
      if (g.state === 'pause') A.engine(0, 0, false);
    }
    if (k === 'r' && g.state !== 'title') startRun(g.difficulty);
    if (k === 't' && g.state !== 'title') { g.state = 'title'; A.engine(0, 0, false); }
    if (k === 'g' && g.state === 'fly') {
      g.plane.gearTarget = g.plane.gearTarget > 0.5 ? 0 : 1;
      say(g.plane.gearTarget ? 'Gear coming down…' : 'Gear coming up…', 1.4);
      A.click();
    }
    if (k === 'c') { g.view = g.view === 'chase' ? 'cockpit' : 'chase'; A.click(); }
    if (k === 'm') say(A.setMuted(!A.isMuted()) ? 'Sound off' : 'Sound on', 1.2);
  });
  window.addEventListener('keyup', function (e) {
    var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    g.keys[k] = false;
  });
  canvas.addEventListener('pointerdown', function (e) {
    A.unlock();
    g.mouse.down = true; g.mouse.seen = true;
    g.mouse.x = (e.clientX / view.w - 0.5) * 2;
    g.mouse.y = (e.clientY / view.h - 0.5) * 2;
    if (g.state === 'title') {
      for (var i = 0; i < DIFFS.length; i++) {
        var b = DIFFS[i]._box;
        if (b && e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h) {
          startRun(i);
          return;
        }
      }
    } else if (g.state === 'crash' || g.state === 'win') {
      startRun(g.difficulty);
    }
  });
  canvas.addEventListener('pointermove', function (e) {
    g.mouse.x = (e.clientX / view.w - 0.5) * 2;
    g.mouse.y = (e.clientY / view.h - 0.5) * 2;
  });
  window.addEventListener('pointerup', function () { g.mouse.down = false; });

  // --- Screenshot states (?shot=title|flight|ring|landing|cockpit) ---
  function applyShot(name) {
    if (!name) return;
    if (name === 'title') { g.state = 'title'; resetPlane(true); return; }
    startRun(1);
    var p = g.plane;
    if (name === 'flight') {
      p.x = -105; p.y = 112; p.z = 320; p.heading = 0.1; p.roll = -0.14;
      p.pitch = 0.04; p.speed = 112; p.throttle = 0.78; p.gear = 0; p.gearTarget = 0;
      g.ringIndex = 0; g.score = 0; g.elapsed = 24;
    } else if (name === 'ring') {
      g.ringIndex = 2; g.score = 2650; g.elapsed = 96;
      p.x = -390; p.y = 192; p.z = 1650; p.heading = 0.42; p.roll = 0.22;
      p.pitch = 0.06; p.speed = 121; p.throttle = 0.84; p.gear = 0; p.gearTarget = 0;
      say('Ring 2/8  +1250', 99);
    } else if (name === 'landing') {
      g.ringIndex = W.RINGS.length; g.score = 8940; g.elapsed = 318;
      p.x = 62; p.y = 44; p.z = -470; p.heading = -0.07; p.roll = 0.03;
      p.pitch = -0.05; p.speed = 74; p.throttle = 0.34; p.gear = 1; p.gearTarget = 1;
      say('All rings clear! Gear down (G) and land on the home runway', 99);
    } else if (name === 'cockpit') {
      g.view = 'cockpit';
      g.ringIndex = 4; g.score = 5120; g.elapsed = 171;
      p.x = 330; p.y = 228; p.z = 2960; p.heading = -0.48; p.roll = -0.24;
      p.pitch = 0.05; p.speed = 118; p.throttle = 0.8; p.gear = 0; p.gearTarget = 0;
    }
    g.messageUntil = g.time + 999;
  }
  var shot = shotMode;
  resetPlane(true);
  applyShot(shot);

  // Headless self-test hook (used by the maker's offline checks).
  window.__sky = { g: g, startRun: startRun, update: update };

  var last = performance.now();
  function frame(now) {
    var dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (g.state !== 'pause' && !shot) update(dt);
    ctx.save();
    if (g.shake > 0) {
      ctx.translate((Math.random() - 0.5) * g.shake, (Math.random() - 0.5) * g.shake);
    }
    R.draw(ctx, g, view);
    ctx.restore();
    if (g.state === 'title') drawTitle();
    else if (g.state === 'crash' || g.state === 'win') drawEnd();
    else if (g.state === 'pause') drawPause();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
