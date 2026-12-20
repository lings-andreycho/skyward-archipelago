// Skyward Archipelago — deterministic island world: terrain, runway, rings, props.
(function () {
  'use strict';

  // Island peaks: [x, z, height, radius]
  var ISLANDS = [
    [0, 0, 26, 620],          // home island (runway flattened into it)
    [-950, 700, 118, 560],
    [820, 980, 96, 520],
    [-420, 1750, 142, 640],
    [760, 2050, 122, 580],
    [-1250, 2350, 88, 480],
    [150, 2850, 158, 700],
    [1350, 3000, 104, 540],
    [-900, 3600, 126, 600],
    [420, 4050, 92, 500],
    [-1800, 900, 74, 460],
    [1900, 1400, 82, 500],
    [-2100, 3000, 96, 560],
    [2100, 3900, 88, 520],
    [0, 4900, 110, 640],
    [-1500, -900, 68, 440],
    [1600, -700, 76, 470],
    [300, -1500, 58, 420]
  ];

  function noise(x, z) {
    return Math.sin(x * 0.011 + z * 0.007) * 3.2
      + Math.sin(x * 0.0031 - z * 0.0047) * 6.5
      + Math.cos((x + z) * 0.0019) * 5.0
      + Math.sin(x * 0.045) * Math.cos(z * 0.038) * 1.1;
  }

  function smoothstep(a, b, v) {
    var t = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  // Runway: along +z at x=0, z in [-260, 260], deck height 7.
  var RUNWAY = { x: 0, zMin: -260, zMax: 260, halfWidth: 17, deck: 7 };

  function terrainHeight(x, z) {
    var h = -14; // seabed
    for (var i = 0; i < ISLANDS.length; i++) {
      var isl = ISLANDS[i];
      var dx = x - isl[0], dz = z - isl[1];
      var d2 = (dx * dx + dz * dz) / (isl[3] * isl[3]);
      if (d2 < 4) h += isl[2] * Math.exp(-d2 * 1.55);
    }
    h += noise(x, z) * smoothstep(-6, 26, h);
    // Flatten the home field around the runway.
    var fx = 1 - smoothstep(60, 300, Math.abs(x - RUNWAY.x));
    var fz = 1 - smoothstep(330, 620, Math.abs(z));
    var flat = fx * fz;
    if (flat > 0) h = h * (1 - flat) + RUNWAY.deck * flat;
    return h;
  }

  function onRunway(x, z, margin) {
    var m = margin || 0;
    return Math.abs(x - RUNWAY.x) <= RUNWAY.halfWidth + m &&
      z >= RUNWAY.zMin - m && z <= RUNWAY.zMax + m;
  }

  // Ring course: a grand tour of the archipelago, then home to land.
  // heading = direction of travel through the ring (radians, 0 = north/+z).
  var RINGS = [
    { x: 0,    y: 120, z: 780,  heading: 0.0,  label: 'Harbour Gate' },
    { x: -520, y: 165, z: 1350, heading: -0.65, label: 'Ember Saddle' },
    { x: -180, y: 215, z: 2050, heading: 0.45, label: 'Cloud Stair' },
    { x: 560,  y: 180, z: 2550, heading: 0.8,  label: 'Tide Arch' },
    { x: 180,  y: 255, z: 3300, heading: -0.5, label: 'Summit Halo' },
    { x: -620, y: 195, z: 3850, heading: -0.85, label: 'Mistral Bend' },
    { x: -240, y: 150, z: 3050, heading: 2.75, label: 'Homeward Turn' },
    { x: 60,   y: 105, z: 1500, heading: 3.05, label: 'Final Approach' }
  ];
  var RING_RADIUS = 30;

  // Deterministic props: lighthouse, harbour houses, pine clusters, boats.
  function hash(n) { var s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }
  var TREES = [];
  for (var t = 0; t < 900; t++) {
    var tx = (hash(t * 3 + 1) - 0.5) * 5200;
    var tz = hash(t * 3 + 2) * 5600 - 900;
    var th = terrainHeight(tx, tz);
    if (th > 9 && th < 62 && !onRunway(tx, tz, 55)) {
      TREES.push({ x: tx, z: tz, y: th, s: 0.7 + hash(t * 7) * 0.9 });
    }
  }
  var HOUSES = [];
  for (var hh = 0; hh < 46; hh++) {
    var hx = 90 + hash(hh * 5 + 1) * 260;
    var hz = -240 + hash(hh * 5 + 2) * 520;
    if (hh % 2) hx = -hx;
    HOUSES.push({ x: hx, z: hz, y: terrainHeight(hx, hz), hue: hash(hh * 9) });
  }
  var BOATS = [
    { x: -330, z: 420, heading: 0.6 }, { x: 430, z: 1150, heading: -0.9 },
    { x: -700, z: 1900, heading: 2.4 }, { x: 900, z: 2700, heading: 1.8 },
    { x: -260, z: -620, heading: 0.2 }, { x: 620, z: -380, heading: -2.2 }
  ];
  var CLOUDS = [];
  for (var c = 0; c < 70; c++) {
    CLOUDS.push({
      x: (hash(c * 11 + 1) - 0.5) * 7000,
      y: 300 + hash(c * 11 + 2) * 190,
      z: hash(c * 11 + 3) * 6500 - 1200,
      s: 90 + hash(c * 11 + 4) * 190
    });
  }

  window.SkyWorld = {
    ISLANDS: ISLANDS, RUNWAY: RUNWAY, RINGS: RINGS, RING_RADIUS: RING_RADIUS,
    TREES: TREES, HOUSES: HOUSES, BOATS: BOATS, CLOUDS: CLOUDS,
    terrainHeight: terrainHeight, onRunway: onRunway, hash: hash
  };
})();
