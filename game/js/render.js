// Skyward Archipelago — chase/cockpit renderer: projected terrain, sea, rings, aircraft, HUD.
(function () {
  'use strict';
  var W = window.SkyWorld;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  // Camera + projection for one frame.
  function makeCam(g, view) {
    var p = g.plane;
    var fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    var rx = Math.cos(p.heading), rz = -Math.sin(p.heading);
    var back = view === 'cockpit' ? -2 : 40;
    var up = view === 'cockpit' ? 3.2 : 11;
    return {
      x: p.x - fx * back, y: p.y + up, z: p.z - fz * back,
      fx: fx, fz: fz, rx: rx, rz: rz,
      pitch: p.pitch, roll: p.roll,
      focal: view === 'cockpit' ? 760 : 680
    };
  }

  function project(cam, view, x, y, z) {
    var dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    var fwd = dx * cam.fx + dz * cam.fz;
    if (fwd < 4) return null;
    var right = dx * cam.rx + dz * cam.rz;
    var sx = view.w / 2 + (right / fwd) * cam.focal;
    var sy = view.h * 0.52 - ((dy / fwd) - Math.tan(cam.pitch) * 0.55) * cam.focal;
    // Bank the whole world opposite the aircraft roll.
    var cx = view.w / 2, cy = view.h * 0.52;
    var cos = Math.cos(cam.roll), sin = Math.sin(cam.roll);
    var ox = sx - cx, oy = sy - cy;
    return {
      x: cx + ox * cos - oy * sin,
      y: cy + ox * sin + oy * cos,
      d: fwd, scale: cam.focal / fwd
    };
  }

  function poly(ctx, pts, fill) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function terrainColor(h, slope, seed) {
    var v = Math.round((W.hash(seed) - 0.5) * 8);
    if (h < 1.5) return 'rgb(' + (232 + v) + ',' + (205 + v) + ',' + (150 + v) + ')'; // sand
    if (h < 16) return 'rgb(' + (86 + v) + ',' + (158 + v) + ',' + (82 + v) + ')';   // meadow
    if (h < 42) return 'rgb(' + (52 + v) + ',' + (124 + v) + ',' + (66 + v) + ')';   // forest
    if (h < 74) return 'rgb(' + (96 + v) + ',' + (116 + v) + ',' + (78 + v) + ')';   // high pasture
    if (h < 118) return 'rgb(' + (122 + v) + ',' + (112 + v) + ',' + (104 + v) + ')'; // rock
    return 'rgb(' + (238 + v) + ',' + (244 + v) + ',' + (248 + v) + ')';             // snow
  }

  function drawSky(ctx, g, view, cam) {
    var grad = ctx.createLinearGradient(0, 0, 0, view.h);
    grad.addColorStop(0, '#1d5f9e');
    grad.addColorStop(0.42, '#5ea9d8');
    grad.addColorStop(0.62, '#bfe3f2');
    grad.addColorStop(0.72, '#f6d9a8');
    grad.addColorStop(1, '#2e7fa8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, view.w, view.h);
    // Sun with halo, fixed to the north-east sky.
    var sun = project(cam, view, cam.x + 2600, cam.y + 1150, cam.z + 5200);
    if (sun) {
      var halo = ctx.createRadialGradient(sun.x, sun.y, 8, sun.x, sun.y, 230);
      halo.addColorStop(0, 'rgba(255,244,196,0.95)');
      halo.addColorStop(0.18, 'rgba(255,226,150,0.55)');
      halo.addColorStop(1, 'rgba(255,226,150,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(sun.x - 240, sun.y - 240, 480, 480);
      ctx.beginPath(); ctx.arc(sun.x, sun.y, 34, 0, Math.PI * 2);
      ctx.fillStyle = '#fff3c4'; ctx.fill();
    }
    // Sea base (terrain quads draw the islands over it).
    ctx.fillStyle = '#1f6f9f';
    var horizon = view.h * 0.52 + Math.tan(cam.pitch) * cam.focal * 0.55;
    ctx.fillRect(0, clamp(horizon, 0, view.h), view.w, view.h);
  }

  function drawTerrain(ctx, g, view, cam) {
    var rows = [];
    var d = 18;
    while (d < 2600) { rows.push(d); d = d * 1.13 + 7; }
    var cols = 44;
    var grid = [];
    for (var r = 0; r < rows.length; r++) {
      var dist = rows[r];
      var half = dist * 1.35 + 60;
      var rowPts = [];
      for (var c = 0; c <= cols; c++) {
        var lat = -half + (2 * half * c) / cols;
        var wx = cam.x + cam.fx * dist + cam.rx * lat;
        var wz = cam.z + cam.fz * dist + cam.rz * lat;
        var h = Math.max(W.terrainHeight(wx, wz), 0);
        rowPts.push({ p: project(cam, view, wx, h, wz), h: h, wx: wx, wz: wz });
      }
      grid.push(rowPts);
    }
    for (var rr = grid.length - 2; rr >= 0; rr--) {
      for (var cc = 0; cc < cols; cc++) {
        var a = grid[rr][cc], b = grid[rr][cc + 1], e = grid[rr + 1][cc + 1], f = grid[rr + 1][cc];
        if (!a.p || !b.p || !e.p || !f.p) continue;
        var hAvg = (a.h + b.h + e.h + f.h) / 4;
        var fill;
        if (hAvg <= 0.4) {
          var shimmer = Math.round(Math.sin(g.time * 1.4 + a.wx * 0.02 + a.wz * 0.013) * 9);
          fill = 'rgb(' + (28 + shimmer) + ',' + (112 + shimmer) + ',' + (158 + shimmer) + ')';
        } else {
          fill = terrainColor(hAvg, 0, Math.floor(a.wx / 90) * 31 + Math.floor(a.wz / 90));
          // Distance haze.
          if (rows[rr] > 1300) fill = mixHaze(fill, clamp((rows[rr] - 1300) / 1500, 0, 0.55));
        }
        poly(ctx, [a.p, b.p, e.p, f.p], fill);
      }
    }
  }

  function mixHaze(rgb, t) {
    var m = rgb.match(/\d+/g);
    if (!m) return rgb;
    var r = lerp(+m[0], 178, t), gg = lerp(+m[1], 214, t), b = lerp(+m[2], 232, t);
    return 'rgb(' + (r | 0) + ',' + (gg | 0) + ',' + (b | 0) + ')';
  }

  function drawRunway(ctx, g, view, cam) {
    var R = W.RUNWAY;
    var corners = [
      [R.x - R.halfWidth, R.zMin], [R.x + R.halfWidth, R.zMin],
      [R.x + R.halfWidth, R.zMax], [R.x - R.halfWidth, R.zMax]
    ].map(function (c) { return project(cam, view, c[0], R.deck + 0.25, c[1]); });
    if (corners.some(function (p) { return !p; })) return;
    poly(ctx, corners, '#3c434c');
    // Edge stripes + centreline dashes + threshold bars.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = Math.max(1, corners[0].scale * 0.7);
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y); ctx.lineTo(corners[3].x, corners[3].y);
    ctx.moveTo(corners[1].x, corners[1].y); ctx.lineTo(corners[2].x, corners[2].y);
    ctx.stroke();
    ctx.fillStyle = '#f5f7fa';
    for (var z = R.zMin + 24; z < R.zMax - 10; z += 44) {
      var p1 = project(cam, view, R.x - 1.1, R.deck + 0.4, z);
      var p2 = project(cam, view, R.x + 1.1, R.deck + 0.4, z);
      var p3 = project(cam, view, R.x + 1.1, R.deck + 0.4, z + 22);
      var p4 = project(cam, view, R.x - 1.1, R.deck + 0.4, z + 22);
      if (p1 && p2 && p3 && p4) poly(ctx, [p1, p2, p3, p4], '#f5f7fa');
    }
    // Approach lights.
    for (var i = 0; i < 6; i++) {
      var lp = project(cam, view, R.x, R.deck + 1, R.zMin - 18 - i * 26);
      if (!lp) continue;
      var blink = (Math.floor(g.time * 2) + i) % 6 === 0;
      ctx.beginPath(); ctx.arc(lp.x, lp.y, Math.max(1.4, lp.scale * 1.1), 0, Math.PI * 2);
      ctx.fillStyle = blink ? '#ffffff' : '#ffd76a'; ctx.fill();
    }
    // Tower + hangar.
    drawBox(ctx, view, cam, 64, W.terrainHeight(64, -120), -120, 12, 34, 12, '#e8e2d4', '#b84a3a');
    drawBox(ctx, view, cam, -78, W.terrainHeight(-78, 60), 60, 44, 13, 30, '#7d94a6', '#54687a');
    drawBox(ctx, view, cam, -78, W.terrainHeight(-78, -40), -40, 44, 13, 30, '#8fa5b5', '#5d7284');
  }

  function drawBox(ctx, view, cam, x, y, z, w, h, dep, wall, roof) {
    var pts = [];
    var offs = [[-w / 2, -dep / 2], [w / 2, -dep / 2], [w / 2, dep / 2], [-w / 2, dep / 2]];
    for (var i = 0; i < 4; i++) pts.push(project(cam, view, x + offs[i][0], y + h, z + offs[i][1]));
    var base = offs.map(function (o) { return project(cam, view, x + o[0], y, z + o[1]); });
    if (pts.some(function (p) { return !p; }) || base.some(function (p) { return !p; })) return;
    if (pts[0].d > 2200) return;
    for (var s = 0; s < 4; s++) {
      var n = (s + 1) % 4;
      poly(ctx, [base[s], base[n], pts[n], pts[s]], s % 2 ? wall : shade(wall, -22));
    }
    poly(ctx, pts, roof);
  }

  function shade(hex, amt) {
    var n = parseInt(hex.slice(1), 16);
    var r = clamp((n >> 16) + amt, 0, 255), g = clamp(((n >> 8) & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function drawProps(ctx, g, view, cam) {
    var items = [];
    W.TREES.forEach(function (t) {
      var dx = t.x - cam.x, dz = t.z - cam.z;
      var fwd = dx * cam.fx + dz * cam.fz;
      if (fwd > 30 && fwd < 1500) items.push({ kind: 'tree', o: t, d: fwd });
    });
    W.HOUSES.forEach(function (h) {
      var dx = h.x - cam.x, dz = h.z - cam.z;
      var fwd = dx * cam.fx + dz * cam.fz;
      if (fwd > 30 && fwd < 1600) items.push({ kind: 'house', o: h, d: fwd });
    });
    W.BOATS.forEach(function (b) {
      var dx = b.x - cam.x, dz = b.z - cam.z;
      var fwd = dx * cam.fx + dz * cam.fz;
      if (fwd > 30 && fwd < 1800) items.push({ kind: 'boat', o: b, d: fwd });
    });
    items.sort(function (a, b) { return b.d - a.d; });
    items.forEach(function (it) {
      if (it.kind === 'tree') {
        var t = it.o;
        var base = project(cam, view, t.x, t.y, t.z);
        var top = project(cam, view, t.x, t.y + 13 * t.s, t.z);
        if (!base || !top) return;
        var wdt = Math.max(1, base.scale * 4.4 * t.s);
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.lineTo(base.x - wdt, base.y);
        ctx.lineTo(base.x + wdt, base.y);
        ctx.closePath();
        ctx.fillStyle = it.d > 900 ? '#4a7d5c' : '#265c38';
        ctx.fill();
      } else if (it.kind === 'house') {
        var h = it.o;
        var roofCol = ['#b84a3a', '#c96f35', '#7a4a63', '#3f6d8e'][Math.floor(h.hue * 4) % 4];
        drawBox(ctx, view, cam, h.x, h.y, h.z, 13, 8, 11, '#f0e6d2', roofCol);
      } else {
        var b = it.o;
        var bob = Math.sin(g.time * 0.9 + b.x) * 0.5;
        drawBox(ctx, view, cam, b.x, bob, b.z, 7, 3.4, 22, '#f4f6f8', '#c33f31');
        var mast = project(cam, view, b.x, 17 + bob, b.z);
        var hull = project(cam, view, b.x, 3 + bob, b.z);
        if (mast && hull) {
          ctx.strokeStyle = '#e9eef2'; ctx.lineWidth = Math.max(1, hull.scale * 0.5);
          ctx.beginPath(); ctx.moveTo(hull.x, hull.y); ctx.lineTo(mast.x, mast.y); ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(mast.x, mast.y);
          ctx.lineTo(hull.x + hull.scale * 8, hull.y - hull.scale * 2);
          ctx.lineTo(hull.x, hull.y);
          ctx.closePath(); ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fill();
        }
      }
    });
    // Lighthouse on the harbour point, beam sweeping.
    var lx = -210, lz = 330, ly = W.terrainHeight(lx, lz);
    drawBox(ctx, view, cam, lx, ly, lz, 9, 30, 9, '#f6f2e8', '#c33f31');
    var lamp = project(cam, view, lx, ly + 33, lz);
    if (lamp && lamp.d < 2400) {
      ctx.beginPath(); ctx.arc(lamp.x, lamp.y, Math.max(2, lamp.scale * 2.4), 0, Math.PI * 2);
      ctx.fillStyle = '#ffe98a'; ctx.fill();
    }
  }

  function drawClouds(ctx, g, view, cam) {
    var list = W.CLOUDS.map(function (c) {
      var dx = c.x - cam.x, dz = c.z - cam.z;
      return { c: c, d: dx * cam.fx + dz * cam.fz };
    }).filter(function (e) { return e.d > 520 && e.d < 4200; })
      .sort(function (a, b) { return b.d - a.d; });
    list.forEach(function (e) {
      var drift = (g.time * 4) % 7000;
      var p = project(cam, view, e.c.x + drift * 0.12, e.c.y, e.c.z);
      if (!p) return;
      var s = Math.min(e.c.s * p.scale, 300);
      if (s < 4) return;
      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      var puffs = [[0, 0, 1], [-0.55, 0.12, 0.68], [0.55, 0.1, 0.74], [-0.22, -0.2, 0.6], [0.28, -0.18, 0.62]];
      puffs.forEach(function (pf) {
        ctx.beginPath();
        ctx.ellipse(p.x + pf[0] * s, p.y + pf[1] * s * 0.5, s * 0.52 * pf[2], s * 0.2 * pf[2], 0, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = 'rgba(190,214,232,0.5)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + s * 0.13, s * 0.62, s * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawRings(ctx, g, view, cam) {
    var order = W.RINGS.map(function (r, i) {
      var dx = r.x - cam.x, dz = r.z - cam.z;
      return { r: r, i: i, d: dx * cam.fx + dz * cam.fz };
    }).sort(function (a, b) { return b.d - a.d; });
    order.forEach(function (e) {
      var r = e.r;
      var state = e.i < g.ringIndex ? 'done' : (e.i === g.ringIndex ? 'next' : 'later');
      var fx = Math.sin(r.heading), fz = Math.cos(r.heading);
      var rx = Math.cos(r.heading), rz = -Math.sin(r.heading);
      var pts = [];
      for (var a = 0; a <= 40; a++) {
        var th = (a / 40) * Math.PI * 2;
        var px = r.x + rx * Math.cos(th) * W.RING_RADIUS;
        var py = r.y + Math.sin(th) * W.RING_RADIUS;
        var pz = r.z + rz * Math.cos(th) * W.RING_RADIUS;
        var pr = project(cam, view, px, py, pz);
        if (!pr) { pts = null; break; }
        pts.push(pr);
      }
      var centre = project(cam, view, r.x, r.y, r.z);
      if (!pts || !centre || centre.d > 3600) return;
      var pulse = state === 'next' ? 1 + Math.sin(g.time * 4.2) * 0.16 : 1;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      if (state === 'next') {
        ctx.strokeStyle = 'rgba(255,196,64,0.34)';
        ctx.lineWidth = Math.max(3, centre.scale * 5.4 * pulse);
        ctx.stroke();
        ctx.strokeStyle = '#ffc440';
        ctx.lineWidth = Math.max(2, centre.scale * 2.1);
        ctx.stroke();
        // Beacon pillar so the target reads from far away.
        var foot = project(cam, view, r.x, Math.max(W.terrainHeight(r.x, r.z), 0), r.z);
        if (foot) {
          ctx.strokeStyle = 'rgba(255,196,64,0.4)';
          ctx.lineWidth = Math.max(1, centre.scale * 1.1);
          ctx.setLineDash([7, 9]);
          ctx.beginPath(); ctx.moveTo(centre.x, centre.y); ctx.lineTo(foot.x, foot.y); ctx.stroke();
          ctx.setLineDash([]);
        }
        if (centre.d < 1500) {
          ctx.font = '700 ' + clamp(centre.scale * 7, 12, 30) + 'px Trebuchet MS, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(20,34,48,0.55)';
          var label = (e.i + 1) + ' · ' + r.label;
          var tw = ctx.measureText(label).width + 18;
          roundRect(ctx, centre.x - tw / 2, centre.y - centre.scale * W.RING_RADIUS - 34, tw, 24, 12);
          ctx.fill();
          ctx.fillStyle = '#ffe1a0';
          ctx.fillText(label, centre.x, centre.y - centre.scale * W.RING_RADIUS - 17);
        }
      } else if (state === 'done') {
        ctx.strokeStyle = 'rgba(110,230,160,0.5)';
        ctx.lineWidth = Math.max(1.5, centre.scale * 1.5);
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(180,220,245,0.42)';
        ctx.lineWidth = Math.max(1.5, centre.scale * 1.4);
        ctx.stroke();
      }
      void fx; void fz;
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // The aircraft, drawn as a detailed vector prop-plane from behind/above.
  function drawPlane(ctx, g, view) {
    if (g.view === 'cockpit') { drawCockpit(ctx, g, view); return; }
    var p = g.plane;
    var cx = view.w / 2, cy = view.h * 0.60;
    var s = Math.min(view.w, view.h) / 620;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-p.roll * 0.92);
    ctx.scale(s, s);
    // Soft shadow of motion: speed streaks.
    if (p.speed > 105) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      for (var i = 0; i < 8; i++) {
        var sx = (W.hash(i * 3 + Math.floor(g.time * 9)) - 0.5) * 560;
        var sy = (W.hash(i * 7 + Math.floor(g.time * 9)) - 0.5) * 300;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy + 34 + p.speed * 0.22); ctx.stroke();
      }
    }
    // Tailplane + fin.
    poly(ctx, [{ x: -58, y: 66 }, { x: 58, y: 66 }, { x: 40, y: 82 }, { x: -40, y: 82 }], '#c33f31');
    poly(ctx, [{ x: -5, y: 30 }, { x: 5, y: 30 }, { x: 9, y: 78 }, { x: -9, y: 78 }], '#a83226');
    // Main wing (slight dihedral), red tips, cream centre.
    var wingY = 18 + Math.sin(g.time * 7) * (p.speed > 60 ? 0.7 : 0);
    poly(ctx, [{ x: -196, y: wingY - 14 }, { x: -16, y: wingY + 2 }, { x: -16, y: wingY + 28 }, { x: -188, y: wingY + 12 }], '#e8e0cc');
    poly(ctx, [{ x: 196, y: wingY - 14 }, { x: 16, y: wingY + 2 }, { x: 16, y: wingY + 28 }, { x: 188, y: wingY + 12 }], '#e8e0cc');
    poly(ctx, [{ x: -196, y: wingY - 14 }, { x: -150, y: wingY - 8 }, { x: -148, y: wingY + 15 }, { x: -188, y: wingY + 12 }], '#c33f31');
    poly(ctx, [{ x: 196, y: wingY - 14 }, { x: 150, y: wingY - 8 }, { x: 148, y: wingY + 15 }, { x: 188, y: wingY + 12 }], '#c33f31');
    // Aileron deflection with roll input.
    ctx.fillStyle = '#8a7f63';
    ctx.fillRect(-186, wingY + 10 + p.rollInput * 5, 62, 4);
    ctx.fillRect(124, wingY + 10 - p.rollInput * 5, 62, 4);
    // Fuselage.
    var fus = ctx.createLinearGradient(-34, 0, 34, 0);
    fus.addColorStop(0, '#b9c9d4'); fus.addColorStop(0.5, '#f4f7f9'); fus.addColorStop(1, '#9fb4c2');
    ctx.beginPath();
    ctx.ellipse(0, 26, 31, 72, 0, 0, Math.PI * 2);
    ctx.fillStyle = fus; ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -34, 24, 30, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#e9eff3'; ctx.fill();
    // Racing stripe.
    ctx.fillStyle = '#c33f31';
    ctx.fillRect(-4, -58, 8, 132);
    // Canopy glass with sky reflection.
    var glass = ctx.createLinearGradient(-18, -34, 18, 22);
    glass.addColorStop(0, '#bfe6f7'); glass.addColorStop(0.55, '#3f7ea6'); glass.addColorStop(1, '#173d57');
    ctx.beginPath(); ctx.ellipse(0, -2, 19, 38, 0, 0, Math.PI * 2);
    ctx.fillStyle = glass; ctx.fill();
    ctx.beginPath(); ctx.ellipse(-6, -16, 6, 20, 0.25, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
    // Pilot silhouette.
    ctx.beginPath(); ctx.arc(0, 6, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = '#26313c'; ctx.fill();
    // Propeller disc + blades ahead of the nose.
    var propA = g.time * (6 + p.throttle * 46);
    ctx.beginPath(); ctx.ellipse(0, -66, 58, 15, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(30,40,50,0.16)'; ctx.fill();
    ctx.strokeStyle = 'rgba(30,40,50,0.75)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(Math.cos(propA) * -54, -66 + Math.sin(propA) * 13);
    ctx.lineTo(Math.cos(propA) * 54, -66 - Math.sin(propA) * 13);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -66, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#c33f31'; ctx.fill();
    // Landing gear.
    if (p.gear > 0.05) {
      ctx.strokeStyle = '#33414e'; ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-34, 40); ctx.lineTo(-46, 40 + 30 * p.gear);
      ctx.moveTo(34, 40); ctx.lineTo(46, 40 + 30 * p.gear);
      ctx.stroke();
      ctx.fillStyle = '#1c262f';
      ctx.beginPath(); ctx.ellipse(-48, 44 + 30 * p.gear, 8, 12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(48, 44 + 30 * p.gear, 8, 12, 0, 0, Math.PI * 2); ctx.fill();
    }
    // Nav lights: red left, green right, strobing white tail.
    ctx.beginPath(); ctx.arc(-194, wingY - 6, 5, 0, Math.PI * 2); ctx.fillStyle = '#ff4b3e'; ctx.fill();
    ctx.beginPath(); ctx.arc(194, wingY - 6, 5, 0, Math.PI * 2); ctx.fillStyle = '#38e07a'; ctx.fill();
    if (Math.floor(g.time * 1.6) % 2 === 0) {
      ctx.beginPath(); ctx.arc(0, 84, 4.5, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
    }
    ctx.restore();
  }

  function drawCockpit(ctx, g, view) {
    var p = g.plane;
    // Nose + prop arc at the bottom centre, panel with lit instruments.
    ctx.save();
    ctx.translate(view.w / 2, view.h);
    ctx.rotate(-p.roll * 0.25);
    ctx.beginPath(); ctx.ellipse(0, 60, 190, 170, 0, Math.PI, Math.PI * 2);
    ctx.fillStyle = '#22303d'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -118, 150, 34, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(30,40,50,0.18)'; ctx.fill();
    ctx.restore();
    var pw = Math.min(view.w * 0.86, 900), ph = 118;
    var px = (view.w - pw) / 2, py = view.h - ph - 10;
    ctx.fillStyle = 'rgba(16,26,36,0.92)';
    roundRect(ctx, px, py, pw, ph, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(140,190,225,0.5)'; ctx.lineWidth = 1.5; ctx.stroke();
    drawGauge(ctx, px + 90, py + ph / 2, 44, p.speed / 180, Math.round(p.speed), 'KT');
    drawGauge(ctx, px + 210, py + ph / 2, 44, clamp(p.y * 3.281 / 4000, 0, 1), Math.round(p.y * 3.281), 'FT');
    drawAttitude(ctx, px + pw / 2, py + ph / 2, 46, p);
    drawGauge(ctx, px + pw - 210, py + ph / 2, 44, p.throttle, Math.round(p.throttle * 100), 'PWR %');
    drawGauge(ctx, px + pw - 90, py + ph / 2, 44, clamp((p.vs + 15) / 30, 0, 1), (p.vs >= 0 ? '+' : '') + p.vs.toFixed(1), 'M/S');
  }

  function drawGauge(ctx, x, y, r, frac, value, label) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#0d1822'; ctx.fill();
    ctx.strokeStyle = '#5f87a3'; ctx.lineWidth = 2; ctx.stroke();
    for (var i = 0; i <= 10; i++) {
      var a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * (r - 7), y + Math.sin(a) * (r - 7));
      ctx.lineTo(x + Math.cos(a) * (r - 2), y + Math.sin(a) * (r - 2));
      ctx.strokeStyle = '#cfe6f4'; ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2; ctx.stroke();
    }
    var na = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(na) * (r - 10), y + Math.sin(na) * (r - 10));
    ctx.strokeStyle = '#ffc440'; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fillStyle = '#ffc440'; ctx.fill();
    ctx.fillStyle = '#eaf5fc'; ctx.textAlign = 'center';
    ctx.font = '700 17px Trebuchet MS, sans-serif';
    ctx.fillText(String(value), x, y + r - 12);
    ctx.font = '700 10px Trebuchet MS, sans-serif';
    ctx.fillStyle = '#8fc3e2';
    ctx.fillText(label, x, y - r + 16);
  }

  function drawAttitude(ctx, x, y, r, p) {
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
    ctx.translate(x, y); ctx.rotate(p.roll);
    var off = clamp(p.pitch * r * 1.6, -r, r);
    ctx.fillStyle = '#3f8fc4'; ctx.fillRect(-r * 1.6, -r * 1.6 + off, r * 3.2, r * 1.6);
    ctx.fillStyle = '#8a6a44'; ctx.fillRect(-r * 1.6, off, r * 3.2, r * 1.6);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-r * 1.6, off - 1.2, r * 3.2, 2.4);
    ctx.restore();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#5f87a3'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = '#ffc440'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 26, y); ctx.lineTo(x - 9, y); ctx.lineTo(x, y + 7); ctx.lineTo(x + 9, y); ctx.lineTo(x + 26, y);
    ctx.stroke();
  }

  function fmtTime(sec) {
    var m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function drawHUD(ctx, g, view) {
    var p = g.plane;
    ctx.textAlign = 'left';
    // Top-left: mission card.
    ctx.fillStyle = 'rgba(10,24,38,0.62)';
    roundRect(ctx, 16, 14, 292, 92, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(140,190,225,0.45)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#ffe1a0';
    ctx.font = '700 15px Trebuchet MS, sans-serif';
    var target = g.ringIndex < W.RINGS.length
      ? 'RING ' + (g.ringIndex + 1) + '/' + W.RINGS.length + ' · ' + W.RINGS[g.ringIndex].label
      : 'LAND ON THE HOME RUNWAY';
    ctx.fillText(target, 30, 38);
    ctx.fillStyle = '#eaf5fc';
    ctx.font = '600 14px Trebuchet MS, sans-serif';
    ctx.fillText('Score ' + Math.round(g.score) + '    Time ' + fmtTime(g.elapsed), 30, 60);
    // Ring pips.
    for (var i = 0; i < W.RINGS.length; i++) {
      ctx.beginPath(); ctx.arc(38 + i * 26, 84, 8, 0, Math.PI * 2);
      ctx.fillStyle = i < g.ringIndex ? '#ffc440' : 'rgba(190,220,240,0.3)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.4; ctx.stroke();
    }
    // Compass tape, top centre.
    var headingDeg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
    var cw = 340, cx0 = view.w / 2 - cw / 2;
    ctx.fillStyle = 'rgba(10,24,38,0.55)';
    roundRect(ctx, cx0, 14, cw, 40, 10); ctx.fill();
    ctx.save();
    roundRect(ctx, cx0, 14, cw, 40, 10); ctx.clip();
    ctx.textAlign = 'center';
    for (var deg = -60; deg <= 60; deg += 15) {
      var hd = Math.round((headingDeg + deg) / 15) * 15;
      var off = (hd - headingDeg) * (cw / 130);
      var label = ((hd % 360) + 360) % 360;
      var txt = label === 0 ? 'N' : label === 90 ? 'E' : label === 180 ? 'S' : label === 270 ? 'W' : (label % 30 === 0 ? String(label / 10) : '');
      ctx.fillStyle = label % 90 === 0 ? '#ffc440' : '#cfe6f4';
      ctx.font = '700 14px Trebuchet MS, sans-serif';
      ctx.fillText(txt, view.w / 2 + off, 40);
      ctx.fillRect(view.w / 2 + off - 0.7, 44, 1.4, 6);
    }
    ctx.restore();
    ctx.fillStyle = '#ffc440';
    ctx.beginPath();
    ctx.moveTo(view.w / 2 - 7, 14); ctx.lineTo(view.w / 2 + 7, 14); ctx.lineTo(view.w / 2, 24);
    ctx.closePath(); ctx.fill();
    // Right instrument stack.
    var rx = view.w - 196;
    ctx.fillStyle = 'rgba(10,24,38,0.62)';
    roundRect(ctx, rx, 14, 180, 150, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(140,190,225,0.45)'; ctx.stroke();
    ctx.textAlign = 'left';
    var rows = [
      ['ALT', Math.round(p.y * 3.281) + ' ft'],
      ['SPD', Math.round(p.speed) + ' kt'],
      ['HDG', String(Math.round(headingDeg)).padStart(3, '0') + '°'],
      ['V/S', (p.vs >= 0 ? '+' : '') + p.vs.toFixed(1) + ' m/s'],
      ['GEAR', p.gear > 0.9 ? 'DOWN' : p.gear < 0.1 ? 'UP' : 'MOVING']
    ];
    rows.forEach(function (row, idx) {
      ctx.fillStyle = '#8fc3e2'; ctx.font = '700 12px Trebuchet MS, sans-serif';
      ctx.fillText(row[0], rx + 16, 40 + idx * 26);
      ctx.fillStyle = row[0] === 'GEAR' && p.gear > 0.9 ? '#6ee6a0' : '#eaf5fc';
      ctx.font = '700 16px Trebuchet MS, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(row[1], rx + 164, 40 + idx * 26);
      ctx.textAlign = 'left';
    });
    // Throttle bar, bottom-left.
    ctx.fillStyle = 'rgba(10,24,38,0.62)';
    roundRect(ctx, 16, view.h - 74, 210, 58, 12); ctx.fill();
    ctx.fillStyle = '#8fc3e2'; ctx.font = '700 12px Trebuchet MS, sans-serif';
    ctx.fillText('THROTTLE  W / S', 30, view.h - 50);
    ctx.fillStyle = 'rgba(190,220,240,0.25)';
    roundRect(ctx, 30, view.h - 42, 182, 13, 6); ctx.fill();
    ctx.fillStyle = p.throttle > 0.85 ? '#ff9a3e' : '#ffc440';
    if (p.throttle > 0.01) { roundRect(ctx, 30, view.h - 42, 182 * p.throttle, 13, 6); ctx.fill(); }
    // Next-target arrow + distance.
    var tgt = g.ringIndex < W.RINGS.length ? W.RINGS[g.ringIndex] : { x: 0, y: 60, z: -80 };
    var dx = tgt.x - p.x, dz = tgt.z - p.z;
    var dist = Math.sqrt(dx * dx + dz * dz + (tgt.y - p.y) * (tgt.y - p.y));
    var bearing = Math.atan2(dx, dz);
    var rel = bearing - p.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    var ax = view.w / 2, ay = 92;
    ctx.save();
    ctx.translate(ax, ay); ctx.rotate(rel);
    ctx.beginPath();
    ctx.moveTo(0, -17); ctx.lineTo(11, 10); ctx.lineTo(0, 4); ctx.lineTo(-11, 10);
    ctx.closePath();
    ctx.fillStyle = '#ffc440'; ctx.fill();
    ctx.strokeStyle = 'rgba(60,40,0,0.6)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,24,38,0.55)';
    var dTxt = dist >= 1000 ? (dist / 1000).toFixed(2) + ' km' : Math.round(dist) + ' m';
    roundRect(ctx, ax - 44, ay + 18, 88, 22, 10); ctx.fill();
    ctx.fillStyle = '#ffe1a0'; ctx.font = '700 13px Trebuchet MS, sans-serif';
    ctx.fillText(dTxt, ax, ay + 33);
    // Warnings + centre message.
    if (g.state === 'fly') {
      var warn = null;
      if (p.speed < 58 && p.y > W.terrainHeight(p.x, p.z) + 12) warn = '⚠ STALL — nose down, add power';
      else if (p.y - W.terrainHeight(p.x, p.z) < 26 && p.vs < -7) warn = '⚠ TERRAIN — pull up';
      else if (g.ringIndex >= W.RINGS.length && p.gear < 0.9 && p.y < 130) warn = '⚠ GEAR — press G before landing';
      if (warn && Math.floor(g.time * 2.4) % 2 === 0) {
        ctx.font = '800 21px Trebuchet MS, sans-serif';
        var ww = ctx.measureText(warn).width + 36;
        ctx.fillStyle = 'rgba(150,30,20,0.82)';
        roundRect(ctx, view.w / 2 - ww / 2, view.h * 0.2, ww, 38, 12); ctx.fill();
        ctx.fillStyle = '#fff2e8';
        ctx.fillText(warn, view.w / 2, view.h * 0.2 + 26);
      }
    }
    if (g.message && g.time < g.messageUntil) {
      ctx.font = '800 30px Trebuchet MS, sans-serif';
      var mw = ctx.measureText(g.message).width + 48;
      ctx.fillStyle = 'rgba(10,24,38,0.66)';
      roundRect(ctx, view.w / 2 - mw / 2, view.h * 0.3, mw, 52, 14); ctx.fill();
      ctx.fillStyle = '#ffe1a0';
      ctx.fillText(g.message, view.w / 2, view.h * 0.3 + 36);
    }
    // Controls hint, bottom-right.
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(234,245,252,0.82)';
    ctx.font = '600 12.5px Trebuchet MS, sans-serif';
    ctx.fillText('←→ roll · ↑↓ pitch · W/S throttle · G gear · C camera · P pause · M mute', view.w - 16, view.h - 16);
  }

  function drawParticles(ctx, g, view, cam) {
    g.particles.forEach(function (pt) {
      var pr = project(cam, view, pt.x, pt.y, pt.z);
      if (!pr) return;
      var r = Math.max(1, pt.size * pr.scale);
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.beginPath(); ctx.arc(pr.x, pr.y, r, 0, Math.PI * 2);
      ctx.fillStyle = pt.color; ctx.fill();
      ctx.globalAlpha = 1;
    });
  }

  window.SkyRender = {
    draw: function (ctx, g, view) {
      var cam = makeCam(g, view);
      drawSky(ctx, g, view, cam);
      drawTerrain(ctx, g, view, cam);
      drawRunway(ctx, g, view, cam);
      drawProps(ctx, g, view, cam);
      drawRings(ctx, g, view, cam);
      drawParticles(ctx, g, view, cam);
      drawClouds(ctx, g, view, cam);
      drawPlane(ctx, g, view);
      if (g.state !== 'title') drawHUD(ctx, g, view);
    },
    roundRect: roundRect,
    fmtTime: fmtTime
  };
})();
