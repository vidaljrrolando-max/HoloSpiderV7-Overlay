(() => {
  "use strict";

  if (window.__CYBER_SPYDER_HOLO_LOADED__) return;
  window.__CYBER_SPYDER_HOLO_LOADED__ = true;

  const HUD_POS_KEY = "cyber_holo_hud_pos_v8";
  const WARNING_COOLDOWN_MS = 8500;
  const FOOT_MIN_SEPARATION = 40;
  const OVERDRIVE_THRESHOLD = 5;
  const OVERDRIVE_DURATION_MS = 8500;

  const EARTH_IDS = ["EARTH-42", "EARTH-1610B", "EARTH-65", "EARTH-928", "EARTH-50101", "EARTH-138"];
  const ANOMALY_TAGS = [
    "ANOMALY DETECTED",
    "SUSPICIOUS PREY",
    "CANON BREACH RISK",
    "UNAUTHORIZED DATA",
    "DIMENSIONAL GLITCH"
  ];
  const SUSPICIOUS_RE = /(error|warn|alert|hack|bug|password|token|secret|login|auth|delete|danger|admin|glitch|spider|anon|suspicious|virus|risk|breach|fail|key|root)/i;
  const GLITCH_GLYPHS = "#%@$&*01!?/\\[]{}";

  const SKIN_PALETTES = {
    LYLA: {
      edge: "#38bdf8",
      mid: "#bae6fd",
      accent: "#f59e0b",
      hull: "rgba(14, 116, 144, 0.26)",
      dark: "rgba(8, 20, 40, 0.52)",
      scan: "rgba(56, 189, 248, 0.34)",
      coneRgb: "56, 189, 248",
      coneAltRgb: "245, 158, 11"
    },
    SPIDER2099: {
      edge: "#ff1e56",
      mid: "#60a5fa",
      accent: "#38bdf8",
      hull: "rgba(153, 27, 27, 0.28)",
      dark: "rgba(15, 23, 42, 0.56)",
      scan: "rgba(255, 30, 86, 0.34)",
      coneRgb: "255, 30, 86",
      coneAltRgb: "56, 189, 248"
    },
    SYMBIOTE: {
      edge: "#a855f7",
      mid: "#4ade80",
      accent: "#22c55e",
      hull: "rgba(88, 28, 135, 0.30)",
      dark: "rgba(10, 10, 20, 0.62)",
      scan: "rgba(168, 85, 247, 0.34)",
      coneRgb: "168, 85, 247",
      coneAltRgb: "74, 222, 128"
    },
    OVERLORD: {
      edge: "#f59e0b",
      mid: "#fef08a",
      accent: "#ffffff",
      hull: "rgba(180, 83, 9, 0.28)",
      dark: "rgba(45, 25, 8, 0.55)",
      scan: "rgba(254, 240, 138, 0.36)",
      coneRgb: "245, 158, 11",
      coneAltRgb: "254, 240, 138"
    },
    GHOST: {
      edge: "#e2e8f0",
      mid: "#ffffff",
      accent: "#38bdf8",
      hull: "rgba(148, 163, 184, 0.14)",
      dark: "rgba(15, 23, 42, 0.35)",
      scan: "rgba(226, 232, 240, 0.28)",
      coneRgb: "226, 232, 240",
      coneAltRgb: "56, 189, 248"
    }
  };

  const androidCfg = {
    skin: "LYLA",
    scale: 0.90,
    opacity: 0.95,
    aggression: 1,
    sound: true,
    haptics: true
  };

  let realScreenTargets = [];
  let isPaused = false;

  // =========================================================================
  // WEB AUDIO CYBER SYNTH & ANDROID HAPTICS
  // =========================================================================
  let audioCtx = null;
  function getAudioCtx() {
    if (!androidCfg.sound || isPaused) return null;
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
      }
      if (audioCtx && audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    } catch {
      return null;
    }
  }

  function playSynthTone(f1, f2, durSec, type, vol) {
    const ac = getAudioCtx();
    if (!ac) return;
    try {
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f1, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, f2), now + durSec);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durSec);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + durSec + 0.01);
    } catch {}
  }

  const sfx = {
    step: () => playSynthTone(820, 260, 0.025, "triangle", 0.02),
    laser: () => playSynthTone(1150, 220, 0.09, "sawtooth", 0.045),
    glitch: () => playSynthTone(1420, 380, 0.05, "square", 0.025),
    warning: () => {
      playSynthTone(880, 1280, 0.07, "square", 0.035);
      setTimeout(() => playSynthTone(1180, 740, 0.08, "square", 0.035), 85);
    },
    slam: (heavy) => playSynthTone(heavy ? 140 : 170, 36, heavy ? 0.22 : 0.14, "triangle", heavy ? 0.12 : 0.07),
    overdrive: () => {
      playSynthTone(320, 640, 0.12, "sawtooth", 0.05);
      setTimeout(() => playSynthTone(640, 1080, 0.16, "sawtooth", 0.06), 100);
    }
  };

  function vibrateMs(ms) {
    if (!androidCfg.haptics || isPaused) return;
    try {
      window.AndroidBridge?.vibrate?.(ms);
    } catch {}
  }

  // =========================================================================
  // DOM OVERLAY SETUP
  // =========================================================================
  const scanlines = document.createElement("div");
  scanlines.id = "cyber-crt-scanlines";

  const hudBox = document.createElement("div");
  hudBox.id = "cyber-hud-box";
  hudBox.innerHTML = `
    <div id="cyber-hud-header" title="Drag to move HUD">
      <span class="cyber-hud-title"><span class="cyber-hud-grip">⠿</span> LYLA // APEX_SPYDER v8.1</span>
      <div class="cyber-hud-actions">
        <button id="cyber-btn-hunt" class="cyber-hud-btn" type="button">POUNCE</button>
        <button id="cyber-btn-fire" class="cyber-hud-btn" type="button">FIRE</button>
        <button id="cyber-btn-glitch" class="cyber-hud-btn" type="button">GLITCH</button>
        <button id="cyber-hud-toggle" class="cyber-hud-btn" type="button">HIDE</button>
      </div>
    </div>
    <div id="cyber-mecha-telemetry">
      <div class="cyber-mecha-row">
        <span id="cyber-mecha-label">MODE: APEX_HUNT // DRONE: ON</span>
        <span id="cyber-mecha-timer">EATEN: 0/5 // WPN: 100%</span>
      </div>
      <div class="cyber-mecha-track"><div id="cyber-mecha-fill"></div></div>
    </div>
    <div id="cyber-hud-logs"></div>
  `;

  const canvas = document.createElement("canvas");
  canvas.id = "cyber-spider-canvas";

  document.body.append(scanlines, hudBox, canvas);

  const ctx = canvas.getContext("2d");
  const hudHeader = document.getElementById("cyber-hud-header");
  const logsEl = document.getElementById("cyber-hud-logs");
  const huntBtn = document.getElementById("cyber-btn-hunt");
  const fireBtn = document.getElementById("cyber-btn-fire");
  const glitchBtn = document.getElementById("cyber-btn-glitch");
  const toggleHudBtn = document.getElementById("cyber-hud-toggle");
  const mechaLabelEl = document.getElementById("cyber-mecha-label");
  const mechaTimerEl = document.getElementById("cyber-mecha-timer");
  const mechaFillEl = document.getElementById("cyber-mecha-fill");

  let W = window.innerWidth;
  let H = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let hudEnabled = true;

  const infectedWords = new Map();
  const infectedUiBoxes = new Map();
  const textNodeIds = new WeakMap();
  let nextTextNodeId = 1;

  function getTextNodeId(node) {
    let id = textNodeIds.get(node);
    if (!id) {
      id = nextTextNodeId++;
      textNodeIds.set(node, id);
    }
    return id;
  }

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const damp = (a, b, lambda, dtSec) => lerp(a, b, 1 - Math.exp(-lambda * dtSec));
  const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);

  function angleDiff(a, b) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function localToWorld(lx, ly, sx, sy, ang, sc = 1) {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const rx = lx * sc;
    const ry = ly * sc;
    return { x: sx + rx * c - ry * s, y: sy + rx * s + ry * c };
  }

  function corruptText(str) {
    if (!str) return "ERR_42";
    const arr = str.split("");
    const flips = Math.min(3, Math.max(1, Math.floor(arr.length * 0.25)));
    for (let i = 0; i < flips; i++) {
      const idx = Math.floor(Math.random() * arr.length);
      if (arr[idx] !== " ") {
        arr[idx] = GLITCH_GLYPHS[Math.floor(Math.random() * GLITCH_GLYPHS.length)];
      }
    }
    return arr.join("");
  }

  function clampHudPosition(left, top) {
    const rect = hudBox.getBoundingClientRect();
    const boxW = rect.width || 325;
    const boxH = rect.height || 150;
    return {
      left: clamp(left, 6, Math.max(6, W - boxW - 6)),
      top: clamp(top, 6, Math.max(6, H - boxH - 6))
    };
  }

  function applyHudPosition(left, top, save = false) {
    const pos = clampHudPosition(left, top);
    hudBox.style.left = `${Math.round(pos.left)}px`;
    hudBox.style.top = `${Math.round(pos.top)}px`;
    hudBox.style.bottom = "auto";
    hudBox.style.right = "auto";
    if (save) {
      try { localStorage.setItem(HUD_POS_KEY, JSON.stringify(pos)); } catch {}
    }
  }

  function restoreHudPosition() {
    try {
      const saved = JSON.parse(localStorage.getItem(HUD_POS_KEY) || "null");
      if (saved && typeof saved.left === "number" && typeof saved.top === "number") {
        applyHudPosition(saved.left, saved.top, false);
      }
    } catch {}
  }

  function resizeCanvas() {
    W = window.innerWidth;
    H = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (hudEnabled && hudBox.style.top && hudBox.style.top !== "auto") {
      const rect = hudBox.getBoundingClientRect();
      applyHudPosition(rect.left, rect.top, false);
    }
  }

  resizeCanvas();
  restoreHudPosition();
  window.addEventListener("resize", resizeCanvas);

  let dragState = null;
  hudHeader.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target.closest(".cyber-hud-btn")) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = hudBox.getBoundingClientRect();
    dragState = {
      pointerId: e.pointerId,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top
    };
    hudBox.classList.add("cyber-hud-dragging");
    try { hudHeader.setPointerCapture?.(e.pointerId); } catch {}
  });

  window.addEventListener("pointermove", (e) => {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    applyHudPosition(e.clientX - dragState.offsetX, e.clientY - dragState.offsetY, false);
  });

  function endHudDrag(e) {
    if (!dragState || (e.pointerId !== undefined && e.pointerId !== dragState.pointerId)) return;
    const rect = hudBox.getBoundingClientRect();
    applyHudPosition(rect.left, rect.top, true);
    hudBox.classList.remove("cyber-hud-dragging");
    dragState = null;
  }

  window.addEventListener("pointerup", endHudDrag);
  window.addEventListener("pointercancel", endHudDrag);

  const logLines = [
    "[APEX v8.1] GLITCH OVERHAUL ONLINE",
    "[SYSTEMS] RGB DESYNC + FOOT-GRIP BOX GLITCH ACTIVE",
    "[MODE] REAL UI TARGETS + NOTCH CLIMB READY"
  ];

  function pushLog(msg) {
    const ts = new Date().toTimeString().slice(0, 8);
    logLines.push(`[${ts}] ${msg}`);
    if (logLines.length > 5) logLines.shift();
    logsEl.textContent = logLines.join("\n");
  }
  logsEl.textContent = logLines.join("\n");

  function unwrapWordWrapper(span) {
    const entry = infectedWords.get(span);
    if (entry?.timeoutId) clearTimeout(entry.timeoutId);
    infectedWords.delete(span);
    try {
      if (!span?.isConnected) return;
      const parent = span.parentNode;
      if (!parent) return;
      while (span.firstChild) parent.insertBefore(span.firstChild, span);
      parent.removeChild(span);
      parent.normalize();
    } catch {}
  }

  toggleHudBtn.addEventListener("click", () => {
    document.body.classList.add("android-hud-hidden");
  });

  // =========================================================================
  // FX, WEAPONS & v8.1 APEX SKILL STATES
  // =========================================================================
  const mouse = {
    clientX: W * 0.5,
    clientY: H * 0.4,
    docX: W * 0.5,
    docY: H * 0.4,
    speed: 0,
    lastMove: performance.now()
  };

  let wordTarget = null;
  const stepRipples = [];
  const slamWaves = [];
  const portalShards = [];
  const holoVoxels = [];
  const devourParticles = [];
  const comicPops = [];
  const glitchRifts = [];
  const mechaTracers = [];
  const mechaMissiles = [];
  const mechaRailBeams = [];
  let glitchBurst = 0.42;

  const eyeScanner = {
    range: 350,
    halfCone: 0.48,
    sweepOffset: 0,
    sweepPhase: 0,
    scanWave: 0,
    nextSampleAt: performance.now() + 800,
    lastWarningTriggeredAt: -WARNING_COOLDOWN_MS,
    warningBlend: 0,
    warningUntil: 0,
    lockedTarget: null
  };

  const weapons = {
    turretAngle: 0,
    turretRecoil: 0,
    barrelSpin: 0,
    mandibleCharge: 0,
    mandibleSnap: 0,
    weaponEnergy: 100,
    nextAutoSalvoAt: 0
  };

  const apex = {
    eatenCount: 0,
    overdriveUntil: 0,
    stealthUntil: 0,
    crouchAmount: 0,
    leapArcHeight: 0,
    leapData: null,
    pendingPrey: null,
    devourUntil: 0,
    lastPounceAt: 0
  };

  const drone = {
    x: W * 0.5 + 48,
    y: H * 0.4 - 44,
    orbitPhase: 0,
    angle: 0,
    scanBeamTo: null,
    nextPingAt: performance.now() + 1700
  };

  function getSkin() {
    return SKIN_PALETTES[androidCfg.skin] || SKIN_PALETTES.LYLA;
  }

  function isOverdriveActive(now = performance.now()) {
    return now < apex.overdriveUntil;
  }

  function isStealthActive(now = performance.now()) {
    return now < apex.stealthUntil;
  }

  function spawnHoloVoxel(docX, docY, count = 2) {
    const sk = getSkin();
    const colors = eyeScanner.warningBlend > 0.45
      ? ["#ff1e56", "#ff7b00", "#ffd166", "#ffffff"]
      : (isOverdriveActive()
        ? ["#f59e0b", "#fef08a", "#ff1e56", sk.edge]
        : [sk.edge, sk.mid, sk.accent, "#ffffff"]);
    for (let i = 0; i < count; i++) {
      holoVoxels.push({
        x: docX + (Math.random() - 0.5) * 42,
        y: docY + (Math.random() - 0.5) * 30,
        vx: (Math.random() - 0.5) * 34,
        vy: -18 - Math.random() * 34,
        size: 2.2 + Math.random() * 3.4,
        alpha: 0.92,
        color: colors[Math.floor(Math.random() * colors.length)]
      });
    }
    if (holoVoxels.length > 90) holoVoxels.splice(0, holoVoxels.length - 90);
  }

  function spawnDevourStream(fromX, fromY, count = 16) {
    const sk = getSkin();
    const colors = [sk.edge, "#fef08a", sk.accent, "#ff1e56", "#ffffff"];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 95;
      devourParticles.push({
        x: fromX + (Math.random() - 0.5) * 26,
        y: fromY + (Math.random() - 0.5) * 16,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 20,
        size: 2.5 + Math.random() * 3.5,
        alpha: 1.0,
        color: colors[Math.floor(Math.random() * colors.length)]
      });
    }
    if (devourParticles.length > 80) devourParticles.splice(0, devourParticles.length - 80);
  }

  function spawnComicPop(docX, docY, text, color) {
    comicPops.push({
      x: clamp(docX + (Math.random() - 0.5) * 16, 40, W - 95),
      y: clamp(docY - 22, 36, H - 30),
      vy: -26,
      text,
      color: color || getSkin().edge,
      rot: (Math.random() - 0.5) * 0.25,
      alpha: 1.0,
      scale: 0.72
    });
    if (comicPops.length > 9) comicPops.shift();
  }

  function spawnGlitchRifts(docX, docY, count = 6) {
    const sk = getSkin();
    for (let i = 0; i < count; i++) {
      glitchRifts.push({
        x: docX + (Math.random() - 0.5) * 190,
        y: docY + (Math.random() - 0.5) * 140,
        w: 24 + Math.random() * 88,
        h: 2 + Math.random() * 7,
        alpha: 0.9,
        color: eyeScanner.warningBlend > 0.45
          ? (Math.random() < 0.65 ? "#ff1e56" : "#ff7b00")
          : (Math.random() < 0.5 ? sk.edge : (Math.random() < 0.5 ? "#ff1e56" : sk.accent))
      });
    }
    if (glitchRifts.length > 34) glitchRifts.splice(0, glitchRifts.length - 34);
  }

  function spawnShards(docX, docY, count = 8) {
    const sk = getSkin();
    const palette = eyeScanner.warningBlend > 0.45
      ? ["#ff1e56", "#ff7b00", "#ffd166", "#ff003c"]
      : [sk.edge, sk.mid, sk.accent, "#ff1e56"];
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.7;
      const radius = 12 + Math.random() * 36;
      portalShards.push({
        x: docX + Math.cos(ang) * radius,
        y: docY + Math.sin(ang) * radius,
        vx: Math.cos(ang) * (15 + Math.random() * 24),
        vy: Math.sin(ang) * (15 + Math.random() * 24) - 12,
        size: 7 + Math.random() * 10,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 2.5,
        color: palette[Math.floor(Math.random() * palette.length)],
        alpha: 0.92
      });
    }
    if (portalShards.length > 44) portalShards.splice(0, portalShards.length - 44);
  }

  // =========================================================================
  // REAL UI BOX & WORD GLITCH INFECTION
  // =========================================================================
  function triggerUiBoxGlitch(target, mode = "GLITCH") {
    if (!target) return;
    const w = Math.max(36, target.w || target.docRect?.width || 56);
    const h = Math.max(20, target.h || target.docRect?.height || 26);
    const x = target.x ?? target.docX;
    const y = target.y ?? target.docY;
    const label = (target.label || "UI_BOX").slice(0, 18);
    const key = `${Math.round(x / 8)}:${Math.round(y / 8)}:${label}`;

    if (infectedUiBoxes.size >= 16 && !infectedUiBoxes.has(key)) {
      const oldest = infectedUiBoxes.keys().next().value;
      if (oldest) infectedUiBoxes.delete(oldest);
    }

    infectedUiBoxes.set(key, {
      x,
      y,
      w,
      h,
      label,
      mode,
      startedAt: performance.now(),
      duration: mode === "DEVOUR" ? 1750 : 1450
    });

    spawnGlitchRifts(x, y, mode === "DEVOUR" ? 5 : 2);
    spawnHoloVoxel(x, y, mode === "DEVOUR" ? 10 : 4);
    glitchBurst = Math.max(glitchBurst, mode === "DEVOUR" ? 1.35 : 0.72);
  }

  function findRealTargetNear(x, y, maxDist = 42) {
    let best = null;
    let bestD = maxDist;
    for (const t of realScreenTargets) {
      const hw = (t.w || 40) * 0.5;
      const hh = (t.h || 20) * 0.5;
      const cx = clamp(x, t.x - hw, t.x + hw);
      const cy = clamp(y, t.y - hh, t.y + hh);
      const d = dist(x, y, cx, cy);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    return best;
  }

  function getWordInfoAtView(vx, vy) {
    if (vx < 0 || vx > W || vy < 0 || vy > H) return null;

    let range = null;
    if (document.caretRangeFromPoint) {
      range = document.caretRangeFromPoint(vx, vy);
    } else if (document.caretPositionFromPoint) {
      const pos = document.caretPositionFromPoint(vx, vy);
      if (pos) {
        range = document.createRange();
        range.setStart(pos.offsetNode, pos.offset);
        range.setEnd(pos.offsetNode, pos.offset);
      }
    }

    if (!range?.startContainer || range.startContainer.nodeType !== Node.TEXT_NODE) return null;
    const parentEl = range.startContainer.parentElement;
    if (parentEl?.closest("#cyber-hud-box, script, style, noscript, svg")) return null;

    const text = range.startContainer.textContent || "";
    let start = range.startOffset;
    let end = range.startOffset;
    while (start > 0 && /\S/.test(text[start - 1])) start--;
    while (end < text.length && /\S/.test(text[end])) end++;

    const word = text.slice(start, end).trim();
    if (!word) return null;

    const wordRange = document.createRange();
    wordRange.setStart(range.startContainer, start);
    wordRange.setEnd(range.startContainer, end);
    const rect = wordRange.getBoundingClientRect();
    if (rect.width <= 2 || rect.height <= 2) return null;

    const docX = rect.left + rect.width * 0.5;
    const docY = rect.top + rect.height * 0.5;
    const nodeId = getTextNodeId(range.startContainer);

    return {
      range: wordRange,
      wordKey: `${nodeId}:${start}:${end}`,
      docX,
      docY,
      gripDocX: docX,
      gripDocY: docY,
      docRect: { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height },
      label: word.slice(0, 16),
      fullWord: word,
      isSuspicious: SUSPICIOUS_RE.test(word),
      earthId: EARTH_IDS[Math.floor(Math.random() * EARTH_IDS.length)],
      isRealUiTarget: false
    };
  }

  function convertRealTargetToPrey(t) {
    const w = Math.max(28, t.w || 48);
    const h = Math.max(20, t.h || 24);
    const label = (t.label || "UI_NODE").slice(0, 18);
    return {
      range: null,
      wordKey: `ui:${t.x}:${t.y}:${label}`,
      docX: t.x,
      docY: t.y,
      gripDocX: t.x,
      gripDocY: t.y,
      docRect: {
        left: t.x - w * 0.5,
        top: t.y - h * 0.5,
        right: t.x + w * 0.5,
        bottom: t.y + h * 0.5,
        width: w,
        height: h
      },
      label,
      fullWord: label,
      isSuspicious: SUSPICIOUS_RE.test(label) || Math.random() < 0.58,
      earthId: EARTH_IDS[Math.floor(Math.random() * EARTH_IDS.length)],
      isRealUiTarget: true,
      rawUiTarget: t
    };
  }

  function findRandomVisibleWord(minDist = 60, maxDist = 900) {
    if (realScreenTargets.length > 0) {
      const candidates = realScreenTargets.filter((t) => {
        const d = dist(spider.x, spider.y, t.x, t.y);
        return d >= minDist && d <= maxDist;
      });
      if (candidates.length > 0) {
        return convertRealTargetToPrey(candidates[Math.floor(Math.random() * candidates.length)]);
      }
      return convertRealTargetToPrey(realScreenTargets[Math.floor(Math.random() * realScreenTargets.length)]);
    }

    const nodes = document.querySelectorAll(".holo-prey-node");
    const list = [];
    nodes.forEach((el) => {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width * 0.5;
      const cy = r.top + r.height * 0.5;
      const d = dist(spider.x, spider.y, cx, cy);
      if (d >= minDist && d <= maxDist) {
        const info = getWordInfoAtView(cx, cy);
        if (info) list.push(info);
      }
    });
    if (list.length > 0) return list[Math.floor(Math.random() * list.length)];

    const rx = 50 + Math.random() * Math.max(40, W - 100);
    const ry = 80 + Math.random() * Math.max(40, H - 160);
    return convertRealTargetToPrey({ x: rx, y: ry, w: 58, h: 26, label: "CYBER_NODE" });
  }

  function isSpotOccupiedByOtherLeg(wordKey, x, y, myLegIndex) {
    const minSep = FOOT_MIN_SEPARATION * androidCfg.scale;
    for (let j = 0; j < spider.legs.length; j++) {
      if (j === myLegIndex) continue;
      const other = spider.legs[j];
      if (wordKey && other.occupiedWordKey && other.occupiedWordKey === wordKey) return true;
      if (dist(x, y, other.footX, other.footY) < minSep) return true;
      if (other.stepping && dist(x, y, other.targetX, other.targetY) < minSep) return true;
    }
    return false;
  }

  function infectWordAtDoc(docX, docY) {
    if (!hudEnabled) return null;

    // 1. Check real Android Accessibility UI boxes/words first!
    const realHit = findRealTargetNear(docX, docY, 38);
    if (realHit) {
      triggerUiBoxGlitch(realHit, "GLITCH");
      return realHit.label;
    }

    // 2. Fallback to decoy DOM nodes
    const info = getWordInfoAtView(docX, docY);
    if (!info?.range) return null;
    triggerUiBoxGlitch({ x: info.docX, y: info.docY, w: info.docRect.width + 12, h: info.docRect.height + 8, label: info.label }, "GLITCH");

    const parentEl = info.range.startContainer?.parentElement;
    if (!parentEl || parentEl.closest("#cyber-hud-box, .cyber-devoured-word")) return info.label;

    const existing = parentEl.closest(".cyber-glitched-word");
    if (existing) {
      const entry = infectedWords.get(existing);
      if (entry?.timeoutId) clearTimeout(entry.timeoutId);
      existing.classList.remove("cyber-glitched-active");
      void existing.offsetWidth;
      existing.classList.add("cyber-glitched-active");
      infectedWords.set(existing, { timeoutId: setTimeout(() => unwrapWordWrapper(existing), 1550) });
      return info.label;
    }

    if (infectedWords.size >= 14) {
      const oldest = infectedWords.keys().next().value;
      if (oldest) unwrapWordWrapper(oldest);
    }

    const span = document.createElement("span");
    span.className = "cyber-glitched-word cyber-glitched-active";
    span.dataset.text = info.fullWord || info.label;
    span.style.setProperty("--cyber-scale", "1.38");
    span.style.setProperty("--cyber-skew", "-10deg");
    try { info.range.surroundContents(span); } catch { return info.label; }
    infectedWords.set(span, { timeoutId: setTimeout(() => unwrapWordWrapper(span), 1550) });
    return info.label;
  }

  function devourWordAtDoc(docX, docY, preyObj = null) {
    if (!hudEnabled) return null;
    spawnDevourStream(docX, docY, 20);

    const realHit = preyObj?.rawUiTarget || findRealTargetNear(docX, docY, 48);
    if (realHit) {
      triggerUiBoxGlitch(realHit, "DEVOUR");
      return { label: realHit.label };
    }

    triggerUiBoxGlitch({
      x: docX,
      y: docY,
      w: preyObj?.docRect?.width || 62,
      h: preyObj?.docRect?.height || 26,
      label: preyObj?.label || "DATA_NODE"
    }, "DEVOUR");

    const info = getWordInfoAtView(docX, docY);
    if (!info?.range) return null;
    const parentEl = info.range.startContainer?.parentElement;
    if (!parentEl || parentEl.closest("#cyber-hud-box")) return info;

    const existing = parentEl.closest(".cyber-glitched-word, .cyber-devoured-word");
    if (existing) unwrapWordWrapper(existing);

    const freshInfo = getWordInfoAtView(docX, docY);
    if (!freshInfo?.range) return info;

    const span = document.createElement("span");
    span.className = "cyber-devoured-word";
    try { freshInfo.range.surroundContents(span); } catch { return freshInfo; }
    infectedWords.set(span, { timeoutId: setTimeout(() => unwrapWordWrapper(span), 1480) });
    return freshInfo;
  }

  function refreshTargetRect() {
    if (!wordTarget) return false;
    if (wordTarget.isRealUiTarget || !wordTarget.range) return true;
    try {
      const rect = wordTarget.range.getBoundingClientRect();
      if (!rect || rect.width < 1 || rect.height < 1) return false;
      wordTarget.docRect = { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height };
      wordTarget.docX = rect.left + rect.width * 0.5;
      wordTarget.docY = rect.top + rect.height * 0.5;
      return true;
    } catch {
      return false;
    }
  }

  // =========================================================================
  // EYE / LIDAR SCANNER
  // =========================================================================
  function triggerSpiderVerseWarning(targetInfo, now, force = false) {
    if (!force && now - eyeScanner.lastWarningTriggeredAt < WARNING_COOLDOWN_MS) return false;

    eyeScanner.lastWarningTriggeredAt = now;
    eyeScanner.warningUntil = now + 2600;
    const tag = ANOMALY_TAGS[Math.floor(Math.random() * ANOMALY_TAGS.length)];
    eyeScanner.lockedTarget = {
      ...targetInfo,
      width: Math.max(44, (targetInfo.docRect?.width || 44) + 12),
      height: Math.max(24, (targetInfo.docRect?.height || 24) + 10),
      tag,
      isAnomaly: true,
      expiresAt: eyeScanner.warningUntil
    };

    glitchBurst = Math.max(glitchBurst, 1.85);
    triggerUiBoxGlitch(targetInfo.rawUiTarget || { x: targetInfo.docX, y: targetInfo.docY, w: targetInfo.docRect?.width || 56, h: targetInfo.docRect?.height || 26, label: targetInfo.label }, "GLITCH");
    spawnGlitchRifts(targetInfo.docX, targetInfo.docY, 8);
    spawnShards(targetInfo.docX, targetInfo.docY, 10);
    spawnHoloVoxel(targetInfo.docX, targetInfo.docY, 12);
    spawnComicPop(targetInfo.docX, targetInfo.docY - 10, "PREY LOCK!", "#ff1e56");
    sfx.warning();
    vibrateMs(32);
    pushLog(`SCAN [${tag}] "${targetInfo.label}"`);

    initiateRandomPounceAttack(targetInfo, "RANDOM");
    return true;
  }

  function sampleEyeScanner(now) {
    const picked = findRandomVisibleWord(55, eyeScanner.range + 120);
    if (!picked) return;
    if (dist(spider.x, spider.y, picked.docX, picked.docY) > eyeScanner.range + 90) return;

    const canWarn = (now - eyeScanner.lastWarningTriggeredAt) >= WARNING_COOLDOWN_MS;
    if (picked.isSuspicious) {
      if (canWarn) {
        triggerSpiderVerseWarning(picked, now, false);
      } else if (now - apex.lastPounceAt > (isOverdriveActive(now) ? 2000 : 3400)) {
        initiateRandomPounceAttack(picked, "RANDOM");
      }
    } else {
      eyeScanner.lockedTarget = {
        ...picked,
        width: Math.max(40, picked.docRect.width + 10),
        height: Math.max(22, picked.docRect.height + 8),
        tag: "UI_SCAN",
        isAnomaly: false,
        expiresAt: now + 1000
      };
      triggerUiBoxGlitch(picked.rawUiTarget || { x: picked.docX, y: picked.docY, w: picked.docRect.width, h: picked.docRect.height, label: picked.label }, "GLITCH");
    }
  }

  // =========================================================================
  // TOUCH / BUTTON LISTENERS
  // =========================================================================
  window.addEventListener("pointermove", (e) => {
    mouse.speed = Math.hypot(e.clientX - mouse.docX, e.clientY - mouse.docY);
    mouse.clientX = e.clientX;
    mouse.clientY = e.clientY;
    mouse.docX = e.clientX;
    mouse.docY = e.clientY;
    mouse.lastMove = performance.now();
  }, { passive: true });

  window.addEventListener("pointerdown", (e) => {
    if (!hudEnabled || e.target.closest("#cyber-hud-box")) return;
    const realHit = findRealTargetNear(e.clientX, e.clientY, 45);
    const info = realHit ? convertRealTargetToPrey(realHit) : getWordInfoAtView(e.clientX, e.clientY);
    if (info) {
      initiateRandomPounceAttack(info, "RANDOM");
    } else {
      initiateRandomPounceAttack(convertRealTargetToPrey({ x: e.clientX, y: e.clientY, w: 48, h: 24, label: "TAP_LOCK" }), "RANDOM");
    }
  }, true);

  huntBtn.addEventListener("click", () => {
    if (!hudEnabled) return;
    const target = findRandomVisibleWord(65, 950);
    initiateRandomPounceAttack(target, "RANDOM");
  });

  fireBtn.addEventListener("click", () => {
    if (!hudEnabled) return;
    const now = performance.now();
    const tx = eyeScanner.lockedTarget?.docX || wordTarget?.docX || W * 0.5;
    const ty = eyeScanner.lockedTarget?.docY || wordTarget?.docY || H * 0.4;
    fireMechaWeapons(tx, ty, now, true);
    pushLog("WEAPONS: Full Mecha Salvo!");
  });

  glitchBtn.addEventListener("click", () => {
    const now = performance.now();
    eyeScanner.lastWarningTriggeredAt = now;
    eyeScanner.warningUntil = now + 2400;
    glitchBurst = 2.2;
    spawnShards(spider.x, spider.y, 14);
    spawnGlitchRifts(spider.x, spider.y, 12);
    spawnHoloVoxel(spider.x, spider.y, 16);
    spawnComicPop(spider.x, spider.y, "DESYNC!", "#ff1e56");
    for (const leg of spider.legs) {
      infectWordAtDoc(leg.footX, leg.footY);
    }
    sfx.warning();
    vibrateMs(50);
    pushLog("ALERT: FULL HOLOGRAM DESYNC!");
  });

  // =========================================================================
  // MK-VIII LONG-LEG RIG (TRUE REAL-UI FOOT GRIP + DYNAMIC SCALE)
  // =========================================================================
  const spider = {
    x: W * 0.5,
    y: H * 0.44,
    vx: 0,
    vy: 0,
    angle: 0.15,
    hoverPhase: 0,
    ringAngle: 0,
    scanOffset: 0,
    flickerAlpha: 0.94,
    state: "PATROL_WORDS",
    stateTimer: 1100,
    destX: W * 0.5,
    destY: H * 0.44,
    legs: []
  };

  const legConfigs = [
    { side: -1, hipX:  16, hipY: -14, restAng: -0.54, sectorMin: -0.82, sectorMax: -0.26, restR: 120, minReach: 82, maxReach: 158, archOut: -16, archUp: 42, group: 0 },
    { side: -1, hipX:   6, hipY: -18, restAng: -1.16, sectorMin: -1.44, sectorMax: -0.88, restR: 132, minReach: 88, maxReach: 170, archOut: -14, archUp: 48, group: 1 },
    { side: -1, hipX:  -6, hipY: -18, restAng: -1.82, sectorMin: -2.10, sectorMax: -1.52, restR: 132, minReach: 88, maxReach: 170, archOut:  14, archUp: 48, group: 0 },
    { side: -1, hipX: -16, hipY: -14, restAng: -2.44, sectorMin: -2.74, sectorMax: -2.16, restR: 124, minReach: 84, maxReach: 162, archOut:  16, archUp: 42, group: 1 },
    { side:  1, hipX:  16, hipY:  14, restAng:  0.54, sectorMin:  0.26, sectorMax:  0.82, restR: 120, minReach: 82, maxReach: 158, archOut:  16, archUp: 42, group: 1 },
    { side:  1, hipX:   6, hipY:  18, restAng:  1.16, sectorMin:  0.88, sectorMax:  1.44, restR: 132, minReach: 88, maxReach: 170, archOut:  14, archUp: 48, group: 0 },
    { side:  1, hipX:  -6, hipY:  18, restAng:  1.82, sectorMin:  1.52, sectorMax:  2.10, restR: 132, minReach: 88, maxReach: 170, archOut: -14, archUp: 48, group: 1 },
    { side:  1, hipX: -16, hipY:  14, restAng:  2.44, sectorMin:  2.16, sectorMax:  2.74, restR: 124, minReach: 84, maxReach: 162, archOut: -16, archUp: 42, group: 0 }
  ];

  function getLegRestWorld(leg, cx = spider.x, cy = spider.y, rScale = 1.0) {
    const s = androidCfg.scale;
    const hip = localToWorld(leg.hipX, leg.hipY, cx, cy, spider.angle, s);
    const ang = spider.angle + leg.restAng;
    const rad = clamp(leg.restR * s * rScale, leg.minReach * s, leg.maxReach * s);
    return { x: hip.x + Math.cos(ang) * rad, y: hip.y + Math.sin(ang) * rad };
  }

  function clampFootToSectorAndReach(leg, targetX, targetY) {
    const s = androidCfg.scale;
    const hip = localToWorld(leg.hipX, leg.hipY, spider.x, spider.y, spider.angle, s);
    const dx = targetX - hip.x;
    const dy = targetY - hip.y;
    const rawDist = Math.hypot(dx, dy) || 0.001;
    const relAng = angleDiff(spider.angle, Math.atan2(dy, dx));
    const clampedRelAng = clamp(relAng, leg.sectorMin, leg.sectorMax);
    const clampedDist = clamp(rawDist, leg.minReach * s, leg.maxReach * s);
    const finalAng = spider.angle + clampedRelAng;

    return {
      x: hip.x + Math.cos(finalAng) * clampedDist,
      y: hip.y + Math.sin(finalAng) * clampedDist,
      wasClamped: rawDist > leg.maxReach * s || rawDist < leg.minReach * s || Math.abs(relAng - clampedRelAng) > 0.03
    };
  }

  function findExclusiveWordGrip(leg, legIndex, idealX, idealY) {
    const sectorPt = clampFootToSectorAndReach(leg, idealX, idealY);
    const maxSnapDist = 66 * androidCfg.scale;

    // 1. Snap claws onto real Android UI boxes/words within sector reach!
    if (realScreenTargets.length > 0) {
      let bestCand = null;
      let bestScore = Infinity;

      for (const t of realScreenTargets) {
        const hw = (t.w || 40) * 0.5;
        const hh = (t.h || 20) * 0.5;
        const gx = clamp(sectorPt.x, t.x - hw, t.x + hw);
        const gy = clamp(sectorPt.y, t.y - hh, t.y + hh);
        const d = dist(sectorPt.x, sectorPt.y, gx, gy);
        if (d > maxSnapDist) continue;

        const check = clampFootToSectorAndReach(leg, gx, gy);
        if (dist(check.x, check.y, gx, gy) > 10) continue;

        const key = `ui:${t.x}:${t.y}:${t.label}`;
        if (isSpotOccupiedByOtherLeg(key, gx, gy, legIndex)) continue;

        if (d < bestScore) {
          bestScore = d;
          bestCand = { x: gx, y: gy, wordKey: key, uiTarget: t, grippedWord: true };
        }
      }
      if (bestCand) return bestCand;
    }

    // 2. Fallback to decoy DOM prey nodes
    const offsets = [[0, 0], [18, 0], [-18, 0], [0, -14], [0, 14], [26, -16], [-26, 16]];
    for (const [ox, oy] of offsets) {
      const cand = clampFootToSectorAndReach(leg, sectorPt.x + ox, sectorPt.y + oy);
      const hit = getWordInfoAtView(cand.x, cand.y);
      if (hit && !isSpotOccupiedByOtherLeg(hit.wordKey, hit.gripDocX, hit.gripDocY, legIndex)) {
        return {
          x: hit.gripDocX,
          y: hit.gripDocY,
          wordKey: hit.wordKey,
          uiTarget: { x: hit.docX, y: hit.docY, w: hit.docRect.width + 10, h: hit.docRect.height + 8, label: hit.label },
          grippedWord: true
        };
      }
    }

    for (const [ox, oy] of offsets) {
      const cand = clampFootToSectorAndReach(leg, sectorPt.x + ox, sectorPt.y + oy);
      if (!isSpotOccupiedByOtherLeg(null, cand.x, cand.y, legIndex)) {
        return { x: cand.x, y: cand.y, wordKey: null, uiTarget: null, grippedWord: false };
      }
    }
    return { x: sectorPt.x, y: sectorPt.y, wordKey: null, uiTarget: null, grippedWord: false };
  }

  spider.legs = legConfigs.map((cfg) => {
    const rest = getLegRestWorld(cfg);
    return {
      ...cfg,
      footX: rest.x,
      footY: rest.y,
      startX: rest.x,
      startY: rest.y,
      targetX: rest.x,
      targetY: rest.y,
      occupiedWordKey: null,
      pendingWordKey: null,
      pendingUiTarget: null,
      pendingGripped: false,
      gripped: false,
      stepping: false,
      stepT: 0,
      lift: 0
    };
  });

  function solveElevatedLongLegIK(hipX, hipY, footX, footY, leg) {
    const s = androidCfg.scale;
    const dx = footX - hipX;
    const dy = footY - hipY;
    const len = Math.hypot(dx, dy) || 1;
    const px = -dy / len;
    const py = dx / len;

    const minR = leg.minReach * s;
    const maxR = leg.maxReach * s;
    const compression = clamp(1 - (len - minR) / Math.max(1, maxR - minR), 0, 1);
    const crouchBoost = apex.crouchAmount * 14 * s;
    const extraArch = compression * 20 * s + crouchBoost;

    const k1x = hipX + dx * 0.40 + px * leg.archOut * s;
    const k1y = hipY + dy * 0.40 + py * leg.archOut * s - (leg.archUp * s + extraArch);
    const k2x = hipX + dx * 0.77 + px * (leg.archOut * 0.45 * s);
    const k2y = hipY + dy * 0.77 + py * (leg.archOut * 0.45 * s) - (16 * s + extraArch * 0.35);
    return { k1x, k1y, k2x, k2y };
  }

  // =========================================================================
  // WEAPONS
  // =========================================================================
  function fireMechaWeapons(targetX, targetY, now, force = false) {
    const over = isOverdriveActive(now);
    const sk = getSkin();
    if (!force && now < weapons.nextAutoSalvoAt) return;
    weapons.nextAutoSalvoAt = now + (over ? 460 : 900);
    weapons.turretRecoil = 6.5;
    weapons.mandibleCharge = 1.0;

    sfx.laser();
    if (force) vibrateMs(22);

    const aimAng = Math.atan2(targetY - spider.y, targetX - spider.x);
    weapons.turretAngle = aimAng;

    const turretCenter = localToWorld(-4, -2, spider.x, spider.y - apex.leapArcHeight, spider.angle, androidCfg.scale);
    for (const barrelOff of [-4, 4]) {
      const muzzle = {
        x: turretCenter.x + Math.cos(aimAng) * 22 * androidCfg.scale - Math.sin(aimAng) * barrelOff,
        y: turretCenter.y + Math.sin(aimAng) * 22 * androidCfg.scale + Math.cos(aimAng) * barrelOff
      };
      const shotAng = aimAng + (Math.random() - 0.5) * 0.07;
      mechaTracers.push({
        x: muzzle.x,
        y: muzzle.y,
        vx: Math.cos(shotAng) * 1020,
        vy: Math.sin(shotAng) * 1020,
        tx: targetX + (Math.random() - 0.5) * 10,
        ty: targetY + (Math.random() - 0.5) * 10,
        alpha: 1.0,
        color: over ? "#fef08a" : sk.edge
      });
      spawnHoloVoxel(muzzle.x, muzzle.y, 2);
    }

    if (force || over || weapons.weaponEnergy >= 35) {
      if (!over) weapons.weaponEnergy = Math.max(0, weapons.weaponEnergy - 28);
      for (const side of [-1, 1]) {
        const mTip = localToWorld(30, side * 9, spider.x, spider.y - apex.leapArcHeight, spider.angle, androidCfg.scale);
        mechaRailBeams.push({
          sx: mTip.x,
          sy: mTip.y,
          tx: targetX,
          ty: targetY,
          alpha: 1.0,
          color: over ? "#f59e0b" : sk.accent
        });
      }
      stepRipples.push({ x: targetX, y: targetY, r: 5, alpha: 0.9 });
      infectWordAtDoc(targetX, targetY);
    }

    if (force || over || Math.random() < 0.65) {
      for (const podY of [-16, 16]) {
        const pod = localToWorld(-10, podY, spider.x, spider.y - apex.leapArcHeight, spider.angle, androidCfg.scale);
        const launchAng = spider.angle + (podY < 0 ? -0.7 : 0.7);
        mechaMissiles.push({
          x: pod.x,
          y: pod.y,
          vx: Math.cos(launchAng) * 220,
          vy: Math.sin(launchAng) * 220,
          tx: targetX + (Math.random() - 0.5) * 14,
          ty: targetY + (Math.random() - 0.5) * 14,
          life: 0,
          maxLife: 860,
          trail: []
        });
      }
    }
  }

  // =========================================================================
  // APEX POUNCE, SLAM, DEVOUR, OVERDRIVE & EDGE/NOTCH CLIMBING
  // =========================================================================
  function getSafeBounds() {
    const mx = Math.min(82, W * 0.2);
    const my = Math.min(96, H * 0.12);
    return { minX: mx, maxX: Math.max(mx + 10, W - mx), minY: my, maxY: Math.max(my + 10, H - my) };
  }

  function crawlToPoint(destX, destY, nextState = "FAST_CRAWL", durationMs = 2000) {
    const b = getSafeBounds();
    spider.state = nextState;
    spider.destX = clamp(destX, b.minX, b.maxX);
    spider.destY = clamp(destY, b.minY, b.maxY);
    spider.stateTimer = durationMs;
  }

  function launchBallisticLeap(prey, isFar) {
    const b = getSafeBounds();
    const sx = spider.x;
    const sy = spider.y;
    const tx = clamp(prey.docX, b.minX, b.maxX);
    const ty = clamp(prey.docY - 10, b.minY, b.maxY);
    const leapDist = dist(sx, sy, tx, ty);

    for (const leg of spider.legs) {
      leg.occupiedWordKey = null;
      leg.gripped = false;
      leg.stepping = false;
    }

    const duration = isFar ? clamp(360 + leapDist * 0.65, 420, 720) : clamp(230 + leapDist * 0.55, 250, 380);
    const arcPeak = isFar ? clamp(leapDist * 0.24, 50, 104) : clamp(leapDist * 0.20, 24, 46);

    apex.leapData = { sx, sy, tx, ty, elapsed: 0, duration, isFar, arcPeak };
    spider.state = "LEAP_ATTACK";
    spider.stateTimer = duration + 200;
    spider.angle = Math.atan2(ty - sy, tx - sx);
    apex.lastPounceAt = performance.now();

    glitchBurst = Math.max(glitchBurst, 1.35);
    stepRipples.push({ x: sx, y: sy, r: 8, alpha: 0.9 });
    spawnHoloVoxel(sx, sy, 10);
    spawnComicPop(sx, sy, isFar ? "LONG LEAP!" : "POUNCE!", isFar ? "#f59e0b" : getSkin().edge);
    fireMechaWeapons(tx, ty, performance.now(), true);
  }

  function initiateRandomPounceAttack(info, mode = "RANDOM") {
    if (!info) return;
    if (spider.state === "LEAP_ATTACK" || spider.state === "CROUCH_LOCK") return;

    wordTarget = { ...info, expiresAt: performance.now() + 5400 };
    refreshTargetRect();

    const pounceType = mode === "RANDOM" ? (Math.random() < 0.52 ? "FAR" : "CLOSE") : mode;
    const d = dist(spider.x, spider.y, wordTarget.docX, wordTarget.docY);
    apex.pendingPrey = { ...wordTarget, pounceType };

    if (pounceType === "FAR") {
      if (d < 165) {
        const b = getSafeBounds();
        const awayAng = Math.atan2(spider.y - wordTarget.docY, spider.x - wordTarget.docX);
        crawlToPoint(
          clamp(wordTarget.docX + Math.cos(awayAng) * 220, b.minX, b.maxX),
          clamp(wordTarget.docY + Math.sin(awayAng) * 200, b.minY, b.maxY),
          "PREP_FAR",
          760
        );
      } else {
        spider.state = "CROUCH_LOCK";
        spider.stateTimer = 250;
      }
    } else {
      if (d > 145) {
        const approachAng = Math.atan2(spider.y - wordTarget.docY, spider.x - wordTarget.docX);
        crawlToPoint(
          wordTarget.docX + Math.cos(approachAng) * 95,
          wordTarget.docY + Math.sin(approachAng) * 90,
          "APPROACH_CLOSE",
          1350
        );
      } else {
        spider.state = "CROUCH_LOCK";
        spider.stateTimer = 210;
      }
    }
  }

  function activateOverdrive(now, reason = "OVERDRIVE!!") {
    apex.eatenCount = 0;
    apex.overdriveUntil = now + OVERDRIVE_DURATION_MS;
    weapons.weaponEnergy = 100;
    glitchBurst = 2.0;
    slamWaves.push({ x: spider.x, y: spider.y, r: 16, maxR: 185, alpha: 1.0, color: "#ff1e56" });
    spawnComicPop(spider.x, spider.y - 26, reason, "#ff1e56");
    sfx.overdrive();
    vibrateMs(95);
    pushLog("OVERDRIVE ONLINE (8.5s) // MAX OUTPUT");
  }

  function handleLeapLanding(now) {
    const ld = apex.leapData;
    const prey = apex.pendingPrey || wordTarget;
    apex.leapData = null;
    apex.leapArcHeight = 0;

    const slamRadius = ld?.isFar ? 145 : 95;
    slamWaves.push({
      x: spider.x,
      y: spider.y,
      r: 12,
      maxR: slamRadius,
      alpha: 0.95,
      color: ld?.isFar ? getSkin().accent : getSkin().edge
    });
    stepRipples.push({ x: spider.x, y: spider.y, r: 8, alpha: 0.95 });
    glitchBurst = Math.max(glitchBurst, ld?.isFar ? 1.85 : 1.35);
    spawnShards(spider.x, spider.y, ld?.isFar ? 13 : 8);
    spawnGlitchRifts(spider.x, spider.y, ld?.isFar ? 9 : 5);
    sfx.slam(Boolean(ld?.isFar));
    vibrateMs(ld?.isFar ? 65 : 35);

    // Shockwave glitches all nearby real UI boxes & words within slamRadius!
    for (const t of realScreenTargets) {
      if (dist(spider.x, spider.y, t.x, t.y) <= slamRadius) {
        triggerUiBoxGlitch(t, "GLITCH");
      }
    }

    const biteX = prey ? prey.docX : spider.x + Math.cos(spider.angle) * 26;
    const biteY = prey ? prey.docY : spider.y + Math.sin(spider.angle) * 26;
    const eaten = devourWordAtDoc(biteX, biteY, prey);

    weapons.mandibleSnap = 1.0;
    weapons.mandibleCharge = 1.0;
    weapons.weaponEnergy = clamp(weapons.weaponEnergy + 25, 0, 100);
    apex.eatenCount += 1;

    const popWords = ["DEVOUR!", "CRUNCH!", "SLAM!"];
    spawnComicPop(biteX, biteY - 12, popWords[Math.floor(Math.random() * popWords.length)], "#fef08a");
    pushLog(`DEVOUR [${apex.eatenCount}/${OVERDRIVE_THRESHOLD}] "${(eaten?.label || prey?.label || "DATA")}"`);

    if (apex.eatenCount >= OVERDRIVE_THRESHOLD) {
      activateOverdrive(now, "OVERDRIVE!!");
      fireMechaWeapons(biteX, biteY, now, true);
    }

    apex.devourUntil = now + 450;
    spider.state = "DEVOURING";
    spider.stateTimer = 450;
    apex.pendingPrey = null;
  }

  function updateReconDrone(dtSec, now) {
    const over = isOverdriveActive(now);
    drone.orbitPhase += dtSec * (over ? 2.8 : 1.7);
    const orbitR = 66 * androidCfg.scale;
    const targetX = clamp(spider.x + Math.cos(drone.orbitPhase) * orbitR, 24, W - 24);
    const targetY = clamp(spider.y - apex.leapArcHeight - 32 + Math.sin(drone.orbitPhase * 1.6) * 24, 30, H - 30);

    drone.x = damp(drone.x, targetX, 6.5, dtSec);
    drone.y = damp(drone.y, targetY, 6.5, dtSec);
    drone.angle = Math.atan2(targetY - drone.y, targetX - drone.x);

    if (drone.scanBeamTo && now > drone.scanBeamTo.until) drone.scanBeamTo = null;

    if (now >= drone.nextPingAt) {
      const aggFactor = androidCfg.aggression === 2 ? 0.68 : androidCfg.aggression === 0 ? 1.45 : 1.0;
      drone.nextPingAt = now + (over ? 1500 : 2500) * aggFactor;
      const scoutWord = findRandomVisibleWord(75, 720);
      if (scoutWord) {
        drone.scanBeamTo = { x: scoutWord.docX, y: scoutWord.docY, until: now + 850, isSuspicious: scoutWord.isSuspicious };
        spawnHoloVoxel(scoutWord.docX, scoutWord.docY, 4);
        if (scoutWord.rawUiTarget) triggerUiBoxGlitch(scoutWord.rawUiTarget, "GLITCH");

        const idleEnough = spider.state === "PATROL_WORDS" || spider.state === "IDLE_STANCE";
        if (idleEnough && scoutWord.isSuspicious && now - apex.lastPounceAt > 3000 * aggFactor) {
          if (!triggerSpiderVerseWarning(scoutWord, now, false)) {
            initiateRandomPounceAttack(scoutWord, "RANDOM");
          }
        }
      }
    }
  }

  function pickRandomBehavior(now) {
    const agg = androidCfg.aggression;
    const leapChance = agg === 2 ? 0.72 : agg === 0 ? 0.34 : 0.55;

    if (Math.random() < 0.20) {
      spider.state = "CLIMB_TO_NOTCH";
      spider.destX = clamp(W * (0.25 + Math.random() * 0.5), 75, W - 75);
      spider.destY = 58;
      spider.stateTimer = 2200;
      pushLog("SKILL: Climbing to top notch...");
      return;
    }

    if (Math.random() < leapChance) {
      const targetWord = findRandomVisibleWord(80, 860);
      if (targetWord) {
        if (targetWord.isSuspicious) {
          if (!triggerSpiderVerseWarning(targetWord, now, false)) {
            initiateRandomPounceAttack(targetWord, "RANDOM");
          }
        } else {
          crawlToPoint(targetWord.docX, targetWord.docY - 26, "PATROL_WORDS", 1500);
        }
        return;
      }
    }

    if (Math.random() < (agg === 0 ? 0.42 : 0.22)) {
      spider.state = "IDLE_STANCE";
      spider.stateTimer = (agg === 0 ? 1400 : 800) + Math.random() * 700;
      return;
    }

    const b = getSafeBounds();
    const stepAng = Math.random() * Math.PI * 2;
    const stepDist = 90 + Math.random() * 170;
    crawlToPoint(
      clamp(spider.x + Math.cos(stepAng) * stepDist, b.minX, b.maxX),
      clamp(spider.y + Math.sin(stepAng) * stepDist, b.minY, b.maxY),
      "PATROL_WORDS",
      1300 + Math.random() * 800
    );
  }

  function updateMechaHudTelemetry(now) {
    const over = isOverdriveActive(now);
    const stealth = isStealthActive(now);
    const isWarn = now < eyeScanner.warningUntil;

    hudBox.classList.toggle("cyber-hud-overdrive", over);
    hudBox.classList.toggle("cyber-hud-stealth", stealth);
    hudBox.classList.toggle("cyber-hud-warning", isWarn && !over);
    scanlines.classList.toggle("cyber-scanlines-overdrive", over);
    scanlines.classList.toggle("cyber-scanlines-warning", isWarn && !over);

    if (over) {
      const rem = Math.max(0, (apex.overdriveUntil - now) / 1000);
      mechaLabelEl.textContent = "OVERDRIVE // MAX APEX OUTPUT";
      mechaTimerEl.textContent = `TIME: ${rem.toFixed(1)}s // WPN: 100%`;
      mechaFillEl.style.width = `${clamp((rem / (OVERDRIVE_DURATION_MS / 1000)) * 100, 0, 100).toFixed(0)}%`;
    } else {
      mechaLabelEl.textContent = `SKIN: ${androidCfg.skin} // UI:${realScreenTargets.length}`;
      mechaTimerEl.textContent = `EATEN: ${apex.eatenCount}/${OVERDRIVE_THRESHOLD} // WPN: ${Math.round(weapons.weaponEnergy)}%`;
      mechaFillEl.style.width = `${clamp((apex.eatenCount / OVERDRIVE_THRESHOLD) * 100, 0, 100).toFixed(0)}%`;
    }
  }

  function updateSpider(dt, now) {
    const dtSec = dt / 1000;
    const over = isOverdriveActive(now);
    const aggSpeed = androidCfg.aggression === 2 ? 1.25 : androidCfg.aggression === 0 ? 0.78 : 1.0;
    const dMouse = dist(spider.x, spider.y, mouse.docX, mouse.docY);

    weapons.weaponEnergy = clamp(weapons.weaponEnergy + dtSec * (over ? 45 : 18), 0, 100);
    weapons.turretRecoil = damp(weapons.turretRecoil, 0, 15, dtSec);
    weapons.mandibleCharge = damp(weapons.mandibleCharge, 0, 4.5, dtSec);
    weapons.mandibleSnap = damp(weapons.mandibleSnap, 0, 9.0, dtSec);
    weapons.barrelSpin += dtSec * (weapons.turretRecoil > 0.4 ? 28 : 4.5);

    if (mouse.speed > 72 && dMouse < 130 && spider.state !== "EVADE" && spider.state !== "LEAP_ATTACK") {
      apex.stealthUntil = now + 1500;
      apex.pendingPrey = null;
      const awayAng = Math.atan2(spider.y - mouse.docY, spider.x - mouse.docX);
      crawlToPoint(spider.x + Math.cos(awayAng) * 210, spider.y + Math.sin(awayAng) * 190, "EVADE", 700);
      glitchBurst = 1.6;
      spawnGlitchRifts(spider.x, spider.y, 7);
      spawnComicPop(spider.x, spider.y, "STEALTH!", "#94a3b8");
    }
    mouse.speed *= Math.exp(-9.5 * dtSec);

    if (wordTarget && (now > wordTarget.expiresAt || !refreshTargetRect())) wordTarget = null;

    if (spider.state === "LEAP_ATTACK" && apex.leapData) {
      const ld = apex.leapData;
      ld.elapsed += dt;
      const t = clamp(ld.elapsed / ld.duration, 0, 1);
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const prevX = spider.x;
      const prevY = spider.y;
      spider.x = lerp(ld.sx, ld.tx, ease);
      spider.y = lerp(ld.sy, ld.ty, ease);
      apex.leapArcHeight = Math.sin(t * Math.PI) * ld.arcPeak;
      apex.crouchAmount = damp(apex.crouchAmount, 0, 14, dtSec);
      const safeDt = Math.max(0.001, dtSec);
      spider.vx = (spider.x - prevX) / safeDt;
      spider.vy = (spider.y - prevY) / safeDt;
      if (Math.random() < 0.5) spawnHoloVoxel(spider.x, spider.y - apex.leapArcHeight, 2);
      if (t >= 1) handleLeapLanding(now);
    } else if (spider.state === "CEILING_HANG") {
      spider.vx *= Math.exp(-16 * dtSec);
      spider.vy *= Math.exp(-16 * dtSec);
      spider.angle += angleDiff(spider.angle, Math.PI * 0.5) * (1 - Math.exp(-8 * dtSec));
      spider.stateTimer -= dt;
      if (spider.stateTimer <= 0) {
        const dropTarget = findRandomVisibleWord(120, 900);
        spawnComicPop(spider.x, spider.y + 18, "DROP POUNCE!", "#f59e0b");
        apex.pendingPrey = { ...dropTarget, pounceType: "FAR" };
        launchBallisticLeap(dropTarget, true);
      }
    } else if (spider.state === "CROUCH_LOCK") {
      spider.vx *= Math.exp(-18 * dtSec);
      spider.vy *= Math.exp(-18 * dtSec);
      apex.crouchAmount = damp(apex.crouchAmount, 1.0, 18, dtSec);
      const prey = apex.pendingPrey || wordTarget;
      if (prey) {
        const aimAng = Math.atan2(prey.docY - spider.y, prey.docX - spider.x);
        spider.angle += angleDiff(spider.angle, aimAng) * (1 - Math.exp(-16 * dtSec));
      }
      spider.stateTimer -= dt;
      if (spider.stateTimer <= 0) {
        if (prey) launchBallisticLeap(prey, prey.pounceType === "FAR");
        else { spider.state = "PATROL_WORDS"; spider.stateTimer = 800; }
      }
    } else if (spider.state === "DEVOURING") {
      spider.vx *= Math.exp(-18 * dtSec);
      spider.vy *= Math.exp(-18 * dtSec);
      apex.crouchAmount = damp(apex.crouchAmount, 0.45, 10, dtSec);
      spider.stateTimer -= dt;
      if (spider.stateTimer <= 0) {
        apex.crouchAmount = 0;
        pickRandomBehavior(now);
      }
    } else {
      apex.crouchAmount = damp(apex.crouchAmount, 0, 10, dtSec);
      apex.leapArcHeight = damp(apex.leapArcHeight, 0, 14, dtSec);
      spider.stateTimer -= dt;

      if (spider.state === "CLIMB_TO_NOTCH" && (dist(spider.x, spider.y, spider.destX, spider.destY) < 22 || spider.stateTimer <= 0)) {
        spider.state = "CEILING_HANG";
        spider.stateTimer = 1150 + Math.random() * 800;
        spawnComicPop(spider.x, spider.y + 18, "NOTCH PERCH", getSkin().edge);
      } else if (spider.state === "APPROACH_CLOSE" && apex.pendingPrey && (dist(spider.x, spider.y, apex.pendingPrey.docX, apex.pendingPrey.docY) <= 130 || spider.stateTimer <= 0)) {
        spider.state = "CROUCH_LOCK";
        spider.stateTimer = 210;
      } else if (spider.state === "PREP_FAR" && apex.pendingPrey && (dist(spider.x, spider.y, apex.pendingPrey.docX, apex.pendingPrey.docY) >= 200 || spider.stateTimer <= 0)) {
        spider.state = "CROUCH_LOCK";
        spider.stateTimer = 250;
      } else if (spider.stateTimer <= 0) {
        pickRandomBehavior(now);
      }

      const speedMult = (over ? 1.25 : 1.0) * aggSpeed;
      let maxSpeed = 0;
      if (spider.state === "EVADE") maxSpeed = 440 * speedMult;
      else if (spider.state === "APPROACH_CLOSE" || spider.state === "PREP_FAR" || spider.state === "CLIMB_TO_NOTCH") maxSpeed = 410 * speedMult;
      else if (spider.state === "FAST_CRAWL") maxSpeed = 360 * speedMult;
      else if (spider.state === "PATROL_WORDS") maxSpeed = 265 * speedMult;

      const dx = spider.destX - spider.x;
      const dy = spider.destY - spider.y;
      const dDest = Math.hypot(dx, dy);

      if (maxSpeed > 0 && dDest > 12) {
        const moveAng = Math.atan2(dy, dx);
        const speed = Math.min(maxSpeed, dDest * 5.2);
        spider.vx = damp(spider.vx, Math.cos(moveAng) * speed, 12, dtSec);
        spider.vy = damp(spider.vy, Math.sin(moveAng) * speed, 12, dtSec);
        spider.x += spider.vx * dtSec;
        spider.y += spider.vy * dtSec;
        spider.angle += angleDiff(spider.angle, moveAng) * (1 - Math.exp(-8.5 * dtSec));
      } else {
        spider.vx *= Math.exp(-14 * dtSec);
        spider.vy *= Math.exp(-14 * dtSec);
      }
    }

    const combatTarget = apex.pendingPrey || (eyeScanner.lockedTarget?.isAnomaly ? eyeScanner.lockedTarget : wordTarget);
    if (combatTarget) {
      const aim = Math.atan2(combatTarget.docY - spider.y, combatTarget.docX - spider.x);
      weapons.turretAngle += angleDiff(weapons.turretAngle, aim) * (1 - Math.exp(-11 * dtSec));
      if ((over || eyeScanner.lockedTarget?.isAnomaly) && dist(spider.x, spider.y, combatTarget.docX, combatTarget.docY) < 360) {
        fireMechaWeapons(combatTarget.docX, combatTarget.docY, now, false);
      }
    } else {
      weapons.turretAngle += angleDiff(weapons.turretAngle, spider.angle) * (1 - Math.exp(-6 * dtSec));
    }

    spider.hoverPhase += dt * 0.0046;
    spider.ringAngle += dt * 0.0024;
    spider.scanOffset = (spider.scanOffset + dt * 0.05) % 8;

    updateReconDrone(dtSec, now);

    const isWarningActive = now < eyeScanner.warningUntil;
    eyeScanner.warningBlend = damp(eyeScanner.warningBlend, isWarningActive ? 1 : 0, isWarningActive ? 18 : 7, dtSec);
    eyeScanner.scanWave = (eyeScanner.scanWave + dt * (isWarningActive ? 0.0024 : 0.0013)) % 1;
    if (eyeScanner.lockedTarget && now > eyeScanner.lockedTarget.expiresAt) eyeScanner.lockedTarget = null;

    eyeScanner.sweepPhase += dt * 0.002;
    const targetSweep = Math.sin(eyeScanner.sweepPhase) * 0.62;
    eyeScanner.sweepOffset = damp(eyeScanner.sweepOffset, targetSweep, 6, dtSec);

    if (now >= eyeScanner.nextSampleAt) {
      const aggFactor = androidCfg.aggression === 2 ? 0.72 : androidCfg.aggression === 0 ? 1.4 : 1.0;
      eyeScanner.nextSampleAt = now + (over ? 650 : 950) * aggFactor;
      if (!isWarningActive && spider.state !== "LEAP_ATTACK" && spider.state !== "CROUCH_LOCK") {
        sampleEyeScanner(now);
      }
    }

    // Enhanced Spider-Verse Hologram Flicker & Periodic Micro-Glitch Spikes
    const dropOut = Math.random() < (0.045 + glitchBurst * 0.14 + eyeScanner.warningBlend * 0.08) ? 0.34 : 0;
    spider.flickerAlpha = clamp(0.92 + Math.sin(now * 0.028) * 0.06 - dropOut, 0.36, 1.0);
    glitchBurst = Math.max(isWarningActive || over ? 0.68 : 0.24, glitchBurst - dt * 0.0015);
    if (Math.random() < (isWarningActive || over ? 0.14 : 0.048)) {
      glitchBurst = Math.max(glitchBurst, 0.82);
      spawnHoloVoxel(spider.x, spider.y, 2);
      spawnGlitchRifts(spider.x, spider.y, 2);
    }

    const bodySpeed = Math.hypot(spider.vx, spider.vy);
    const stepPeriod = bodySpeed > 200 ? 70 : bodySpeed > 55 ? 94 : 132;
    const activeGroup = Math.floor(now / stepPeriod) % 2;
    const isLeaping = spider.state === "LEAP_ATTACK";
    const isCrouching = spider.state === "CROUCH_LOCK";

    for (let i = 0; i < spider.legs.length; i++) {
      const leg = spider.legs[i];
      if (isLeaping) {
        const airRest = clampFootToSectorAndReach(leg, ...Object.values(getLegRestWorld(leg, spider.x, spider.y, 0.88)));
        leg.footX = damp(leg.footX, airRest.x, 16, dtSec);
        leg.footY = damp(leg.footY, airRest.y, 16, dtSec);
        leg.lift = apex.leapArcHeight * 0.72;
        continue;
      }
      if (isCrouching) {
        const brace = clampFootToSectorAndReach(leg, ...Object.values(getLegRestWorld(leg, spider.x, spider.y, 1.08)));
        leg.footX = damp(leg.footX, brace.x, 14, dtSec);
        leg.footY = damp(leg.footY, brace.y, 14, dtSec);
        leg.lift = 0;
        continue;
      }

      const restFuture = getLegRestWorld(leg, spider.x + spider.vx * 0.085, spider.y + spider.vy * 0.085);
      if (leg.stepping) {
        const stepDuration = bodySpeed > 220 ? 64 : bodySpeed > 70 ? 84 : 112;
        leg.stepT += dt / stepDuration;
        if (leg.stepT >= 1) {
          leg.stepT = 1;
          leg.stepping = false;
          leg.lift = 0;

          let landX = leg.targetX;
          let landY = leg.targetY;
          let wKey = leg.pendingWordKey || null;
          let uiT = leg.pendingUiTarget || null;
          let gripped = Boolean(leg.pendingGripped);

          if (isSpotOccupiedByOtherLeg(wKey, landX, landY, i)) {
            const reGrip = findExclusiveWordGrip(leg, i, restFuture.x, restFuture.y);
            landX = reGrip.x;
            landY = reGrip.y;
            wKey = reGrip.wordKey;
            uiT = reGrip.uiTarget;
            gripped = Boolean(reGrip.grippedWord);
          }

          const finalPt = clampFootToSectorAndReach(leg, landX, landY);
          leg.footX = finalPt.x;
          leg.footY = finalPt.y;
          leg.occupiedWordKey = wKey;
          leg.gripped = gripped;

          stepRipples.push({ x: leg.footX, y: leg.footY, r: 4, alpha: gripped ? 0.85 : 0.52 });
          if (i % 3 === 0 && bodySpeed > 40) sfx.step();

          if (uiT) {
            triggerUiBoxGlitch(uiT, "GLITCH");
            leg.gripped = true;
          } else {
            const hitLbl = infectWordAtDoc(leg.footX, leg.footY);
            if (hitLbl) leg.gripped = true;
          }
        } else {
          const ease = leg.stepT * (2 - leg.stepT);
          const nextPt = clampFootToSectorAndReach(leg, lerp(leg.startX, leg.targetX, ease), lerp(leg.startY, leg.targetY, ease));
          leg.footX = nextPt.x;
          leg.footY = nextPt.y;
          leg.lift = Math.sin(leg.stepT * Math.PI) * 17 * androidCfg.scale;
        }
      } else {
        const clampedFoot = clampFootToSectorAndReach(leg, leg.footX, leg.footY);
        leg.footX = clampedFoot.x;
        leg.footY = clampedFoot.y;
        const err = dist(leg.footX, leg.footY, restFuture.x, restFuture.y);
        const stepThreshold = (bodySpeed > 180 ? 34 : bodySpeed > 30 ? 44 : 56) * androidCfg.scale;
        if ((err > stepThreshold && leg.group === activeGroup) || err > 76 * androidCfg.scale || clampedFoot.wasClamped) {
          leg.occupiedWordKey = null;
          leg.gripped = false;
          leg.stepping = true;
          leg.stepT = 0;
          leg.startX = leg.footX;
          leg.startY = leg.footY;
          const grip = findExclusiveWordGrip(leg, i, restFuture.x, restFuture.y);
          leg.targetX = grip.x;
          leg.targetY = grip.y;
          leg.pendingWordKey = grip.wordKey;
          leg.pendingUiTarget = grip.uiTarget;
          leg.pendingGripped = Boolean(grip.grippedWord);
        }
      }
    }

    // Expire UI Glitch Boxes
    for (const [key, box] of infectedUiBoxes.entries()) {
      if (now - box.startedAt >= box.duration) {
        infectedUiBoxes.delete(key);
      }
    }

    const coreTargetY = spider.y - apex.leapArcHeight;
    for (let i = devourParticles.length - 1; i >= 0; i--) {
      const dp = devourParticles[i];
      const dxC = spider.x - dp.x;
      const dyC = coreTargetY - dp.y;
      const dC = Math.hypot(dxC, dyC) || 1;
      dp.vx = damp(dp.vx, (dxC / dC) * 420, 9, dtSec);
      dp.vy = damp(dp.vy, (dyC / dC) * 420, 9, dtSec);
      dp.x += dp.vx * dtSec;
      dp.y += dp.vy * dtSec;
      dp.alpha -= dtSec * 0.9;
      if (dC < 16 || dp.alpha <= 0) devourParticles.splice(i, 1);
    }

    for (let i = slamWaves.length - 1; i >= 0; i--) {
      slamWaves[i].r += dt * 0.34;
      slamWaves[i].alpha -= dt * 0.0022;
      if (slamWaves[i].r >= slamWaves[i].maxR || slamWaves[i].alpha <= 0) slamWaves.splice(i, 1);
    }
    for (let i = mechaTracers.length - 1; i >= 0; i--) {
      const tr = mechaTracers[i];
      tr.x += tr.vx * dtSec;
      tr.y += tr.vy * dtSec;
      tr.alpha -= dtSec * 2.5;
      if (dist(tr.x, tr.y, tr.tx, tr.ty) < 22 || tr.alpha <= 0) {
        infectWordAtDoc(tr.tx, tr.ty);
        mechaTracers.splice(i, 1);
      }
    }
    for (let i = mechaRailBeams.length - 1; i >= 0; i--) {
      mechaRailBeams[i].alpha -= dtSec * 3.6;
      if (mechaRailBeams[i].alpha <= 0) mechaRailBeams.splice(i, 1);
    }
    for (let i = mechaMissiles.length - 1; i >= 0; i--) {
      const ms = mechaMissiles[i];
      ms.life += dt;
      const aim = Math.atan2(ms.ty - ms.y, ms.tx - ms.x);
      const cur = Math.atan2(ms.vy, ms.vx);
      const spd = Math.min(580, Math.hypot(ms.vx, ms.vy) + 480 * dtSec);
      const nextAng = cur + angleDiff(cur, aim) * (1 - Math.exp(-9 * dtSec));
      ms.vx = Math.cos(nextAng) * spd;
      ms.vy = Math.sin(nextAng) * spd;
      ms.x += ms.vx * dtSec;
      ms.y += ms.vy * dtSec;
      ms.trail.push({ x: ms.x, y: ms.y });
      if (ms.trail.length > 8) ms.trail.shift();
      if (dist(ms.x, ms.y, ms.tx, ms.ty) < 18 || ms.life >= ms.maxLife) {
        stepRipples.push({ x: ms.x, y: ms.y, r: 7, alpha: 0.9 });
        spawnHoloVoxel(ms.x, ms.y, 7);
        infectWordAtDoc(ms.x, ms.y);
        mechaMissiles.splice(i, 1);
      }
    }
    for (let i = stepRipples.length - 1; i >= 0; i--) {
      stepRipples[i].r += dt * 0.05;
      stepRipples[i].alpha -= dt * 0.0019;
      if (stepRipples[i].alpha <= 0) stepRipples.splice(i, 1);
    }
    for (let i = portalShards.length - 1; i >= 0; i--) {
      const sh = portalShards[i];
      sh.x += sh.vx * dtSec;
      sh.y += sh.vy * dtSec;
      sh.rot += sh.vRot * dtSec;
      sh.alpha -= dt * 0.00055;
      if (sh.alpha <= 0) portalShards.splice(i, 1);
    }
    for (let i = holoVoxels.length - 1; i >= 0; i--) {
      const vx = holoVoxels[i];
      vx.x += vx.vx * dtSec;
      vx.y += vx.vy * dtSec;
      vx.alpha -= dt * 0.0011;
      if (vx.alpha <= 0) holoVoxels.splice(i, 1);
    }
    for (let i = comicPops.length - 1; i >= 0; i--) {
      const cp = comicPops[i];
      cp.y += cp.vy * dtSec;
      cp.scale = damp(cp.scale, 1.06, 12, dtSec);
      cp.alpha -= dt * 0.0014;
      if (cp.alpha <= 0) comicPops.splice(i, 1);
    }
    for (let i = glitchRifts.length - 1; i >= 0; i--) {
      glitchRifts[i].alpha -= dt * 0.0024;
      if (glitchRifts[i].alpha <= 0) glitchRifts.splice(i, 1);
    }

    updateMechaHudTelemetry(now);
  }

  // =========================================================================
  // RENDERERS (INFECTED UI BOXES + SPIDER-VERSE GLITCH SLICING)
  // =========================================================================
  function drawInfectedUiBoxes(now) {
    const sk = getSkin();
    for (const box of infectedUiBoxes.values()) {
      const p = clamp((now - box.startedAt) / box.duration, 0, 1);
      const fade = p < 0.72 ? 1.0 : 1.0 - (p - 0.72) / 0.28;
      const isDevour = box.mode === "DEVOUR";
      const jitterScale = (isDevour ? 7.5 : 4.5) * (1 - p * 0.6);
      const jx = (Math.random() - 0.5) * jitterScale;
      const jy = (Math.random() - 0.5) * jitterScale * 0.6;

      let bw = box.w;
      let bh = box.h;
      if (isDevour && p < 0.55) {
        const shrink = 1 - Math.sin((p / 0.55) * Math.PI) * 0.38;
        bw *= shrink;
        bh *= shrink;
      }

      const left = box.x - bw * 0.5 + jx;
      const top = box.y - bh * 0.5 + jy;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = fade * 0.92;

      // 1. Glitch interior tint + scan strips
      ctx.fillStyle = isDevour ? "rgba(255, 30, 86, 0.18)" : "rgba(56, 189, 248, 0.13)";
      ctx.fillRect(left, top, bw, bh);

      // 2. Chromatic RGB split box borders
      const rgbShift = 2.5 + (isDevour ? 3.5 : 1.8) * Math.random();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = "#38bdf8";
      ctx.strokeRect(left - rgbShift, top - 1, bw, bh);

      ctx.strokeStyle = "#ff1e56";
      ctx.strokeRect(left + rgbShift, top + 1, bw, bh);

      ctx.strokeStyle = isDevour ? "#fef08a" : sk.accent;
      ctx.lineWidth = 1.3;
      ctx.strokeRect(left, top, bw, bh);

      // 3. Horizontal glitch slice bars cutting across the box/word
      for (let s = 0; s < 3; s++) {
        if (Math.random() < 0.75) {
          const sy = top + Math.random() * bh;
          const sh = 1.5 + Math.random() * 3.0;
          const sx = left - 10 + (Math.random() - 0.5) * 20;
          const sw = bw + 16;
          ctx.fillStyle = s === 0 ? "rgba(56, 189, 248, 0.72)" : (s === 1 ? "rgba(255, 30, 86, 0.72)" : "rgba(245, 158, 11, 0.75)");
          ctx.fillRect(sx, sy, sw, sh);
        }
      }

      // 4. Glitched RGB Text Echo over the stepped-on word/button
      if (box.label && box.label !== "UI_BOX") {
        const txt = Math.random() < 0.55 ? corruptText(box.label) : box.label;
        ctx.font = "700 11px Consolas, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "rgba(56, 189, 248, 0.9)";
        ctx.fillText(txt, box.x - rgbShift, box.y + jy);
        ctx.fillStyle = "rgba(255, 30, 86, 0.9)";
        ctx.fillText(txt, box.x + rgbShift, box.y + jy);
        if (isDevour) {
          ctx.fillStyle = "#fef08a";
          ctx.fillText(txt, box.x + jx, box.y + jy);
        }
      }

      // 5. Corner Lock Brackets
      const br = 6;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(left - 3, top + br); ctx.lineTo(left - 3, top - 3); ctx.lineTo(left + br, top - 3);
      ctx.moveTo(left + bw - br, top - 3); ctx.lineTo(left + bw + 3, top - 3); ctx.lineTo(left + bw + 3, top + br);
      ctx.moveTo(left - 3, top + bh - br); ctx.lineTo(left - 3, top + bh + 3); ctx.lineTo(left + br, top + bh + 3);
      ctx.moveTo(left + bw - br, top + bh + 3); ctx.lineTo(left + bw + 3, top + bh + 3); ctx.lineTo(left + bw + 3, top + bh - br);
      ctx.stroke();

      ctx.restore();
    }
  }

  function fillHologramScanlines(xMin, yMin, width, height, color) {
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    for (let y = yMin - 8 + spider.scanOffset; y < yMin + height + 8; y += 4) {
      ctx.beginPath();
      ctx.moveTo(xMin - 8, y);
      ctx.lineTo(xMin + width + 8, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTargetLockRings(target) {
    const cx = target.docX;
    const cy = target.docY;
    const rOuter = Math.max(26, (target.docRect?.width || 44) * 0.56 + 12);
    const isWarn = eyeScanner.warningBlend > 0.45 || target.isSuspicious;
    const sk = getSkin();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.save();
    ctx.rotate(spider.ringAngle);
    ctx.strokeStyle = isWarn ? "rgba(255, 30, 86, 0.85)" : sk.edge;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([10, 5]);
    ctx.beginPath();
    ctx.ellipse(0, 0, rOuter, rOuter * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  function drawEyeScannerCones() {
    const bodyBob = Math.sin(spider.hoverPhase) * 2.0;
    const crouchDrop = apex.crouchAmount * 8 * androidCfg.scale;
    const cx = spider.x;
    const cy = spider.y + bodyBob + crouchDrop - apex.leapArcHeight;
    const warn = eyeScanner.warningBlend;
    const over = isOverdriveActive();
    const isWarn = warn > 0.35;
    const sk = getSkin();

    const visorOrigin = localToWorld(23, 0, cx, cy, spider.angle, androidCfg.scale);
    const dirAng = spider.angle + eyeScanner.sweepOffset;
    const range = eyeScanner.range * (isWarn ? 1.08 : 1.0);
    const halfCone = eyeScanner.halfCone;

    const primaryRgb = isWarn ? "255, 30, 86" : (over ? "245, 158, 11" : sk.coneRgb);
    const secondaryRgb = isWarn ? "255, 123, 0" : (over ? "254, 240, 138" : sk.coneAltRgb);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = spider.flickerAlpha * (isStealthActive() ? 0.42 : 1);

    const a1 = dirAng - halfCone;
    const a2 = dirAng + halfCone;
    const tipX = visorOrigin.x + Math.cos(dirAng) * range;
    const tipY = visorOrigin.y + Math.sin(dirAng) * range;
    const grad = ctx.createLinearGradient(visorOrigin.x, visorOrigin.y, tipX, tipY);
    grad.addColorStop(0, `rgba(${primaryRgb}, ${isWarn ? 0.36 : 0.22})`);
    grad.addColorStop(0.5, `rgba(${primaryRgb}, 0.10)`);
    grad.addColorStop(1, `rgba(${secondaryRgb}, 0)`);

    ctx.beginPath();
    ctx.moveTo(visorOrigin.x, visorOrigin.y);
    ctx.arc(visorOrigin.x, visorOrigin.y, range, a1, a2);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    if (spider.state === "CROUCH_LOCK" && apex.pendingPrey) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = apex.pendingPrey.pounceType === "FAR" ? "#f59e0b" : "#ff1e56";
      ctx.lineWidth = 2.0;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(visorOrigin.x, visorOrigin.y);
      ctx.lineTo(apex.pendingPrey.docX, apex.pendingPrey.docY);
      ctx.stroke();
      ctx.restore();
    }

    const lock = eyeScanner.lockedTarget;
    if (lock) {
      const lx = lock.docX;
      const ly = lock.docY;
      const hw = lock.width * 0.5;
      const hh = lock.height * 0.5;
      ctx.save();
      ctx.strokeStyle = lock.isAnomaly ? "#ff1e56" : sk.edge;
      ctx.lineWidth = lock.isAnomaly ? 2.0 : 1.3;
      ctx.strokeRect(lx - hw, ly - hh, lock.width, lock.height);
      ctx.font = "700 10px Consolas, monospace";
      ctx.fillStyle = lock.isAnomaly ? "#ffd166" : sk.mid;
      ctx.fillText(`${lock.isAnomaly ? "⚠ " : ""}${lock.label}`, lx - hw, ly - hh - 6);
      ctx.restore();
    }
  }

  function drawReconDrone() {
    const sk = getSkin();
    const over = isOverdriveActive();
    const cEdge = over ? "#f59e0b" : sk.edge;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = isStealthActive() ? 0.35 : 0.88;

    if (drone.scanBeamTo) {
      ctx.strokeStyle = drone.scanBeamTo.isSuspicious ? "rgba(255, 30, 86, 0.65)" : sk.scan;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(drone.x, drone.y);
      ctx.lineTo(drone.scanBeamTo.x, drone.scanBeamTo.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.translate(drone.x, drone.y);
    ctx.scale(androidCfg.scale, androidCfg.scale);
    ctx.save();
    ctx.rotate(spider.ringAngle * 2.2);
    ctx.strokeStyle = cEdge;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = sk.hull;
    ctx.strokeStyle = cEdge;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -7); ctx.lineTo(8, 0); ctx.lineTo(0, 7); ctx.lineTo(-8, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fef08a";
    ctx.beginPath();
    ctx.arc(0, 0, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawSingleLongHydraulicLeg(leg, cx, cy, offsetX, offsetY, mode, palette) {
    const s = androidCfg.scale;
    const hip = localToWorld(leg.hipX, leg.hipY, cx, cy, spider.angle, s);
    const footDrawX = leg.footX + offsetX;
    const footDrawY = leg.footY - leg.lift + offsetY;
    const ik = solveElevatedLongLegIK(hip.x, hip.y, footDrawX, footDrawY, leg);

    if (mode !== "MAIN") {
      ctx.beginPath();
      ctx.moveTo(hip.x, hip.y);
      ctx.lineTo(ik.k1x, ik.k1y);
      ctx.lineTo(ik.k2x, ik.k2y);
      ctx.lineTo(footDrawX, footDrawY);
      ctx.strokeStyle = mode === "RED"
        ? "rgba(255, 30, 86, 0.58)"
        : (mode === "CYAN" ? "rgba(56, 189, 248, 0.62)" : "rgba(245, 158, 11, 0.52)");
      ctx.lineWidth = 3.0 * s;
      ctx.stroke();
      return;
    }

    const { cEdge, cMid, cAccent, cHullFill, cDarkFill } = palette;

    // Glowing Foot-Claw Anchor Lock Ring when gripping a screen word/box!
    if (!leg.stepping && spider.state !== "LEAP_ATTACK") {
      ctx.save();
      ctx.strokeStyle = leg.gripped ? cAccent : "rgba(56, 189, 248, 0.42)";
      ctx.lineWidth = leg.gripped ? 1.8 : 1.1;
      ctx.beginPath();
      ctx.ellipse(footDrawX, footDrawY + 1, (leg.gripped ? 9.5 : 6.5) * s, (leg.gripped ? 5.2 : 3.6) * s, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (leg.gripped) {
        ctx.fillStyle = cAccent;
        ctx.beginPath();
        ctx.arc(footDrawX, footDrawY + 1, 2.2 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.fillStyle = cDarkFill;
    ctx.strokeStyle = cEdge;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(hip.x, hip.y, 5.0 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const drawSeg = (x1, y1, x2, y2, w1, w2) => {
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const len = dist(x1, y1, x2, y2);
      ctx.save();
      ctx.translate(x1, y1);
      ctx.rotate(ang);
      ctx.fillStyle = cHullFill;
      ctx.strokeStyle = cEdge;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(2 * s, -w1 * s);
      ctx.lineTo(len - 2 * s, -w2 * s);
      ctx.lineTo(len - 2 * s, w2 * s);
      ctx.lineTo(2 * s, w1 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = cAccent;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(4 * s, -(w1 + 1.8) * s);
      ctx.lineTo(len * 0.58, -(w1 + 1.8) * s);
      ctx.stroke();
      ctx.restore();
    };

    drawSeg(hip.x, hip.y, ik.k1x, ik.k1y, 4.4, 3.3);
    drawSeg(ik.k1x, ik.k1y, ik.k2x, ik.k2y, 3.6, 2.5);

    const sAng = Math.atan2(footDrawY - ik.k2y, footDrawX - ik.k2x);
    const sLen = dist(ik.k2x, ik.k2y, footDrawX, footDrawY);
    ctx.save();
    ctx.translate(ik.k2x, ik.k2y);
    ctx.rotate(sAng);
    ctx.fillStyle = cHullFill;
    ctx.strokeStyle = leg.gripped ? cAccent : cMid;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -3.0 * s);
    ctx.lineTo(sLen * 0.55, -1.9 * s);
    ctx.lineTo(sLen, 0);
    ctx.lineTo(sLen * 0.55, 1.9 * s);
    ctx.lineTo(0, 3.0 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    for (const [jx, jy, jr] of [[ik.k1x, ik.k1y, 4.6 * s], [ik.k2x, ik.k2y, 3.4 * s]]) {
      ctx.fillStyle = cDarkFill;
      ctx.strokeStyle = cEdge;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(jx, jy, jr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  function drawCockpitCoreHull(cx, cy, groundY, mode, palette) {
    const s = androidCfg.scale;
    const { cEdge, cMid, cAccent, cHullFill, cDarkFill, cScan } = palette;
    const over = isOverdriveActive();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);
    ctx.rotate(spider.angle);

    if (mode !== "MAIN") {
      ctx.strokeStyle = mode === "RED"
        ? "rgba(255, 30, 86, 0.62)"
        : (mode === "CYAN" ? "rgba(56, 189, 248, 0.65)" : "rgba(245, 158, 11, 0.55)");
      ctx.lineWidth = 1.8;
      ctx.strokeRect(-24, -22, 48, 44);
      ctx.restore();
      return;
    }

    if (over) {
      ctx.save();
      ctx.strokeStyle = "rgba(254, 240, 138, 0.75)";
      ctx.lineWidth = 1.7;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, 32 + Math.sin(spider.hoverPhase * 3) * 2.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const biteOffset = Math.sin(weapons.mandibleSnap * Math.PI * 3) * 5.2;
    for (const side of [-1, 1]) {
      ctx.strokeStyle = weapons.mandibleCharge > 0.15 ? "#ffd166" : cEdge;
      ctx.lineWidth = 1.7;
      const tipY = side * Math.max(2, 6 - Math.abs(biteOffset));
      ctx.beginPath();
      ctx.moveTo(19, side * 8);
      ctx.lineTo(28, side * (12 - Math.abs(biteOffset) * 0.45));
      ctx.lineTo(35, tipY);
      ctx.stroke();
    }

    for (const side of [-1, 1]) {
      ctx.fillStyle = cDarkFill;
      ctx.strokeStyle = cEdge;
      ctx.lineWidth = 1.4;
      ctx.fillRect(-19, side * 19 - 5, 13, 10);
      ctx.strokeRect(-19, side * 19 - 5, 13, 10);
    }

    ctx.beginPath();
    ctx.moveTo(-22, -10); ctx.lineTo(-12, -21); ctx.lineTo(8, -21);
    ctx.lineTo(22, -12); ctx.lineTo(25, 0); ctx.lineTo(22, 12);
    ctx.lineTo(8, 21); ctx.lineTo(-12, 21); ctx.lineTo(-22, 10);
    ctx.closePath();
    ctx.fillStyle = cHullFill;
    ctx.fill();
    ctx.strokeStyle = cEdge;
    ctx.lineWidth = 1.9;
    ctx.stroke();
    fillHologramScanlines(-24, -22, 50, 44, cScan);

    ctx.beginPath();
    ctx.moveTo(15, -6); ctx.lineTo(22, -4); ctx.lineTo(24, 0);
    ctx.lineTo(22, 4); ctx.lineTo(15, 6); ctx.lineTo(12, 0);
    ctx.closePath();
    ctx.fillStyle = eyeScanner.warningBlend > 0.45 ? "#ff1e56" : cAccent;
    ctx.fill();
    ctx.strokeStyle = "#fef3c7";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    const turretBase = localToWorld(-4, -2, cx, cy, spider.angle, s);
    ctx.translate(turretBase.x, turretBase.y);
    ctx.scale(s, s);
    ctx.rotate(weapons.turretAngle);
    ctx.fillStyle = cDarkFill;
    ctx.strokeStyle = cEdge;
    ctx.lineWidth = 1.5;
    ctx.fillRect(-8, -7, 16, 14);
    ctx.strokeRect(-8, -7, 16, 14);
    const recoilShift = -weapons.turretRecoil;
    ctx.strokeStyle = cMid;
    ctx.lineWidth = 1.6;
    for (const by of [-3.5, 3.5]) {
      ctx.beginPath();
      ctx.moveTo(8 + recoilShift, by);
      ctx.lineTo(24 + recoilShift, by);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHologramMechaSpider(offsetX, offsetY, mode) {
    const bodyBob = spider.state === "LEAP_ATTACK" ? 0 : Math.sin(spider.hoverPhase) * 2.0;
    const crouchDrop = apex.crouchAmount * 8 * androidCfg.scale;
    const cx = spider.x + offsetX;
    const cy = spider.y + bodyBob + crouchDrop - apex.leapArcHeight + offsetY;
    const groundY = spider.y + offsetY;

    const isWarn = eyeScanner.warningBlend > 0.45;
    const over = isOverdriveActive();
    const stealth = isStealthActive();
    const sk = getSkin();

    const palette = stealth ? {
      cEdge: "#94a3b8", cMid: "#cbd5e1", cAccent: "#38bdf8",
      cHullFill: "rgba(148, 163, 184, 0.05)", cDarkFill: "rgba(15, 23, 42, 0.14)", cScan: "rgba(148, 163, 184, 0.18)"
    } : over ? {
      cEdge: "#f59e0b", cMid: "#fef08a", cAccent: "#ff1e56",
      cHullFill: "rgba(245, 158, 11, 0.25)", cDarkFill: "rgba(65, 20, 10, 0.48)", cScan: "rgba(254, 240, 138, 0.38)"
    } : isWarn ? {
      cEdge: "#ff1e56", cMid: "#fb923c", cAccent: "#ffd166",
      cHullFill: "rgba(255, 30, 86, 0.22)", cDarkFill: "rgba(95, 15, 35, 0.45)", cScan: "rgba(255, 123, 0, 0.36)"
    } : {
      cEdge: sk.edge, cMid: sk.mid, cAccent: sk.accent,
      cHullFill: sk.hull, cDarkFill: sk.dark, cScan: sk.scan
    };

    ctx.save();
    ctx.globalAlpha = (mode === "MAIN" ? spider.flickerAlpha : 0.48) * (stealth ? 0.42 : 1.0);
    if (mode === "MAIN") ctx.globalCompositeOperation = "lighter";

    const backLegs = [];
    const frontLegs = [];
    for (const leg of spider.legs) {
      if (leg.footY < groundY - 6) backLegs.push(leg);
      else frontLegs.push(leg);
    }

    for (const leg of backLegs) drawSingleLongHydraulicLeg(leg, cx, cy, offsetX, offsetY, mode, palette);
    drawCockpitCoreHull(cx, cy, groundY, mode, palette);
    for (const leg of frontLegs) drawSingleLongHydraulicLeg(leg, cx, cy, offsetX, offsetY, mode, palette);

    ctx.restore();
  }

  function drawSpiderSliceGlitches(now) {
    const isWarn = eyeScanner.warningBlend > 0.45;
    const sk = getSkin();
    const span = 185 * androidCfg.scale;
    const count = glitchBurst > 0.85 ? 4 : 2;

    for (let i = 0; i < count; i++) {
      const sliceY = spider.y - apex.leapArcHeight + (Math.random() - 0.5) * 140 * androidCfg.scale;
      const sliceH = 6 + Math.random() * 14;
      const shiftX = (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 12);

      ctx.save();
      ctx.beginPath();
      ctx.rect(spider.x - span, sliceY, span * 2, sliceH);
      ctx.clip();
      drawHologramMechaSpider(shiftX, (Math.random() - 0.5) * 3, i % 2 === 0 ? "CYAN" : "RED");
      ctx.restore();

      // Glowing horizontal tear line across the spider
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = isWarn
        ? "rgba(255, 30, 86, 0.58)"
        : (i % 2 === 0 ? "rgba(56, 189, 248, 0.52)" : sk.scan);
      const barW = (75 + Math.random() * 120) * androidCfg.scale;
      ctx.fillRect(spider.x - barW * 0.5 + shiftX, sliceY + sliceH * 0.5, barW, 2.4);
      ctx.restore();
    }
  }

  function drawWeaponsFX() {
    for (const rb of mechaRailBeams) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = rb.alpha;
      ctx.strokeStyle = rb.color;
      ctx.lineWidth = 4.0;
      ctx.beginPath(); ctx.moveTo(rb.sx, rb.sy); ctx.lineTo(rb.tx, rb.ty); ctx.stroke();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(rb.sx, rb.sy); ctx.lineTo(rb.tx, rb.ty); ctx.stroke();
      ctx.restore();
    }
    for (const tr of mechaTracers) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = tr.alpha;
      ctx.strokeStyle = tr.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(tr.x - tr.vx * 0.025, tr.y - tr.vy * 0.025); ctx.lineTo(tr.x, tr.y); ctx.stroke();
      ctx.restore();
    }
    for (const ms of mechaMissiles) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      if (ms.trail.length > 1) {
        ctx.strokeStyle = "rgba(245, 158, 11, 0.78)";
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(ms.trail[0].x, ms.trail[0].y);
        for (let i = 1; i < ms.trail.length; i++) ctx.lineTo(ms.trail[i].x, ms.trail[i].y);
        ctx.stroke();
      }
      ctx.fillStyle = "#fef08a";
      ctx.beginPath(); ctx.arc(ms.x, ms.y, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  function drawScene(now) {
    ctx.clearRect(0, 0, W, H);
    const sk = getSkin();
    const isWarn = eyeScanner.warningBlend > 0.45;

    // 1. Real Screen Boxes & Words Glitch Layer!
    drawInfectedUiBoxes(now);

    for (const rf of glitchRifts) {
      ctx.save();
      ctx.globalAlpha = rf.alpha * 0.75;
      ctx.fillStyle = rf.color;
      ctx.fillRect(rf.x, rf.y, rf.w, rf.h);
      ctx.restore();
    }
    for (const sh of portalShards) {
      ctx.save();
      ctx.translate(sh.x, sh.y);
      ctx.rotate(sh.rot);
      ctx.fillStyle = sh.color;
      ctx.globalAlpha = sh.alpha * 0.44;
      ctx.beginPath();
      ctx.moveTo(0, -sh.size);
      ctx.lineTo(sh.size * 0.88, sh.size * 0.72);
      ctx.lineTo(-sh.size * 0.78, sh.size * 0.56);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    for (const vx of holoVoxels) {
      ctx.save(); ctx.globalAlpha = vx.alpha; ctx.fillStyle = vx.color;
      ctx.fillRect(vx.x, vx.y, vx.size, vx.size); ctx.restore();
    }
    for (const dp of devourParticles) {
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = dp.alpha; ctx.fillStyle = dp.color;
      ctx.fillRect(dp.x - dp.size * 0.5, dp.y - dp.size * 0.5, dp.size, dp.size); ctx.restore();
    }
    if (wordTarget) drawTargetLockRings(wordTarget);

    for (const sw of slamWaves) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = sw.alpha;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.ellipse(sw.x, sw.y + 8, sw.r, sw.r * 0.52, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    for (const rp of stepRipples) {
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.strokeStyle = sk.edge;
      ctx.globalAlpha = rp.alpha;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    drawEyeScannerCones();
    drawWeaponsFX();

    // 2. Heavy Spider-Verse Chromatic RGB Desync Clones
    const jitter = (Math.random() < (isWarn ? 0.78 : 0.48) ? 1 : 0) * (2.6 + glitchBurst * 7.2);
    if (jitter > 0 || glitchBurst > 0.22) {
      const shift = Math.max(2.6, jitter);
      drawHologramMechaSpider(-shift, (Math.random() - 0.5) * 4.2, "RED");
      drawHologramMechaSpider(shift, (Math.random() - 0.5) * 4.2, "AMBER");
    }

    drawHologramMechaSpider(0, 0, "MAIN");

    // 3. Horizontal Slice-Displacement Glitch Tears across Spider
    if (glitchBurst > 0.42 || Math.random() < (isWarn ? 0.55 : 0.30)) {
      drawSpiderSliceGlitches(now);
    }

    drawReconDrone();

    for (const cp of comicPops) {
      ctx.save();
      ctx.translate(cp.x, cp.y);
      ctx.rotate(cp.rot);
      ctx.scale(cp.scale, cp.scale);
      ctx.globalAlpha = cp.alpha;
      ctx.font = "900 17px Impact, sans-serif";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#040814";
      ctx.strokeText(cp.text, 0, 0);
      ctx.fillStyle = cp.color;
      ctx.fillText(cp.text, 0, 0);
      ctx.restore();
    }
  }

  // =========================================================================
  // ANDROID V8.1 BRIDGE APIs
  // =========================================================================
  window.applyAndroidConfig = function (cfg) {
    if (!cfg || typeof cfg !== "object") return;
    if (cfg.skin && SKIN_PALETTES[cfg.skin]) androidCfg.skin = cfg.skin;
    if (typeof cfg.scale === "number") androidCfg.scale = clamp(cfg.scale, 0.55, 1.35);
    if (typeof cfg.opacity === "number") {
      androidCfg.opacity = clamp(cfg.opacity, 0.35, 1.0);
      canvas.style.opacity = String(androidCfg.opacity);
    }
    if (typeof cfg.aggression === "number") androidCfg.aggression = cfg.aggression;
    if (typeof cfg.sound === "boolean") androidCfg.sound = cfg.sound;
    if (typeof cfg.haptics === "boolean") androidCfg.haptics = cfg.haptics;
    pushLog(`CFG: ${androidCfg.skin} ${Math.round(androidCfg.scale * 100)}%`);
  };

  window.updateAndroidTargets = function (arr) {
    if (Array.isArray(arr)) {
      realScreenTargets = arr;
    }
  };

  window.androidSpiderCmd = function (cmd) {
    if (cmd === "POUNCE") {
      huntBtn.click();
    } else if (cmd === "FIRE") {
      fireBtn.click();
    } else if (cmd === "GLITCH") {
      glitchBtn.click();
    } else if (cmd === "TOGGLE_HUD") {
      document.body.classList.toggle("android-hud-hidden");
    } else if (cmd === "OVERDRIVE") {
      activateOverdrive(performance.now(), "CHARGE OVERDRIVE!");
    } else if (cmd === "PAUSE") {
      isPaused = true;
      if (audioCtx && audioCtx.state === "running") audioCtx.suspend().catch(() => {});
    } else if (cmd === "RESUME") {
      isPaused = false;
      lastTime = performance.now();
      if (audioCtx && audioCtx.state === "suspended" && androidCfg.sound) audioCtx.resume().catch(() => {});
    }
  };

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(40, now - lastTime);
    lastTime = now;
    if (hudEnabled && !isPaused) {
      updateSpider(dt, now);
      drawScene(now);
    }
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();