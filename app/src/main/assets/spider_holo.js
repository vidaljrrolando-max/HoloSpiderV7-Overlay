(() => {
  "use strict";

  if (window.__CYBER_SPYDER_HOLO_LOADED__) return;
  window.__CYBER_SPYDER_HOLO_LOADED__ = true;

  const HUD_POS_KEY = "cyber_holo_hud_pos_v7";
  const WARNING_COOLDOWN_MS = 10000;
  const FOOT_MIN_SEPARATION = 46;
  const OVERDRIVE_THRESHOLD = 5;
  const OVERDRIVE_DURATION_MS = 8000;

  const EARTH_IDS = ["EARTH-42", "EARTH-1610B", "EARTH-65", "EARTH-928", "EARTH-50101", "EARTH-138"];
  const ANOMALY_TAGS = [
    "ANOMALY DETECTED",
    "SUSPICIOUS PREY",
    "CANON BREACH RISK",
    "UNAUTHORIZED DATA",
    "DIMENSIONAL GLITCH"
  ];
  const SUSPICIOUS_RE = /(error|warn|alert|hack|bug|password|token|secret|login|auth|delete|danger|admin|glitch|spider|anon|suspicious|virus|risk|breach|fail|key|root)/i;

  // =========================================================================
  // DOM OVERLAY SETUP (v7 APEX LONG-LEG MECHA HUD)
  // =========================================================================
  const scanlines = document.createElement("div");
  scanlines.id = "cyber-crt-scanlines";

  const hudBox = document.createElement("div");
  hudBox.id = "cyber-hud-box";
  hudBox.innerHTML = `
    <div id="cyber-hud-header" title="Drag to move HUD">
      <span class="cyber-hud-title"><span class="cyber-hud-grip">⠿</span> LYLA // APEX_SPYDER v7</span>
      <div class="cyber-hud-actions">
        <button id="cyber-btn-hunt" class="cyber-hud-btn" type="button" title="Random Far/Close Leap & Devour">POUNCE</button>
        <button id="cyber-btn-fire" class="cyber-hud-btn" type="button" title="Fire Turret & Mandible Lasers">FIRE</button>
        <button id="cyber-btn-glitch" class="cyber-hud-btn" type="button" title="Trigger Holo Desync">GLITCH</button>
        <button id="cyber-hud-toggle" class="cyber-hud-btn" type="button" title="Shortcut: Ctrl+Shift+H">HIDE</button>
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

  // =========================================================================
  // MATH & BOUNDS HELPERS
  // =========================================================================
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

  function localToWorld(lx, ly, sx, sy, ang) {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    return { x: sx + lx * c - ly * s, y: sy + lx * s + ly * c };
  }

  function getDocBounds() {
    return {
      docW: Math.max(document.documentElement.scrollWidth, W),
      docH: Math.max(document.documentElement.scrollHeight, H)
    };
  }

  // =========================================================================
  // HUD DRAG, RESIZE & LOGGING
  // =========================================================================
  function clampHudPosition(left, top) {
    const rect = hudBox.getBoundingClientRect();
    const boxW = rect.width || 390;
    const boxH = rect.height || 160;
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
      try {
        localStorage.setItem(HUD_POS_KEY, JSON.stringify(pos));
      } catch {}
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
    try {
      hudHeader.setPointerCapture?.(e.pointerId);
    } catch {}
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
    `[HOST] ${location.hostname || "LOCAL"}`,
    "[APEX v7] RANDOM FAR/CLOSE POUNCE + DEVOUR ONLINE",
    "[SYSTEMS] DRONE + SLAM + OVERDRIVE + STEALTH READY"
  ];

  function pushLog(msg) {
    const ts = new Date().toTimeString().slice(0, 8);
    logLines.push(`[${ts}] ${msg}`);
    if (logLines.length > 5) logLines.shift();
    logsEl.textContent = logLines.join("\n");
  }
  logsEl.textContent = logLines.join("\n");

  // =========================================================================
  // TYPING PROTECTION
  // =========================================================================
  const typingState = {
    activeEl: null,
    lastTypedAt: 0,
    caretRectDoc: null
  };

  function isEditableElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.closest?.("#cyber-hud-box")) return false;
    const tag = el.tagName;
    if (tag === "TEXTAREA" || tag === "SELECT" || tag === "OPTION") return true;
    if (tag === "INPUT") {
      const t = (el.type || "text").toLowerCase();
      return !["button", "submit", "reset", "checkbox", "radio", "range", "color", "file", "image", "hidden"].includes(t);
    }
    if (el.isContentEditable) return true;
    return Boolean(el.closest?.("[contenteditable]:not([contenteditable='false']), [role='textbox']"));
  }

  function resolveEditableRoot(el) {
    if (!el || el.nodeType !== 1) return null;
    if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") return el;
    const ce = el.closest?.("[contenteditable]:not([contenteditable='false']), [role='textbox']");
    return ce || (isEditableElement(el) ? el : null);
  }

  function isNodeInsideEditable(node) {
    const el = node?.nodeType === 1 ? node : node?.parentElement;
    if (!el) return false;
    if (isEditableElement(el)) return true;
    return Boolean(el.closest?.("input, textarea, select, option, [contenteditable]:not([contenteditable='false']), [role='textbox']"));
  }

  function captureCaretRectDoc(el) {
    try {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0).cloneRange();
        if (el?.contains(range.startContainer)) {
          if (range.startContainer.nodeType === Node.TEXT_NODE) {
            const txt = range.startContainer.textContent || "";
            let s = range.startOffset;
            let e = range.startOffset;
            while (s > 0 && /\S/.test(txt[s - 1])) s--;
            while (e < txt.length && /\S/.test(txt[e])) e++;
            range.setStart(range.startContainer, s);
            range.setEnd(range.startContainer, e);
          }
          const rects = range.getClientRects();
          const rect = rects.length > 0 ? rects[0] : range.getBoundingClientRect();
          if (rect && (rect.width > 0 || rect.height > 0)) {
            return {
              left: rect.left + window.scrollX - 46,
              top: rect.top + window.scrollY - 30,
              right: rect.right + window.scrollX + 46,
              bottom: rect.bottom + window.scrollY + 30
            };
          }
        }
      }
    } catch {}
    return null;
  }

  function recordTypingEvent(target) {
    const root = resolveEditableRoot(target);
    if (!root) return;
    typingState.activeEl = root;
    typingState.lastTypedAt = performance.now();
    typingState.caretRectDoc = captureCaretRectDoc(root);
  }

  window.addEventListener("keydown", (e) => {
    const target = e.target || document.activeElement;
    if (isEditableElement(target)) {
      if (e.key.length === 1 || e.key === "Backspace" || e.key === "Delete" || e.key === "Enter" || e.key === " ") {
        recordTypingEvent(target);
      }
    }
  }, true);

  window.addEventListener("input", (e) => {
    const target = e.target || document.activeElement;
    if (isEditableElement(target)) recordTypingEvent(target);
  }, true);

  window.addEventListener("compositionupdate", (e) => {
    const target = e.target || document.activeElement;
    if (isEditableElement(target)) recordTypingEvent(target);
  }, true);

  window.addEventListener("focusin", (e) => {
    const root = resolveEditableRoot(e.target);
    if (root) typingState.activeEl = root;
  }, true);

  function getProtectedTypingRectDoc(now) {
    const el = typingState.activeEl;
    if (!el || !el.isConnected) return null;

    const isFocused = document.activeElement === el || el.contains(document.activeElement);
    const recentlyTyped = (now - typingState.lastTypedAt) < 5500;
    if (!recentlyTyped && (!isFocused || typingState.lastTypedAt === 0)) return null;

    if (isFocused && el.isContentEditable) {
      const liveCaret = captureCaretRectDoc(el);
      if (liveCaret) typingState.caretRectDoc = liveCaret;
    }

    const r = el.getBoundingClientRect();
    if (!r || r.width < 2 || r.height < 2) return typingState.caretRectDoc;

    if (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || r.height <= 260) {
      return {
        left: r.left + window.scrollX - 24,
        top: r.top + window.scrollY - 20,
        right: r.right + window.scrollX + 24,
        bottom: r.bottom + window.scrollY + 20
      };
    }

    if (typingState.caretRectDoc) {
      return {
        left: typingState.caretRectDoc.left - 110,
        top: typingState.caretRectDoc.top - 45,
        right: typingState.caretRectDoc.right + 110,
        bottom: typingState.caretRectDoc.bottom + 45
      };
    }

    return {
      left: r.left + window.scrollX - 20,
      top: r.top + window.scrollY - 20,
      right: r.right + window.scrollX + 20,
      bottom: r.bottom + window.scrollY + 20
    };
  }

  function isPointInRect(x, y, rect, pad = 0) {
    return Boolean(
      rect &&
      x >= rect.left - pad &&
      x <= rect.right + pad &&
      y >= rect.top - pad &&
      y <= rect.bottom + pad
    );
  }

  function isViewPointInsideEditable(vx, vy) {
    if (vx < 0 || vx > W || vy < 0 || vy > H) return false;
    return isNodeInsideEditable(document.elementFromPoint(vx, vy));
  }

  function pushPointOutsideRect(x, y, rect, margin = 22) {
    if (!isPointInRect(x, y, rect)) return { x, y };
    const dLeft = Math.abs(x - rect.left);
    const dRight = Math.abs(rect.right - x);
    const dTop = Math.abs(y - rect.top);
    const dBottom = Math.abs(rect.bottom - y);
    const minD = Math.min(dLeft, dRight, dTop, dBottom);

    const { docW, docH } = getDocBounds();
    if (minD === dTop) return { x: clamp(x, 30, docW - 30), y: clamp(rect.top - margin, 30, docH - 30) };
    if (minD === dBottom) return { x: clamp(x, 30, docW - 30), y: clamp(rect.bottom + margin, 30, docH - 30) };
    if (minD === dLeft) return { x: clamp(rect.left - margin, 30, docW - 30), y: clamp(y, 30, docH - 30) };
    return { x: clamp(rect.right + margin, 30, docW - 30), y: clamp(y, 30, docH - 30) };
  }

  // =========================================================================
  // WORD INFECTION, DATA DEVOUR & HUD TOGGLE
  // =========================================================================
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

  function clearAllInfectedWords() {
    for (const span of Array.from(infectedWords.keys())) {
      unwrapWordWrapper(span);
    }
  }

  function setHudState(state) {
    hudEnabled = state;
    scanlines.style.display = hudEnabled ? "block" : "none";
    hudBox.style.display = hudEnabled ? "block" : "none";
    canvas.style.display = hudEnabled ? "block" : "none";
    if (!hudEnabled) {
      ctx.clearRect(0, 0, W, H);
      clearAllInfectedWords();
      hudBox.classList.remove("cyber-hud-warning", "cyber-hud-overdrive", "cyber-hud-stealth");
      scanlines.classList.remove("cyber-scanlines-warning", "cyber-scanlines-overdrive");
    } else {
      if (hudBox.style.top && hudBox.style.top !== "auto") {
        const rect = hudBox.getBoundingClientRect();
        applyHudPosition(rect.left, rect.top, false);
      }
      pushLog("LYLA: MK-VIII Apex Predator online.");
    }
  }

  toggleHudBtn.addEventListener("click", () => setHudState(false));
  window.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "h") {
      e.preventDefault();
      setHudState(!hudEnabled);
    }
  });

  // =========================================================================
  // FX, WEAPON ARRAYS & v7 APEX SKILL STATES
  // =========================================================================
  const mouse = {
    clientX: W * 0.5,
    clientY: H * 0.4,
    docX: W * 0.5 + window.scrollX,
    docY: H * 0.4 + window.scrollY,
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
  let glitchBurst = 0.28;

  const eyeScanner = {
    range: 390,
    halfCone: 0.48,
    sweepOffset: 0,
    sweepPhase: 0,
    scanWave: 0,
    nextSampleAt: performance.now() + 850,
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

  // v7 Apex Predator State (Skills 1 - 6)
  const apex = {
    eatenCount: 0,
    overdriveUntil: 0,
    stealthUntil: 0,
    crouchAmount: 0,
    leapArcHeight: 0,
    leapData: null,      // Active ballistic pounce-leap trajectory
    pendingPrey: null,   // Target queued for Crouch -> Leap -> Devour
    devourUntil: 0,
    lastPounceAt: 0
  };

  // Skill 5: Orbiting Recon Holo-Drone
  const drone = {
    x: window.scrollX + W * 0.5 + 55,
    y: window.scrollY + H * 0.42 - 48,
    orbitPhase: 0,
    angle: 0,
    scanBeamTo: null,
    nextPingAt: performance.now() + 1800
  };

  function isOverdriveActive(now = performance.now()) {
    return now < apex.overdriveUntil;
  }

  function isStealthActive(now = performance.now()) {
    return now < apex.stealthUntil;
  }

  function spawnHoloVoxel(docX, docY, count = 2) {
    const colors = eyeScanner.warningBlend > 0.45
      ? ["#ff1e56", "#ff7b00", "#ffd166", "#ffffff"]
      : (isOverdriveActive()
        ? ["#f59e0b", "#fef08a", "#ff1e56", "#38bdf8"]
        : ["#38bdf8", "#00f0ff", "#f59e0b", "#e0f2fe"]);
    for (let i = 0; i < count; i++) {
      holoVoxels.push({
        x: docX + (Math.random() - 0.5) * 42,
        y: docY + (Math.random() - 0.5) * 30,
        vx: (Math.random() - 0.5) * 32,
        vy: -18 - Math.random() * 34,
        size: 2.2 + Math.random() * 3.4,
        alpha: 0.9,
        color: colors[Math.floor(Math.random() * colors.length)]
      });
    }
    if (holoVoxels.length > 85) holoVoxels.splice(0, holoVoxels.length - 85);
  }

  function spawnDevourStream(fromX, fromY, count = 16) {
    const colors = ["#38bdf8", "#fef08a", "#f59e0b", "#ff1e56", "#e0f2fe"];
    for (let i = 0; i < count; i++) {
      const spreadAng = Math.random() * Math.PI * 2;
      const spreadSpd = 40 + Math.random() * 90;
      devourParticles.push({
        x: fromX + (Math.random() - 0.5) * 26,
        y: fromY + (Math.random() - 0.5) * 14,
        vx: Math.cos(spreadAng) * spreadSpd,
        vy: Math.sin(spreadAng) * spreadSpd - 20,
        size: 2.5 + Math.random() * 3.5,
        alpha: 1.0,
        color: colors[Math.floor(Math.random() * colors.length)]
      });
    }
    if (devourParticles.length > 75) devourParticles.splice(0, devourParticles.length - 75);
  }

  function spawnComicPop(docX, docY, text, color = "#38bdf8") {
    comicPops.push({
      x: docX + (Math.random() - 0.5) * 18,
      y: docY - 24,
      vy: -26,
      text,
      color,
      rot: (Math.random() - 0.5) * 0.25,
      alpha: 1.0,
      scale: 0.72
    });
    if (comicPops.length > 9) comicPops.shift();
  }

  function spawnGlitchRifts(docX, docY, count = 6) {
    for (let i = 0; i < count; i++) {
      glitchRifts.push({
        x: docX + (Math.random() - 0.5) * 200,
        y: docY + (Math.random() - 0.5) * 140,
        w: 28 + Math.random() * 90,
        h: 2 + Math.random() * 8,
        alpha: 0.88,
        color: eyeScanner.warningBlend > 0.45
          ? (Math.random() < 0.65 ? "#ff1e56" : "#ff7b00")
          : (Math.random() < 0.6 ? "#38bdf8" : "#f59e0b")
      });
    }
    if (glitchRifts.length > 28) glitchRifts.splice(0, glitchRifts.length - 28);
  }

  function spawnShards(docX, docY, count = 8) {
    const palette = eyeScanner.warningBlend > 0.45
      ? ["#ff1e56", "#ff7b00", "#ffd166", "#ff003c"]
      : ["#38bdf8", "#00f0ff", "#f59e0b", "#bae6fd"];
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.7;
      const radius = 12 + Math.random() * 36;
      portalShards.push({
        x: docX + Math.cos(ang) * radius,
        y: docY + Math.sin(ang) * radius,
        vx: Math.cos(ang) * (15 + Math.random() * 24),
        vy: Math.sin(ang) * (15 + Math.random() * 24) - 12,
        size: 8 + Math.random() * 10,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 2.5,
        color: palette[Math.floor(Math.random() * palette.length)],
        alpha: 0.9
      });
    }
    if (portalShards.length > 42) portalShards.splice(0, portalShards.length - 42);
  }

  // =========================================================================
  // WORD DETECTION, EXCLUSIVE OCCUPANCY LOCK & DATA DEVOUR
  // =========================================================================
  function getWordInfoAtView(vx, vy, allowEditable = false) {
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
    if (!allowEditable && isNodeInsideEditable(range.startContainer)) return null;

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
    if (rect.width <= 2 || rect.height <= 2 || rect.width >= 320 || rect.height >= 96) return null;

    const docX = rect.left + window.scrollX + rect.width * 0.5;
    const docY = rect.top + window.scrollY + rect.height * 0.5;
    const protectedRect = getProtectedTypingRectDoc(performance.now());
    if (!allowEditable && isPointInRect(docX, docY, protectedRect)) return null;

    let charX = rect.left + rect.width * 0.5;
    let charY = rect.top + rect.height * 0.5;
    if (range.startOffset < text.length && /\S/.test(text[range.startOffset])) {
      const charRange = document.createRange();
      charRange.setStart(range.startContainer, range.startOffset);
      charRange.setEnd(range.startContainer, Math.min(text.length, range.startOffset + 1));
      const cr = charRange.getBoundingClientRect();
      if (cr.width > 0 && cr.height > 0) {
        charX = cr.left + cr.width * 0.5;
        charY = cr.top + cr.height * 0.5;
      }
    }

    const nodeId = getTextNodeId(range.startContainer);
    const wordKey = `${nodeId}:${start}:${end}`;

    return {
      range: wordRange,
      wordKey,
      docX,
      docY,
      gripDocX: charX + window.scrollX,
      gripDocY: charY + window.scrollY,
      docRect: {
        left: rect.left + window.scrollX,
        top: rect.top + window.scrollY,
        right: rect.right + window.scrollX,
        bottom: rect.bottom + window.scrollY,
        width: rect.width,
        height: rect.height
      },
      label: word.slice(0, 16),
      fullWord: word,
      isSuspicious: SUSPICIOUS_RE.test(word),
      earthId: EARTH_IDS[Math.floor(Math.random() * EARTH_IDS.length)]
    };
  }

  function isSpotOccupiedByOtherLeg(wordKey, x, y, myLegIndex) {
    for (let j = 0; j < spider.legs.length; j++) {
      if (j === myLegIndex) continue;
      const other = spider.legs[j];
      if (wordKey && other.occupiedWordKey && other.occupiedWordKey === wordKey) {
        return true;
      }
      if (other.occupiedWordRect && isPointInRect(x, y, other.occupiedWordRect, 8)) {
        return true;
      }
      if (dist(x, y, other.footX, other.footY) < FOOT_MIN_SEPARATION) {
        return true;
      }
      if (other.stepping && dist(x, y, other.targetX, other.targetY) < FOOT_MIN_SEPARATION) {
        return true;
      }
    }
    return false;
  }

  function findRandomVisibleWord(minDist = 75, maxDist = 880, preferSuspicious = true) {
    const hudRect = hudEnabled ? hudBox.getBoundingClientRect() : null;
    let fallback = null;

    for (let attempt = 0; attempt < 30; attempt++) {
      const vx = 48 + Math.random() * Math.max(40, W - 96);
      const vy = 48 + Math.random() * Math.max(40, H - 96);
      if (hudRect && vx >= hudRect.left - 16 && vx <= hudRect.right + 16 && vy >= hudRect.top - 16 && vy <= hudRect.bottom + 16) {
        continue;
      }
      const info = getWordInfoAtView(vx, vy, false);
      if (!info) continue;
      const d = dist(spider.x, spider.y, info.docX, info.docY);
      if (d < minDist || d > maxDist) continue;
      if (preferSuspicious && info.isSuspicious) return info;
      if (!fallback) fallback = info;
    }
    return fallback;
  }

  function infectWordAtDoc(docX, docY) {
    if (!hudEnabled) return null;
    const now = performance.now();
    const protectedRect = getProtectedTypingRectDoc(now);
    if (isPointInRect(docX, docY, protectedRect)) return null;

    const vx = docX - window.scrollX;
    const vy = docY - window.scrollY;
    if (isViewPointInsideEditable(vx, vy)) return null;

    const info = getWordInfoAtView(vx, vy, false);
    if (!info?.range) return null;

    const textNode = info.range.startContainer;
    const parentEl = textNode?.parentElement;
    if (!parentEl || isNodeInsideEditable(parentEl)) return null;
    if (parentEl.closest("#cyber-hud-box, .cyber-devoured-word, input, textarea, select, option, script, style, noscript, svg, [contenteditable], [role='textbox']")) {
      return null;
    }

    const existing = parentEl.closest(".cyber-glitched-word");
    if (existing) {
      const entry = infectedWords.get(existing);
      if (entry?.timeoutId) clearTimeout(entry.timeoutId);
      existing.classList.remove("cyber-glitched-active");
      void existing.offsetWidth;
      existing.classList.add("cyber-glitched-active");
      infectedWords.set(existing, {
        timeoutId: setTimeout(() => unwrapWordWrapper(existing), 1550)
      });
      return info.label;
    }

    if (infectedWords.size >= 16) {
      const oldest = infectedWords.keys().next().value;
      if (oldest) unwrapWordWrapper(oldest);
    }

    const span = document.createElement("span");
    span.className = "cyber-glitched-word cyber-glitched-active";
    span.dataset.text = info.fullWord || info.label;
    span.style.setProperty("--cyber-scale", (1.32 + Math.random() * 0.2).toFixed(2));
    span.style.setProperty("--cyber-skew", `${((Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() * 7)).toFixed(1)}deg`);

    try {
      info.range.surroundContents(span);
    } catch {
      return null;
    }

    infectedWords.set(span, {
      timeoutId: setTimeout(() => unwrapWordWrapper(span), 1550)
    });
    return info.label;
  }

  // SKILL 2: DATA DEVOUR (Bite, shrink-dissolve, & absorb pixels into core)
  function devourWordAtDoc(docX, docY) {
    if (!hudEnabled) return null;
    const now = performance.now();
    const protectedRect = getProtectedTypingRectDoc(now);
    if (isPointInRect(docX, docY, protectedRect)) return null;

    const vx = docX - window.scrollX;
    const vy = docY - window.scrollY;
    if (isViewPointInsideEditable(vx, vy)) return null;

    const info = getWordInfoAtView(vx, vy, false);
    if (!info?.range) return null;

    const textNode = info.range.startContainer;
    const parentEl = textNode?.parentElement;
    if (!parentEl || isNodeInsideEditable(parentEl)) return null;
    if (parentEl.closest("#cyber-hud-box, input, textarea, select, option, script, style, noscript, svg, [contenteditable], [role='textbox']")) {
      return null;
    }

    // If already wrapped by infect, unwrap first so devour can wrap cleanly
    const existing = parentEl.closest(".cyber-glitched-word, .cyber-devoured-word");
    if (existing) unwrapWordWrapper(existing);

    const freshInfo = getWordInfoAtView(vx, vy, false);
    if (!freshInfo?.range) return null;

    if (infectedWords.size >= 16) {
      const oldest = infectedWords.keys().next().value;
      if (oldest) unwrapWordWrapper(oldest);
    }

    const span = document.createElement("span");
    span.className = "cyber-devoured-word";
    try {
      freshInfo.range.surroundContents(span);
    } catch {
      spawnDevourStream(freshInfo.docX, freshInfo.docY, 14);
      return freshInfo;
    }

    infectedWords.set(span, {
      timeoutId: setTimeout(() => unwrapWordWrapper(span), 1480)
    });

    spawnDevourStream(freshInfo.docX, freshInfo.docY, 18);
    return freshInfo;
  }

  function refreshTargetRect() {
    if (!wordTarget?.range) return false;
    try {
      if (isNodeInsideEditable(wordTarget.range.startContainer)) return false;
      let rect = wordTarget.range.getBoundingClientRect();
      if (!rect || rect.width < 1 || rect.height < 1) {
        const reacquired = getWordInfoAtView(wordTarget.docX - window.scrollX, wordTarget.docY - window.scrollY, false);
        if (!reacquired) return false;
        wordTarget.range = reacquired.range;
        rect = wordTarget.range.getBoundingClientRect();
        if (!rect || rect.width < 1 || rect.height < 1) return false;
      }
      wordTarget.docRect = {
        left: rect.left + window.scrollX,
        top: rect.top + window.scrollY,
        right: rect.right + window.scrollX,
        bottom: rect.bottom + window.scrollY,
        width: rect.width,
        height: rect.height
      };
      wordTarget.docX = wordTarget.docRect.left + rect.width * 0.5;
      wordTarget.docY = wordTarget.docRect.top + rect.height * 0.5;
      return !isPointInRect(wordTarget.docX, wordTarget.docY, getProtectedTypingRectDoc(performance.now()));
    } catch {
      return false;
    }
  }

  // =========================================================================
  // EYE / LIDAR SCANNER -> TRIGGERS RANDOM FAR / CLOSE POUNCE & DEVOUR
  // =========================================================================
  function triggerSpiderVerseWarning(targetInfo, now, force = false) {
    if (!force && now - eyeScanner.lastWarningTriggeredAt < WARNING_COOLDOWN_MS) {
      return false;
    }

    eyeScanner.lastWarningTriggeredAt = now;
    const duration = 2800 + Math.random() * 800;
    eyeScanner.warningUntil = now + duration;

    const tag = ANOMALY_TAGS[Math.floor(Math.random() * ANOMALY_TAGS.length)];
    eyeScanner.lockedTarget = {
      ...targetInfo,
      tag,
      isAnomaly: true,
      expiresAt: eyeScanner.warningUntil
    };

    glitchBurst = Math.max(glitchBurst, 1.65);
    spawnGlitchRifts(targetInfo.docX, targetInfo.docY, 8);
    spawnShards(targetInfo.docX, targetInfo.docY, 10);
    spawnHoloVoxel(targetInfo.docX, targetInfo.docY, 12);
    spawnComicPop(targetInfo.docX, targetInfo.docY - 10, "PREY LOCK!", "#ff1e56");
    pushLog(`SCAN [${tag}] "${targetInfo.label}"`);

    // Immediately initiate random Far or Close Pounce-Leap to attack & eat!
    initiateRandomPounceAttack(targetInfo, "RANDOM");
    return true;
  }

  function sampleEyeScanner(now) {
    const scanCenterAng = spider.angle + eyeScanner.sweepOffset;
    const baseEyeOrigin = localToWorld(22, 0, spider.x, spider.y, spider.angle);

    let picked = null;
    for (let attempt = 0; attempt < 6; attempt++) {
      const rDist = 70 + Math.random() * (eyeScanner.range - 70);
      const rAng = scanCenterAng + (Math.random() - 0.5) * eyeScanner.halfCone * 1.8;
      const sx = baseEyeOrigin.x + Math.cos(rAng) * rDist;
      const sy = baseEyeOrigin.y + Math.sin(rAng) * rDist;
      const vx = sx - window.scrollX;
      const vy = sy - window.scrollY;
      if (vx < 10 || vx > W - 10 || vy < 10 || vy > H - 10) continue;

      const wordHit = getWordInfoAtView(vx, vy, false);
      if (wordHit) {
        picked = {
          ...wordHit,
          width: Math.max(40, wordHit.docRect.width + 14),
          height: Math.max(24, wordHit.docRect.height + 10),
          label: wordHit.label.toUpperCase()
        };
        break;
      }
    }

    if (!picked) return;

const canWarn = (now - eyeScanner.lastWarningTriggeredAt) >= WARNING_COOLDOWN_MS;
    const isSuspicious = picked.isSuspicious || SUSPICIOUS_RE.test(picked.label);

    if (isSuspicious) {
      if (canWarn) {
        triggerSpiderVerseWarning(picked, now, false);
      } else {
        // Kahit naka-cooldown ang red warning banner, pwedeng talunan pa rin basta suspicious!
        const pounceCd = isOverdriveActive(now) ? 2200 : 3800;
        if (now - apex.lastPounceAt > pounceCd) {
          initiateRandomPounceAttack(picked, "RANDOM");
        }
      }
    } else {
      // Ordinary text lang: i-scan lang nang tahimik, WALANG talon!
      eyeScanner.lockedTarget = {
        ...picked,
        tag: "LIDAR_OK",
        isAnomaly: false,
        expiresAt: now + 1100
      };
      spawnHoloVoxel(picked.docX, picked.docY, 4);
    }
  }

  // =========================================================================
  // INPUT LISTENERS
  // =========================================================================
  window.addEventListener("mousemove", (e) => {
    const newDocX = e.clientX + window.scrollX;
    const newDocY = e.clientY + window.scrollY;
    mouse.speed = Math.hypot(newDocX - mouse.docX, newDocY - mouse.docY);
    mouse.clientX = e.clientX;
    mouse.clientY = e.clientY;
    mouse.docX = newDocX;
    mouse.docY = newDocY;
    mouse.lastMove = performance.now();
  }, { passive: true });

  window.addEventListener("scroll", () => {
    mouse.docX = mouse.clientX + window.scrollX;
    mouse.docY = mouse.clientY + window.scrollY;
  }, { passive: true });

  window.addEventListener("mousedown", (e) => {
    if (!hudEnabled) return;
    if (e.target.closest("#cyber-hud-box") || isNodeInsideEditable(e.target)) return;
    const info = getWordInfoAtView(e.clientX, e.clientY, false);
    if (info) {
      initiateRandomPounceAttack(info, "RANDOM");
    } else {
      crawlToPoint(e.clientX + window.scrollX, e.clientY + window.scrollY, "FAST_CRAWL", 2200);
      pushLog("NAV: Fast crawling to cursor.");
    }
  }, true);

  huntBtn.addEventListener("click", () => {
    if (!hudEnabled) return;
    const targetWord = findRandomVisibleWord(75, 950, true);
    if (targetWord) {
      initiateRandomPounceAttack(targetWord, "RANDOM");
    } else {
      crawlToPoint(window.scrollX + W * 0.5, window.scrollY + H * 0.45, "FAST_CRAWL", 1800);
      pushLog("HUNT: Patrol sweep toward viewport.");
    }
  });

  fireBtn.addEventListener("click", () => {
    if (!hudEnabled) return;
    const now = performance.now();
    const tx = eyeScanner.lockedTarget?.docX || wordTarget?.docX || mouse.docX;
    const ty = eyeScanner.lockedTarget?.docY || wordTarget?.docY || mouse.docY;
    fireMechaWeapons(tx, ty, now, true);
    pushLog("WEAPONS: Full Mecha Salvo!");
  });

  glitchBtn.addEventListener("click", () => {
    const now = performance.now();
    eyeScanner.lastWarningTriggeredAt = now;
    eyeScanner.warningUntil = now + 2400;
    glitchBurst = 1.9;
    spawnShards(spider.x, spider.y, 12);
    spawnGlitchRifts(spider.x, spider.y, 10);
    spawnHoloVoxel(spider.x, spider.y, 16);
    spawnComicPop(spider.x, spider.y, "DESYNC!", "#ff1e56");
    pushLog("ALERT: HOLOGRAM SIGNAL DESYNC!");
  });
// =========================================================================
  // MK-VIII LONG-LEG RIG (SECTOR-LOCKED, NON-SHRINKING, ANTI-TANGLE)
  // =========================================================================
  const spider = {
    x: window.scrollX + W * 0.5,
    y: window.scrollY + H * 0.44,
    vx: 0,
    vy: 0,
    angle: 0.15,
    hoverPhase: 0,
    ringAngle: 0,
    scanOffset: 0,
    flickerAlpha: 0.94,
    state: "PATROL_WORDS",
    stateTimer: 1100,
    destX: window.scrollX + W * 0.5,
    destY: window.scrollY + H * 0.44,
    legs: []
  };

  // Strict non-overlapping angular sectors per leg (guaranteed no tangling)
  const legConfigs = [
    // LEFT SIDE (side: -1)
    { side: -1, hipX:  16, hipY: -14, restAng: -0.54, sectorMin: -0.82, sectorMax: -0.26, restR: 124, minReach: 86, maxReach: 162, archOut: -16, archUp: 42, group: 0 },
    { side: -1, hipX:   6, hipY: -18, restAng: -1.16, sectorMin: -1.44, sectorMax: -0.88, restR: 136, minReach: 92, maxReach: 174, archOut: -14, archUp: 48, group: 1 },
    { side: -1, hipX:  -6, hipY: -18, restAng: -1.82, sectorMin: -2.10, sectorMax: -1.52, restR: 136, minReach: 92, maxReach: 174, archOut:  14, archUp: 48, group: 0 },
    { side: -1, hipX: -16, hipY: -14, restAng: -2.44, sectorMin: -2.74, sectorMax: -2.16, restR: 128, minReach: 88, maxReach: 166, archOut:  16, archUp: 42, group: 1 },
    // RIGHT SIDE (side: +1)
    { side:  1, hipX:  16, hipY:  14, restAng:  0.54, sectorMin:  0.26, sectorMax:  0.82, restR: 124, minReach: 86, maxReach: 162, archOut:  16, archUp: 42, group: 1 },
    { side:  1, hipX:   6, hipY:  18, restAng:  1.16, sectorMin:  0.88, sectorMax:  1.44, restR: 136, minReach: 92, maxReach: 174, archOut:  14, archUp: 48, group: 0 },
    { side:  1, hipX:  -6, hipY:  18, restAng:  1.82, sectorMin:  1.52, sectorMax:  2.10, restR: 136, minReach: 92, maxReach: 174, archOut: -14, archUp: 48, group: 1 },
    { side:  1, hipX: -16, hipY:  14, restAng:  2.44, sectorMin:  2.16, sectorMax:  2.74, restR: 128, minReach: 88, maxReach: 166, archOut: -16, archUp: 42, group: 0 }
  ];

  function getLegRestWorld(leg, cx = spider.x, cy = spider.y, rScale = 1.0) {
    const hip = localToWorld(leg.hipX, leg.hipY, cx, cy, spider.angle);
    const ang = spider.angle + leg.restAng;
    const rad = clamp(leg.restR * rScale, leg.minReach, leg.maxReach);
    return {
      x: hip.x + Math.cos(ang) * rad,
      y: hip.y + Math.sin(ang) * rad
    };
  }

  function clampFootToSectorAndReach(leg, targetX, targetY) {
    const hip = localToWorld(leg.hipX, leg.hipY, spider.x, spider.y, spider.angle);
    const dx = targetX - hip.x;
    const dy = targetY - hip.y;
    const rawDist = Math.hypot(dx, dy) || 0.001;
    const rawWorldAng = Math.atan2(dy, dx);

    const relAng = angleDiff(spider.angle, rawWorldAng);
    const clampedRelAng = clamp(relAng, leg.sectorMin, leg.sectorMax);
    const clampedDist = clamp(rawDist, leg.minReach, leg.maxReach);
    const finalAng = spider.angle + clampedRelAng;

    return {
      x: hip.x + Math.cos(finalAng) * clampedDist,
      y: hip.y + Math.sin(finalAng) * clampedDist,
      wasClamped: rawDist > leg.maxReach || rawDist < leg.minReach || Math.abs(relAng - clampedRelAng) > 0.03
    };
  }

  function findExclusiveWordGrip(leg, legIndex, idealX, idealY) {
    const now = performance.now();
    const protectedRect = getProtectedTypingRectDoc(now);
    const safePt = pushPointOutsideRect(idealX, idealY, protectedRect, 22);
    const sectorPt = clampFootToSectorAndReach(leg, safePt.x, safePt.y);

    const searchOffsets = [
      [0, 0], [18, 0], [-18, 0], [0, -14], [0, 14],
      [26, -16], [-26, 16], [26, 16], [-26, -16], [36, 0], [-36, 0]
    ];

    for (const [ox, oy] of searchOffsets) {
      const cand = clampFootToSectorAndReach(leg, sectorPt.x + ox, sectorPt.y + oy);
      const vx = cand.x - window.scrollX;
      const vy = cand.y - window.scrollY;
      if (isViewPointInsideEditable(vx, vy)) continue;

      const hit = getWordInfoAtView(vx, vy, false);
      if (!hit?.range) continue;
      if (isPointInRect(hit.gripDocX, hit.gripDocY, protectedRect, 6)) continue;

      const gripCheck = clampFootToSectorAndReach(leg, hit.gripDocX, hit.gripDocY);
      if (dist(gripCheck.x, gripCheck.y, hit.gripDocX, hit.gripDocY) > 10) continue;

      if (isSpotOccupiedByOtherLeg(hit.wordKey, hit.gripDocX, hit.gripDocY, legIndex)) {
        continue;
      }

      return {
        x: hit.gripDocX,
        y: hit.gripDocY,
        wordKey: hit.wordKey,
        wordRect: hit.docRect,
        grippedWord: hit.label
      };
    }

    for (const [ox, oy] of searchOffsets) {
      const cand = clampFootToSectorAndReach(leg, sectorPt.x + ox, sectorPt.y + oy);
      if (isPointInRect(cand.x, cand.y, protectedRect, 6)) continue;
      if (!isSpotOccupiedByOtherLeg(null, cand.x, cand.y, legIndex)) {
        return { x: cand.x, y: cand.y, wordKey: null, wordRect: null, grippedWord: null };
      }
    }

    return { x: sectorPt.x, y: sectorPt.y, wordKey: null, wordRect: null, grippedWord: null };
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
      occupiedWordRect: null,
      gripped: false,
      stepping: false,
      stepT: 0,
      lift: 0
    };
  });

  spider.legs.forEach((leg, idx) => {
    const rest = getLegRestWorld(leg);
    const grip = findExclusiveWordGrip(leg, idx, rest.x, rest.y);
    leg.footX = grip.x;
    leg.footY = grip.y;
    leg.targetX = grip.x;
    leg.targetY = grip.y;
    leg.occupiedWordKey = grip.wordKey;
    leg.occupiedWordRect = grip.wordRect;
    leg.gripped = Boolean(grip.grippedWord);
  });

  function solveElevatedLongLegIK(hipX, hipY, footX, footY, leg) {
    const dx = footX - hipX;
    const dy = footY - hipY;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const px = -uy;
    const py = ux;

    const compression = clamp(1 - (len - leg.minReach) / (leg.maxReach - leg.minReach), 0, 1);
    const crouchBoost = apex.crouchAmount * 14;
    const extraArch = compression * 20 + crouchBoost;

    const k1x = hipX + dx * 0.40 + px * leg.archOut;
    const k1y = hipY + dy * 0.40 + py * leg.archOut - (leg.archUp + extraArch);

    const k2x = hipX + dx * 0.77 + px * (leg.archOut * 0.45);
    const k2y = hipY + dy * 0.77 + py * (leg.archOut * 0.45) - (16 + extraArch * 0.35);

    return { k1x, k1y, k2x, k2y };
  }

  // =========================================================================
  // MK-VIII MECHA WEAPONS SYSTEM
  // =========================================================================
  function fireMechaWeapons(targetX, targetY, now, force = false) {
    const over = isOverdriveActive(now);
    if (!force && now < weapons.nextAutoSalvoAt) return;
    weapons.nextAutoSalvoAt = now + (over ? 480 : 920);
    weapons.turretRecoil = 6.5;
    weapons.mandibleCharge = 1.0;

    const aimAng = Math.atan2(targetY - spider.y, targetX - spider.x);
    weapons.turretAngle = aimAng;

    const turretCenter = localToWorld(-4, -2, spider.x, spider.y - apex.leapArcHeight, spider.angle);
    for (const barrelOff of [-4, 4]) {
      const muzzle = {
        x: turretCenter.x + Math.cos(aimAng) * 24 - Math.sin(aimAng) * barrelOff,
        y: turretCenter.y + Math.sin(aimAng) * 24 + Math.cos(aimAng) * barrelOff
      };
      const spread = (Math.random() - 0.5) * 0.07;
      const shotAng = aimAng + spread;
      const spd = 1020;
      mechaTracers.push({
        x: muzzle.x,
        y: muzzle.y,
        vx: Math.cos(shotAng) * spd,
        vy: Math.sin(shotAng) * spd,
        tx: targetX + (Math.random() - 0.5) * 10,
        ty: targetY + (Math.random() - 0.5) * 10,
        alpha: 1.0,
        color: over ? "#fef08a" : (Math.random() < 0.55 ? "#38bdf8" : "#fcd34d")
      });
      spawnHoloVoxel(muzzle.x, muzzle.y, 3);
    }

    if (force || over || weapons.weaponEnergy >= 35) {
      if (!over) weapons.weaponEnergy = Math.max(0, weapons.weaponEnergy - 28);
      for (const side of [-1, 1]) {
        const mTip = localToWorld(30, side * 9, spider.x, spider.y - apex.leapArcHeight, spider.angle);
        mechaRailBeams.push({
          sx: mTip.x,
          sy: mTip.y,
          tx: targetX,
          ty: targetY,
          alpha: 1.0,
          color: over ? "#f59e0b" : (eyeScanner.warningBlend > 0.45 ? "#ff1e56" : "#38bdf8")
        });
      }
      stepRipples.push({ x: targetX, y: targetY, r: 5, alpha: 0.9 });
      infectWordAtDoc(targetX, targetY);
    }

    if (force || over || Math.random() < 0.65) {
      for (const podY of [-16, 16]) {
        const pod = localToWorld(-10, podY, spider.x, spider.y - apex.leapArcHeight, spider.angle);
        const launchAng = spider.angle + (podY < 0 ? -0.7 : 0.7);
        mechaMissiles.push({
          x: pod.x,
          y: pod.y,
          vx: Math.cos(launchAng) * 220,
          vy: Math.sin(launchAng) * 220,
          tx: targetX + (Math.random() - 0.5) * 16,
          ty: targetY + (Math.random() - 0.5) * 16,
          life: 0,
          maxLife: 880,
          trail: []
        });
      }
    }
  }

  // =========================================================================
  // v7 APEX SKILLS: RANDOM FAR/CLOSE POUNCE, CROUCH, SLAM, DEVOUR, OVERDRIVE
  // =========================================================================
  function crawlToPoint(destX, destY, nextState = "FAST_CRAWL", durationMs = 2200) {
    const { docW, docH } = getDocBounds();
    const protectedRect = getProtectedTypingRectDoc(performance.now());
    const safeDest = pushPointOutsideRect(
      clamp(destX, 130, docW - 130),
      clamp(destY, 130, docH - 130),
      protectedRect,
      64
    );
    spider.state = nextState;
    spider.destX = safeDest.x;
    spider.destY = safeDest.y;
    spider.stateTimer = durationMs;
  }

  function launchBallisticLeap(prey, isFar) {
    const { docW, docH } = getDocBounds();
    const protectedRect = getProtectedTypingRectDoc(performance.now());
    const safeLand = pushPointOutsideRect(
      clamp(prey.docX, 130, docW - 130),
      clamp(prey.docY - 12, 130, docH - 130),
      protectedRect,
      58
    );

    const sx = spider.x;
    const sy = spider.y;
    const tx = safeLand.x;
    const ty = safeLand.y;
    const leapDist = dist(sx, sy, tx, ty);

    // Clear all foot locks when lifting off the ground
    for (const leg of spider.legs) {
      leg.occupiedWordKey = null;
      leg.occupiedWordRect = null;
      leg.gripped = false;
      leg.stepping = false;
    }

    const duration = isFar
      ? clamp(360 + leapDist * 0.65, 420, 740)
      : clamp(230 + leapDist * 0.55, 250, 390);
    const arcPeak = isFar
      ? clamp(leapDist * 0.24, 52, 108)
      : clamp(leapDist * 0.20, 26, 48);

    apex.leapData = { sx, sy, tx, ty, elapsed: 0, duration, isFar, arcPeak };
    spider.state = "LEAP_ATTACK";
    spider.stateTimer = duration + 200;
    spider.angle = Math.atan2(ty - sy, tx - sx);
    apex.lastPounceAt = performance.now();

    stepRipples.push({ x: sx, y: sy, r: 8, alpha: 0.9 });
    spawnHoloVoxel(sx, sy, 10);
    spawnComicPop(sx, sy, isFar ? "LONG LEAP!" : "POUNCE!", isFar ? "#f59e0b" : "#38bdf8");
    fireMechaWeapons(tx, ty, performance.now(), true);
  }

  function initiateRandomPounceAttack(info, mode = "RANDOM") {
    if (!info) return;
    if (spider.state === "LEAP_ATTACK" || spider.state === "CROUCH_LOCK") return;

    const protectedRect = getProtectedTypingRectDoc(performance.now());
    if (isPointInRect(info.docX, info.docY, protectedRect)) return;

    wordTarget = { ...info, expiresAt: performance.now() + 5600 };
    refreshTargetRect();

    const pounceType = mode === "RANDOM" ? (Math.random() < 0.52 ? "FAR" : "CLOSE") : mode;
    const d = dist(spider.x, spider.y, wordTarget.docX, wordTarget.docY);

    apex.pendingPrey = {
      ...wordTarget,
      pounceType
    };

    if (pounceType === "FAR") {
      if (d < 185) {
        // Too close for a Long-Range Leap -> scuttle backward quickly to build leap distance
        const { docW, docH } = getDocBounds();
        const awayAng = Math.atan2(spider.y - wordTarget.docY, spider.x - wordTarget.docX);
        const hopX = clamp(wordTarget.docX + Math.cos(awayAng) * 245, 130, docW - 130);
        const hopY = clamp(wordTarget.docY + Math.sin(awayAng) * 210, 130, docH - 130);
        crawlToPoint(hopX, hopY, "PREP_FAR", 780);
        pushLog(`APEX [FAR LEAP] Backing up for "${wordTarget.label}"`);
      } else {
        spider.state = "CROUCH_LOCK";
        spider.stateTimer = 260;
        pushLog(`APEX [FAR LEAP] Locking "${wordTarget.label}"`);
      }
    } else {
      if (d > 155) {
        // Too far for Close Pounce -> crawl rapidly into close-range ambush spot
        const approachAng = Math.atan2(spider.y - wordTarget.docY, spider.x - wordTarget.docX);
        const nearX = wordTarget.docX + Math.cos(approachAng) * 105;
        const nearY = wordTarget.docY + Math.sin(approachAng) * 95;
        crawlToPoint(nearX, nearY, "APPROACH_CLOSE", 1400);
        pushLog(`APEX [CLOSE POUNCE] Closing on "${wordTarget.label}"`);
      } else {
        spider.state = "CROUCH_LOCK";
        spider.stateTimer = 220;
        pushLog(`APEX [CLOSE POUNCE] Locking "${wordTarget.label}"`);
      }
    }
  }

  function handleLeapLanding(now) {
    const ld = apex.leapData;
    const prey = apex.pendingPrey || wordTarget;
    apex.leapData = null;
    apex.leapArcHeight = 0;

    // 1. SKILL 3: Hydraulic Slam Shockwave on landing!
    const slamRadius = ld?.isFar ? 135 : 85;
    slamWaves.push({
      x: spider.x,
      y: spider.y,
      r: 12,
      maxR: slamRadius,
      alpha: 0.95,
      color: ld?.isFar ? "#f59e0b" : "#38bdf8"
    });
    stepRipples.push({ x: spider.x, y: spider.y, r: 8, alpha: 0.95 });
    glitchBurst = Math.max(glitchBurst, ld?.isFar ? 1.55 : 1.05);
    spawnShards(spider.x, spider.y, ld?.isFar ? 12 : 7);
    spawnGlitchRifts(spider.x, spider.y, ld?.isFar ? 7 : 4);

    if (ld?.isFar) {
      // Glitch 2-3 neighboring words around the heavy Long-Range Slam
      for (let k = 0; k < 3; k++) {
        const ang = (Math.PI * 2 * k) / 3 + Math.random() * 0.8;
        infectWordAtDoc(spider.x + Math.cos(ang) * 58, spider.y + Math.sin(ang) * 42);
      }
    }

    // 2. SKILL 2: Data Devour & Core Recharge
    const biteX = prey ? prey.docX : spider.x + Math.cos(spider.angle) * 28;
    const biteY = prey ? prey.docY : spider.y + Math.sin(spider.angle) * 28;
    const eaten = devourWordAtDoc(biteX, biteY);

    weapons.mandibleSnap = 1.0;
    weapons.mandibleCharge = 1.0;
    weapons.weaponEnergy = clamp(weapons.weaponEnergy + 25, 0, 100);
    apex.eatenCount += 1;

    const biteText = eaten ? eaten.label.toUpperCase() : (prey?.label || "DATA");
    const popWords = ["DEVOUR!", "CRUNCH!", "CONSUMED!"];
    spawnComicPop(biteX, biteY - 12, popWords[Math.floor(Math.random() * popWords.length)], "#fef08a");
    pushLog(`DEVOUR [${apex.eatenCount}/${OVERDRIVE_THRESHOLD}] "${biteText}" (+25% CORE)`);

    // 3. SKILL 4: Overdrive Mode activation at 5 eaten words
    if (apex.eatenCount >= OVERDRIVE_THRESHOLD) {
      apex.eatenCount = 0;
      apex.overdriveUntil = now + OVERDRIVE_DURATION_MS;
      weapons.weaponEnergy = 100;
      glitchBurst = 1.85;
      slamWaves.push({ x: spider.x, y: spider.y, r: 16, maxR: 185, alpha: 1.0, color: "#ff1e56" });
      spawnComicPop(spider.x, spider.y - 26, "OVERDRIVE!!", "#ff1e56");
      pushLog("OVERDRIVE ONLINE (8.0s) // WEAPONS UNLOCKED");
      fireMechaWeapons(biteX, biteY, now, true);
    }

    apex.devourUntil = now + 460;
    spider.state = "DEVOURING";
    spider.stateTimer = 460;
    apex.pendingPrey = null;
  }

  function updateReconDrone(dtSec, now) {
    const over = isOverdriveActive(now);
    drone.orbitPhase += dtSec * (over ? 2.8 : 1.7);
    const orbitR = 72;
    const targetX = spider.x + Math.cos(drone.orbitPhase) * orbitR;
    const targetY = spider.y - apex.leapArcHeight - 36 + Math.sin(drone.orbitPhase * 1.6) * 28;

    drone.x = damp(drone.x, targetX, 6.5, dtSec);
    drone.y = damp(drone.y, targetY, 6.5, dtSec);
    drone.angle = Math.atan2(targetY - drone.y, targetX - drone.x);

    if (drone.scanBeamTo && now > drone.scanBeamTo.until) {
      drone.scanBeamTo = null;
    }

    if (now >= drone.nextPingAt) {
      drone.nextPingAt = now + (over ? 1700 : 2800);
      const scoutWord = findRandomVisibleWord(85, 650, true);
      if (scoutWord) {
        drone.scanBeamTo = {
          x: scoutWord.docX,
          y: scoutWord.docY,
          until: now + 900,
          isSuspicious: scoutWord.isSuspicious
        };
        spawnHoloVoxel(scoutWord.docX, scoutWord.docY, 4);

// Drone triggers pounce ONLY kapag suspicious ang word na nakita
        const idleEnough = spider.state === "PATROL_WORDS" || spider.state === "IDLE_STANCE";
        if (idleEnough && scoutWord.isSuspicious && now - apex.lastPounceAt > 3000) {
          pushLog(`DRONE SPOTTER [SUSPECT] -> "${scoutWord.label}"`);
          if (!triggerSpiderVerseWarning(scoutWord, now, false)) {
            initiateRandomPounceAttack(scoutWord, "RANDOM");
          }
        }
      }
    }
  }

  function pickRandomBehavior(now) {
    const { docW, docH } = getDocBounds();
    const idleMouseMs = now - mouse.lastMove;
    const spiderInView =
      spider.x > window.scrollX - 180 &&
      spider.x < window.scrollX + W + 180 &&
      spider.y > window.scrollY - 180 &&
      spider.y < window.scrollY + H + 180;

// 1. Kung suspicious ang word sa ilalim ng cursor, tatalunan; kung ordinaryo, lalapitan lang
    if (spiderInView && idleMouseMs > 1500 && Math.random() < 0.34) {
      const hoverWord = getWordInfoAtView(mouse.clientX, mouse.clientY, false);
      if (hoverWord && dist(spider.x, spider.y, hoverWord.docX, hoverWord.docY) > 65) {
        if (hoverWord.isSuspicious) {
          initiateRandomPounceAttack(hoverWord, "RANDOM");
        } else {
          crawlToPoint(hoverWord.docX, hoverWord.docY - 30, "FAST_CRAWL", 1600);
        }
        return;
      }
    }

    // 2. Maghanap ng suspicious word para talunan; kung ordinary word lang, gumapang lang
    if (Math.random() < 0.65) {
      const targetWord = findRandomVisibleWord(90, 860, true);
      if (targetWord) {
        if (targetWord.isSuspicious) {
          if (!triggerSpiderVerseWarning(targetWord, now, false)) {
            initiateRandomPounceAttack(targetWord, "RANDOM");
          }
        } else {
          crawlToPoint(targetWord.docX, targetWord.docY - 30, "PATROL_WORDS", 1500);
        }
        return;
      }
    }

    if (Math.random() < 0.25) {
      spider.state = "IDLE_STANCE";
      spider.stateTimer = 850 + Math.random() * 800;
      return;
    }

    const stepAng = Math.random() * Math.PI * 2;
    const stepDist = 110 + Math.random() * 190;
    const rawX = clamp(spider.x + Math.cos(stepAng) * stepDist, 130, docW - 130);
    const rawY = clamp(spider.y + Math.sin(stepAng) * stepDist * 0.8, 130, docH - 130);
    crawlToPoint(rawX, rawY, "PATROL_WORDS", 1400 + Math.random() * 900);
    if (Math.random() < 0.35) glitchBurst = Math.max(glitchBurst, 0.58);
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
    } else if (stealth) {
      mechaLabelEl.textContent = "MODE: STEALTH WIREFRAME EVADE";
      mechaTimerEl.textContent = `EATEN: ${apex.eatenCount}/${OVERDRIVE_THRESHOLD} // WPN: ${Math.round(weapons.weaponEnergy)}%`;
      mechaFillEl.style.width = `${clamp((apex.eatenCount / OVERDRIVE_THRESHOLD) * 100, 0, 100).toFixed(0)}%`;
    } else {
      mechaLabelEl.textContent = `MODE: ${spider.state} // DRONE: ON`;
      mechaTimerEl.textContent = `EATEN: ${apex.eatenCount}/${OVERDRIVE_THRESHOLD} // WPN: ${Math.round(weapons.weaponEnergy)}%`;
      mechaFillEl.style.width = `${clamp((apex.eatenCount / OVERDRIVE_THRESHOLD) * 100, 0, 100).toFixed(0)}%`;
    }
  }

  function updateSpider(dt, now) {
    const dtSec = dt / 1000;
    const { docW, docH } = getDocBounds();
    const dMouse = dist(spider.x, spider.y, mouse.docX, mouse.docY);
    const protectedRect = getProtectedTypingRectDoc(now);
    const over = isOverdriveActive(now);

    weapons.weaponEnergy = clamp(weapons.weaponEnergy + dtSec * (over ? 45 : 18), 0, 100);
    weapons.turretRecoil = damp(weapons.turretRecoil, 0, 15, dtSec);
    weapons.mandibleCharge = damp(weapons.mandibleCharge, 0, 4.5, dtSec);
    weapons.mandibleSnap = damp(weapons.mandibleSnap, 0, 9.0, dtSec);
    weapons.barrelSpin += dtSec * (weapons.turretRecoil > 0.4 ? 28 : 4.5);

    // SKILL 6: Stealth Wireframe Camouflage + Fast Evade when mouse swipes close
    if (mouse.speed > 74 && dMouse < 135 && spider.state !== "EVADE" && spider.state !== "LEAP_ATTACK") {
      apex.stealthUntil = now + 1500;
      apex.pendingPrey = null;
      const awayAng = Math.atan2(spider.y - mouse.docY, spider.x - mouse.docX) + (Math.random() - 0.5) * 0.6;
      crawlToPoint(
        clamp(spider.x + Math.cos(awayAng) * 240, 130, docW - 130),
        clamp(spider.y + Math.sin(awayAng) * 200, 130, docH - 130),
        "EVADE",
        700
      );
      glitchBurst = 1.4;
      spawnGlitchRifts(spider.x, spider.y, 6);
      spawnHoloVoxel(spider.x, spider.y, 10);
      spawnComicPop(spider.x, spider.y, "STEALTH!", "#94a3b8");
      pushLog("SKILL: STEALTH WIREFRAME EVADE (1.5s)");
    }
    mouse.speed *= Math.exp(-9.5 * dtSec);

    if (wordTarget && (now > wordTarget.expiresAt || !refreshTargetRect())) {
      wordTarget = null;
    }

    if (protectedRect && spider.state !== "LEAP_ATTACK") {
      if (isPointInRect(spider.destX, spider.destY, protectedRect)) {
        const safeDest = pushPointOutsideRect(spider.destX, spider.destY, protectedRect, 72);
        spider.destX = safeDest.x;
        spider.destY = safeDest.y;
      }
      if (isPointInRect(spider.x, spider.y, protectedRect)) {
        const escapePt = pushPointOutsideRect(spider.x, spider.y, protectedRect, 76);
        crawlToPoint(escapePt.x, escapePt.y, "FAST_CRAWL", 700);
      }
    }

    // =========================================================================
    // STATE MACHINE: APPROACH / PREP_FAR -> CROUCH_LOCK -> LEAP_ATTACK -> DEVOURING
    // =========================================================================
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

      if (Math.random() < 0.45) spawnHoloVoxel(spider.x, spider.y - apex.leapArcHeight, 2);

      if (t >= 1) {
        handleLeapLanding(now);
      }
    } else if (spider.state === "CROUCH_LOCK") {
      // SKILL 1: Predator Crouch & Laser Lock wind-up
      spider.vx *= Math.exp(-18 * dtSec);
      spider.vy *= Math.exp(-18 * dtSec);
      apex.crouchAmount = damp(apex.crouchAmount, 1.0, 18, dtSec);
      apex.leapArcHeight = 0;

      const prey = apex.pendingPrey || wordTarget;
      if (prey) {
        const aimAng = Math.atan2(prey.docY - spider.y, prey.docX - spider.x);
        spider.angle += angleDiff(spider.angle, aimAng) * (1 - Math.exp(-16 * dtSec));
      }

      spider.stateTimer -= dt;
      if (spider.stateTimer <= 0) {
        if (prey) {
          launchBallisticLeap(prey, prey.pounceType === "FAR");
        } else {
          spider.state = "PATROL_WORDS";
          spider.stateTimer = 800;
        }
      }
    } else if (spider.state === "DEVOURING") {
      spider.vx *= Math.exp(-18 * dtSec);
      spider.vy *= Math.exp(-18 * dtSec);
      apex.crouchAmount = damp(apex.crouchAmount, 0.45, 10, dtSec);
      if (Math.random() < 0.35) {
        const bitePt = localToWorld(28, 0, spider.x, spider.y, spider.angle);
        spawnHoloVoxel(bitePt.x, bitePt.y, 1);
      }
      spider.stateTimer -= dt;
      if (spider.stateTimer <= 0) {
        apex.crouchAmount = 0;
        pickRandomBehavior(now);
      }
    } else {
      apex.crouchAmount = damp(apex.crouchAmount, 0, 10, dtSec);
      apex.leapArcHeight = damp(apex.leapArcHeight, 0, 14, dtSec);
      spider.stateTimer -= dt;

      // Check transition from APPROACH_CLOSE / PREP_FAR into CROUCH_LOCK
      if (spider.state === "APPROACH_CLOSE" && apex.pendingPrey) {
        const dPrey = dist(spider.x, spider.y, apex.pendingPrey.docX, apex.pendingPrey.docY);
        if (dPrey <= 135 || spider.stateTimer <= 0) {
          spider.state = "CROUCH_LOCK";
          spider.stateTimer = 220;
        }
      } else if (spider.state === "PREP_FAR" && apex.pendingPrey) {
        const dPrey = dist(spider.x, spider.y, apex.pendingPrey.docX, apex.pendingPrey.docY);
        if (dPrey >= 220 || spider.stateTimer <= 0) {
          spider.state = "CROUCH_LOCK";
          spider.stateTimer = 260;
        }
      } else if (spider.stateTimer <= 0) {
        pickRandomBehavior(now);
      }

      const speedMult = over ? 1.25 : 1.0;
      let maxSpeed = 0;
      if (spider.state === "EVADE") maxSpeed = 460 * speedMult;
      else if (spider.state === "APPROACH_CLOSE" || spider.state === "PREP_FAR") maxSpeed = 430 * speedMult;
      else if (spider.state === "FAST_CRAWL") maxSpeed = 390 * speedMult;
      else if (spider.state === "PATROL_WORDS") maxSpeed = 285 * speedMult;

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
        if (eyeScanner.lockedTarget?.isAnomaly) {
          const lookAng = Math.atan2(eyeScanner.lockedTarget.docY - spider.y, eyeScanner.lockedTarget.docX - spider.x);
          spider.angle += angleDiff(spider.angle, lookAng) * (1 - Math.exp(-5.5 * dtSec));
        } else if (wordTarget) {
          const lookAng = Math.atan2(wordTarget.docY - spider.y, wordTarget.docX - spider.x);
          spider.angle += angleDiff(spider.angle, lookAng) * (1 - Math.exp(-6.5 * dtSec));
        } else if (dMouse < 380) {
          const lookAng = Math.atan2(mouse.docY - spider.y, mouse.docX - spider.x);
          spider.angle += angleDiff(spider.angle, lookAng) * (1 - Math.exp(-3.2 * dtSec));
        }
      }
    }

    // Track turret toward target or Overdrive rapid fire
    const combatTarget = apex.pendingPrey || (eyeScanner.lockedTarget?.isAnomaly ? eyeScanner.lockedTarget : wordTarget);
    if (combatTarget) {
      const aim = Math.atan2(combatTarget.docY - spider.y, combatTarget.docX - spider.x);
      weapons.turretAngle += angleDiff(weapons.turretAngle, aim) * (1 - Math.exp(-11 * dtSec));
      if ((over || eyeScanner.lockedTarget?.isAnomaly) && dist(spider.x, spider.y, combatTarget.docX, combatTarget.docY) < 380) {
        fireMechaWeapons(combatTarget.docX, combatTarget.docY, now, false);
      }
    } else {
      weapons.turretAngle += angleDiff(weapons.turretAngle, spider.angle) * (1 - Math.exp(-6 * dtSec));
    }

    spider.hoverPhase += dt * 0.0046;
    spider.ringAngle += dt * 0.0024;
    spider.scanOffset = (spider.scanOffset + dt * 0.05) % 8;

    updateReconDrone(dtSec, now);

    // Eye / LiDAR Scanner Update
    const isWarningActive = now < eyeScanner.warningUntil;
    eyeScanner.warningBlend = damp(eyeScanner.warningBlend, isWarningActive ? 1 : 0, isWarningActive ? 18 : 7, dtSec);
    eyeScanner.scanWave = (eyeScanner.scanWave + dt * (isWarningActive ? 0.0024 : 0.0013)) % 1;
    if (eyeScanner.lockedTarget && now > eyeScanner.lockedTarget.expiresAt) {
      eyeScanner.lockedTarget = null;
    }

    if (eyeScanner.lockedTarget?.isAnomaly) {
      const targetAng = Math.atan2(eyeScanner.lockedTarget.docY - spider.y, eyeScanner.lockedTarget.docX - spider.x);
      const desiredOffset = clamp(angleDiff(spider.angle, targetAng), -0.85, 0.85);
      eyeScanner.sweepOffset = damp(eyeScanner.sweepOffset, desiredOffset, 10, dtSec);
    } else {
      eyeScanner.sweepPhase += dt * 0.002;
      const targetSweep = Math.sin(eyeScanner.sweepPhase) * 0.62 + Math.sin(eyeScanner.sweepPhase * 2.2) * 0.15;
      eyeScanner.sweepOffset = damp(eyeScanner.sweepOffset, targetSweep, 6, dtSec);
    }

    if (now >= eyeScanner.nextSampleAt) {
      eyeScanner.nextSampleAt = now + (over ? 650 : (isWarningActive ? 1200 : 850 + Math.random() * 750));
      if (!isWarningActive && spider.state !== "LEAP_ATTACK" && spider.state !== "CROUCH_LOCK") {
        sampleEyeScanner(now);
      }
    }

    const baseFlicker = 0.9 + Math.sin(now * 0.025) * 0.06;
    const dropOut = Math.random() < (0.03 + glitchBurst * 0.1 + eyeScanner.warningBlend * 0.07) ? 0.3 : 0;
    spider.flickerAlpha = clamp(baseFlicker - dropOut, 0.44, 1.0);

    glitchBurst = Math.max(isWarningActive || over ? 0.52 : 0.12, glitchBurst - dt * 0.0016);
    if (Math.random() < (isWarningActive ? 0.08 : 0.022)) {
      glitchBurst = Math.max(glitchBurst, 0.62);
      spawnHoloVoxel(spider.x, spider.y, 2);
    }

    // =========================================================================
    // COORDINATED 8-LEG LONG-LIMB KINEMATICS (LEAP POSE + CROUCH + CRAWL)
    // =========================================================================
    const bodySpeed = Math.hypot(spider.vx, spider.vy);
    const stepPeriod = bodySpeed > 220 ? 70 : bodySpeed > 60 ? 94 : 132;
    const activeGroup = Math.floor(now / stepPeriod) % 2;
    const isLeaping = spider.state === "LEAP_ATTACK";
    const isCrouching = spider.state === "CROUCH_LOCK";

    for (let i = 0; i < spider.legs.length; i++) {
      const leg = spider.legs[i];

      if (isLeaping) {
        // Aerodynamic mid-air leap pose (legs remain ultra-elongated inside sectors)
        const airRest = getLegRestWorld(leg, spider.x, spider.y, 0.88);
        const clampedAir = clampFootToSectorAndReach(leg, airRest.x, airRest.y);
        leg.footX = damp(leg.footX, clampedAir.x, 16, dtSec);
        leg.footY = damp(leg.footY, clampedAir.y, 16, dtSec);
        leg.lift = apex.leapArcHeight * 0.72;
        continue;
      }

      if (isCrouching) {
        // Brace feet outward during Predator Crouch wind-up
        const brace = getLegRestWorld(leg, spider.x, spider.y, 1.08);
        const clampedBrace = clampFootToSectorAndReach(leg, brace.x, brace.y);
        leg.footX = damp(leg.footX, clampedBrace.x, 14, dtSec);
        leg.footY = damp(leg.footY, clampedBrace.y, 14, dtSec);
        leg.lift = 0;
        continue;
      }

      const leadX = spider.vx * 0.085;
      const leadY = spider.vy * 0.085;
      const restFuture = getLegRestWorld(leg, spider.x + leadX, spider.y + leadY);

      if (!leg.stepping && (isPointInRect(leg.footX, leg.footY, protectedRect) || isViewPointInsideEditable(leg.footX - window.scrollX, leg.footY - window.scrollY))) {
        leg.occupiedWordKey = null;
        leg.occupiedWordRect = null;
        leg.gripped = false;
        leg.stepping = true;
        leg.stepT = 0;
        leg.startX = leg.footX;
        leg.startY = leg.footY;
        const grip = findExclusiveWordGrip(leg, i, restFuture.x, restFuture.y);
        leg.targetX = grip.x;
        leg.targetY = grip.y;
        leg.pendingWordKey = grip.wordKey;
        leg.pendingWordRect = grip.wordRect;
        leg.pendingGripped = Boolean(grip.grippedWord);
      }

      if (leg.stepping) {
        const stepDuration = bodySpeed > 240 ? 62 : bodySpeed > 80 ? 82 : 110;
        leg.stepT += dt / stepDuration;

        if (leg.stepT >= 1) {
          leg.stepT = 1;
          leg.stepping = false;
          leg.lift = 0;

          let landX = leg.targetX;
          let landY = leg.targetY;
          let wKey = leg.pendingWordKey || null;
          let wRect = leg.pendingWordRect || null;
          let gripped = Boolean(leg.pendingGripped);

          if (isSpotOccupiedByOtherLeg(wKey, landX, landY, i)) {
            const reGrip = findExclusiveWordGrip(leg, i, restFuture.x, restFuture.y);
            landX = reGrip.x;
            landY = reGrip.y;
            wKey = reGrip.wordKey;
            wRect = reGrip.wordRect;
            gripped = Boolean(reGrip.grippedWord);
          }

          const finalPt = clampFootToSectorAndReach(leg, landX, landY);
          leg.footX = finalPt.x;
          leg.footY = finalPt.y;
          leg.occupiedWordKey = wKey;
          leg.occupiedWordRect = wRect;
          leg.gripped = gripped;

          stepRipples.push({
            x: leg.footX,
            y: leg.footY,
            r: 4,
            alpha: leg.gripped ? 0.85 : 0.5
          });

          const steppedWord = infectWordAtDoc(leg.footX, leg.footY);
          if (leg.gripped || steppedWord) {
            leg.gripped = true;
            spawnHoloVoxel(leg.footX, leg.footY, 3);
            if (steppedWord) {
              glitchBurst = Math.max(glitchBurst, 0.45);
              if (Math.random() < 0.25) spawnGlitchRifts(leg.footX, leg.footY, 2);
            }
          }
        } else {
          const ease = leg.stepT * (2 - leg.stepT);
          const nextPt = clampFootToSectorAndReach(
            leg,
            lerp(leg.startX, leg.targetX, ease),
            lerp(leg.startY, leg.targetY, ease)
          );
          leg.footX = nextPt.x;
          leg.footY = nextPt.y;
          leg.lift = Math.sin(leg.stepT * Math.PI) * 18;
        }
      } else {
        const clampedFoot = clampFootToSectorAndReach(leg, leg.footX, leg.footY);
        leg.footX = clampedFoot.x;
        leg.footY = clampedFoot.y;

        const err = dist(leg.footX, leg.footY, restFuture.x, restFuture.y);
        const stepThreshold = bodySpeed > 180 ? 34 : bodySpeed > 30 ? 44 : 58;

        if ((err > stepThreshold && leg.group === activeGroup) || err > 76 || clampedFoot.wasClamped) {
          leg.occupiedWordKey = null;
          leg.occupiedWordRect = null;
          leg.gripped = false;
          leg.stepping = true;
          leg.stepT = 0;
          leg.startX = leg.footX;
          leg.startY = leg.footY;

          const grip = findExclusiveWordGrip(leg, i, restFuture.x, restFuture.y);
          leg.targetX = grip.x;
          leg.targetY = grip.y;
          leg.pendingWordKey = grip.wordKey;
          leg.pendingWordRect = grip.wordRect;
          leg.pendingGripped = Boolean(grip.grippedWord);
        }
      }
    }

    // Update Absorbed Data Devour Particles (fly into Cockpit Core!)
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
      if (dC < 16 || dp.alpha <= 0) {
        if (dC < 16) spawnHoloVoxel(spider.x, coreTargetY, 1);
        devourParticles.splice(i, 1);
      }
    }

    // Update Hydraulic Slam Shockwaves
    for (let i = slamWaves.length - 1; i >= 0; i--) {
      const sw = slamWaves[i];
      sw.r += dt * 0.34;
      sw.alpha -= dt * 0.0022;
      if (sw.r >= sw.maxR || sw.alpha <= 0) slamWaves.splice(i, 1);
    }

    // Update Weapon FX & Particles
    for (let i = mechaTracers.length - 1; i >= 0; i--) {
      const tr = mechaTracers[i];
      tr.x += tr.vx * dtSec;
      tr.y += tr.vy * dtSec;
      tr.alpha -= dtSec * 2.5;
      if (dist(tr.x, tr.y, tr.tx, tr.ty) < 22) {
        stepRipples.push({ x: tr.tx, y: tr.ty, r: 4, alpha: 0.8 });
        spawnHoloVoxel(tr.tx, tr.ty, 4);
        infectWordAtDoc(tr.tx, tr.ty);
        mechaTracers.splice(i, 1);
      } else if (tr.alpha <= 0) {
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
        stepRipples.push({ x: ms.x, y: ms.y, r: 7, alpha: 0.92 });
        spawnShards(ms.x, ms.y, 5);
        spawnHoloVoxel(ms.x, ms.y, 8);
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
      cp.scale = damp(cp.scale, 1.08, 12, dtSec);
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
  // HOLOGRAM SCANLINES, TARGET RINGS & LIDAR SCANNER RENDERER
  // =========================================================================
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
    const rOuter = Math.max(30, target.docRect.width * 0.56 + 14);
    const rInner = rOuter * 0.72;
    const isWarn = eyeScanner.warningBlend > 0.45 || target.isSuspicious;

    ctx.save();
    ctx.translate(cx, cy);

    ctx.save();
    ctx.rotate(spider.ringAngle);
    ctx.strokeStyle = isWarn ? "rgba(255, 30, 86, 0.85)" : "rgba(56, 189, 248, 0.82)";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([12, 6, 4, 6]);
    ctx.beginPath();
    ctx.ellipse(0, 0, rOuter, rOuter * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.rotate(-spider.ringAngle * 1.45);
    ctx.strokeStyle = isWarn ? "rgba(245, 158, 11, 0.88)" : "rgba(245, 158, 11, 0.72)";
    ctx.lineWidth = 1.3;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.ellipse(0, 0, rInner, rInner * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.font = "700 10px Consolas, monospace";
    ctx.fillStyle = isWarn ? "#ffd166" : "#7dd3fc";
    ctx.fillText(`PREY // ${target.earthId} // ${target.label.toUpperCase()}`, -rOuter, -rOuter * 0.5 - 7);
    ctx.restore();
  }

  function drawEyeScannerCones() {
    const bodyBob = Math.sin(spider.hoverPhase) * 2.0;
    const crouchDrop = apex.crouchAmount * 8;
    const cx = spider.x;
    const cy = spider.y + bodyBob + crouchDrop - apex.leapArcHeight;
    const warn = eyeScanner.warningBlend;
    const over = isOverdriveActive();
    const isWarn = warn > 0.35;

    const visorOrigin = localToWorld(23, 0, cx, cy, spider.angle);
    const dirAng = spider.angle + eyeScanner.sweepOffset;
    const range = eyeScanner.range * (isWarn ? 1.08 : 1.0);
    const halfCone = eyeScanner.halfCone * (isWarn ? 1.06 : 1.0);

    const primaryRgb = isWarn ? "255, 30, 86" : (over ? "245, 158, 11" : "56, 189, 248");
    const secondaryRgb = isWarn ? "255, 123, 0" : (over ? "254, 240, 138" : "245, 158, 11");
    const pulseFlicker = (isWarn ? 0.78 + Math.sin(performance.now() * 0.032) * 0.22 : spider.flickerAlpha) * (isStealthActive() ? 0.45 : 1);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = pulseFlicker;

    const a1 = dirAng - halfCone;
    const a2 = dirAng + halfCone;
    const tipX = visorOrigin.x + Math.cos(dirAng) * range;
    const tipY = visorOrigin.y + Math.sin(dirAng) * range;

    const grad = ctx.createLinearGradient(visorOrigin.x, visorOrigin.y, tipX, tipY);
    grad.addColorStop(0, `rgba(${primaryRgb}, ${isWarn ? 0.38 : 0.24})`);
    grad.addColorStop(0.35, `rgba(${primaryRgb}, ${isWarn ? 0.18 : 0.10})`);
    grad.addColorStop(0.75, `rgba(${secondaryRgb}, ${isWarn ? 0.10 : 0.05})`);
    grad.addColorStop(1, `rgba(${secondaryRgb}, 0)`);

    ctx.beginPath();
    ctx.moveTo(visorOrigin.x, visorOrigin.y);
    ctx.arc(visorOrigin.x, visorOrigin.y, range, a1, a2);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = `rgba(${primaryRgb}, ${isWarn ? 0.5 : 0.28})`;
    ctx.lineWidth = isWarn ? 1.4 : 1.0;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(visorOrigin.x, visorOrigin.y);
    ctx.lineTo(visorOrigin.x + Math.cos(a1) * range * 0.94, visorOrigin.y + Math.sin(a1) * range * 0.94);
    ctx.moveTo(visorOrigin.x, visorOrigin.y);
    ctx.lineTo(visorOrigin.x + Math.cos(a2) * range * 0.94, visorOrigin.y + Math.sin(a2) * range * 0.94);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(visorOrigin.x, visorOrigin.y);
    ctx.arc(visorOrigin.x, visorOrigin.y, range, a1, a2);
    ctx.closePath();
    ctx.clip();

    const waveR = 28 + eyeScanner.scanWave * (range - 30);
    ctx.strokeStyle = `rgba(${primaryRgb}, ${isWarn ? 0.72 : 0.45})`;
    ctx.lineWidth = isWarn ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.arc(visorOrigin.x, visorOrigin.y, waveR, a1, a2);
    ctx.stroke();

    ctx.lineWidth = 1;
    for (let r = 90; r < range; r += 85) {
      ctx.strokeStyle = `rgba(${secondaryRgb}, ${isWarn ? 0.34 : 0.18})`;
      ctx.setLineDash([4, 7]);
      ctx.beginPath();
      ctx.arc(visorOrigin.x, visorOrigin.y, r, a1, a2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
    ctx.restore();

    // SKILL 1: Predator Crouch Laser Lock Sightline
    if (spider.state === "CROUCH_LOCK" && apex.pendingPrey) {
      const px = apex.pendingPrey.docX;
      const py = apex.pendingPrey.docY;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = apex.pendingPrey.pounceType === "FAR" ? "#f59e0b" : "#ff1e56";
      ctx.lineWidth = 2.0;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(visorOrigin.x, visorOrigin.y);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = "#fef08a";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(px, py, 14 - apex.crouchAmount * 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const lock = eyeScanner.lockedTarget;
    if (!lock) return;

    const lx = lock.docX;
    const ly = lock.docY;
    const hw = lock.width * 0.5;
    const hh = lock.height * 0.5;
    const br = 8;

    ctx.save();
    if (lock.isAnomaly) {
      ctx.globalAlpha = 0.76 + Math.sin(performance.now() * 0.03) * 0.24;
      ctx.strokeStyle = "#ff1e56";
      ctx.lineWidth = 2.0;
      ctx.strokeRect(lx - hw, ly - hh, lock.width, lock.height);

      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(lx - hw - 4, ly - hh + br); ctx.lineTo(lx - hw - 4, ly - hh - 4); ctx.lineTo(lx - hw + br, ly - hh - 4);
      ctx.moveTo(lx + hw - br, ly - hh - 4); ctx.lineTo(lx + hw + 4, ly - hh - 4); ctx.lineTo(lx + hw + 4, ly - hh + br);
      ctx.moveTo(lx - hw - 4, ly + hh - br); ctx.lineTo(lx - hw - 4, ly + hh + 4); ctx.lineTo(lx - hw + br, ly + hh + 4);
      ctx.moveTo(lx + hw - br, ly + hh + 4); ctx.lineTo(lx + hw + 4, ly + hh + 4); ctx.lineTo(lx + hw + 4, ly + hh - br);
      ctx.stroke();

      const bannerText = `⚠ ${lock.tag} // ${lock.label}`;
      ctx.font = "700 10px Consolas, monospace";
      const tw = ctx.measureText(bannerText).width + 12;
      ctx.fillStyle = "rgba(255, 30, 86, 0.92)";
      ctx.fillRect(lx - hw - 4, ly - hh - 22, tw, 15);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(bannerText, lx - hw + 2, ly - hh - 11);
    } else {
      ctx.globalAlpha = 0.72;
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(lx - hw, ly - hh, lock.width, lock.height);
      ctx.setLineDash([]);
      ctx.font = "700 9px Consolas, monospace";
      ctx.fillStyle = "#7dd3fc";
      ctx.fillText(`LIDAR // ${lock.label}`, lx - hw, ly - hh - 5);
    }
    ctx.restore();
  }

  // =========================================================================
  // SKILL 5: RECON HOLO-DRONE RENDERER
  // =========================================================================
  function drawReconDrone() {
    const isStealth = isStealthActive();
    const over = isOverdriveActive();
    const cEdge = over ? "#f59e0b" : "#38bdf8";

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = isStealth ? 0.38 : 0.88;

    if (drone.scanBeamTo) {
      ctx.strokeStyle = drone.scanBeamTo.isSuspicious ? "rgba(255, 30, 86, 0.65)" : "rgba(56, 189, 248, 0.45)";
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(drone.x, drone.y);
      ctx.lineTo(drone.scanBeamTo.x, drone.scanBeamTo.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.translate(drone.x, drone.y);

    // Outer rotating holo rotor ring
    ctx.save();
    ctx.rotate(spider.ringAngle * 2.2);
    ctx.strokeStyle = cEdge;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Diamond drone chassis
    ctx.fillStyle = "rgba(14, 116, 144, 0.35)";
    ctx.strokeStyle = cEdge;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(8, 0);
    ctx.lineTo(0, 7);
    ctx.lineTo(-8, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing optic core
    ctx.fillStyle = "#fef08a";
    ctx.beginPath();
    ctx.arc(0, 0, 2.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // =========================================================================
  // MK-VIII LONG-LEG HYDRAULIC MECHA RENDERER
  // =========================================================================
  function drawSingleLongHydraulicLeg(leg, cx, cy, offsetX, offsetY, mode, palette) {
    const hip = localToWorld(leg.hipX, leg.hipY, cx, cy, spider.angle);
    const footDrawX = leg.footX + offsetX;
    const footDrawY = leg.footY - leg.lift + offsetY;
    const ik = solveElevatedLongLegIK(hip.x, hip.y, footDrawX, footDrawY, leg);

    if (mode !== "MAIN") {
      ctx.beginPath();
      ctx.moveTo(hip.x, hip.y);
      ctx.lineTo(ik.k1x, ik.k1y);
      ctx.lineTo(ik.k2x, ik.k2y);
      ctx.lineTo(footDrawX, footDrawY);
      ctx.strokeStyle = mode === "RED" ? "rgba(255, 30, 86, 0.55)" : "rgba(245, 158, 11, 0.5)";
      ctx.lineWidth = 3.2;
      ctx.stroke();
      return;
    }

    const { cEdge, cMid, cAccent, cHullFill, cDarkFill } = palette;

    if (!leg.stepping && spider.state !== "LEAP_ATTACK") {
      ctx.save();
      ctx.strokeStyle = leg.gripped ? "rgba(245, 158, 11, 0.72)" : "rgba(56, 189, 248, 0.45)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(footDrawX, footDrawY + 1, 7.5, 4.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 1. Coxa Rotary Hip Actuator Pod
    ctx.fillStyle = cDarkFill;
    ctx.strokeStyle = cEdge;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(hip.x, hip.y, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = cAccent;
    ctx.beginPath();
    ctx.arc(hip.x, hip.y, 1.9, 0, Math.PI * 2);
    ctx.fill();

    // 2. Upper Femur Hydraulic Boom
    const fAng = Math.atan2(ik.k1y - hip.y, ik.k1x - hip.x);
    const fLen = dist(hip.x, hip.y, ik.k1x, ik.k1y);
    ctx.save();
    ctx.translate(hip.x, hip.y);
    ctx.rotate(fAng);

    ctx.fillStyle = cHullFill;
    ctx.strokeStyle = cEdge;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(3, -4.6);
    ctx.lineTo(fLen - 3, -3.5);
    ctx.lineTo(fLen - 3, 3.5);
    ctx.lineTo(3, 4.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = cMid;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(fLen - 6, 0);
    ctx.stroke();

    ctx.strokeStyle = cAccent;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(5, -6.5);
    ctx.lineTo(fLen * 0.56, -6.5);
    ctx.stroke();
    ctx.strokeStyle = "#e0f2fe";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(fLen * 0.48, -6.5);
    ctx.lineTo(fLen - 2, -4.4);
    ctx.stroke();
    ctx.restore();

    // 3. Mid Tibia Long Strut
    const tAng = Math.atan2(ik.k2y - ik.k1y, ik.k2x - ik.k1x);
    const tLen = dist(ik.k1x, ik.k1y, ik.k2x, ik.k2y);
    ctx.save();
    ctx.translate(ik.k1x, ik.k1y);
    ctx.rotate(tAng);

    ctx.fillStyle = cHullFill;
    ctx.strokeStyle = cEdge;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(2, -3.8);
    ctx.lineTo(tLen - 2, -2.6);
    ctx.lineTo(tLen - 2, 2.6);
    ctx.lineTo(2, 3.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = cAccent;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(4, 5.4);
    ctx.lineTo(tLen * 0.62, 5.4);
    ctx.stroke();
    ctx.strokeStyle = cMid;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(tLen * 0.55, 5.4);
    ctx.lineTo(tLen - 2, 3.2);
    ctx.stroke();
    ctx.restore();

    // 4. Lower Tapered Spike Claw
    const sAng = Math.atan2(footDrawY - ik.k2y, footDrawX - ik.k2x);
    const sLen = dist(ik.k2x, ik.k2y, footDrawX, footDrawY);
    ctx.save();
    ctx.translate(ik.k2x, ik.k2y);
    ctx.rotate(sAng);

    ctx.fillStyle = cHullFill;
    ctx.strokeStyle = leg.gripped ? cAccent : cMid;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -3.2);
    ctx.lineTo(sLen * 0.55, -2.0);
    ctx.lineTo(sLen, 0);
    ctx.lineTo(sLen * 0.55, 2.0);
    ctx.lineTo(0, 3.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 5. Mechanical Knee & Ankle Rotary Joints
    for (const [jx, jy, jr] of [[ik.k1x, ik.k1y, 4.8], [ik.k2x, ik.k2y, 3.6]]) {
      ctx.fillStyle = cDarkFill;
      ctx.strokeStyle = cEdge;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(jx, jy, jr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = cAccent;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(jx, jy, jr * 0.48, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawCockpitCoreHull(cx, cy, groundY, mode, palette) {
    const { cEdge, cMid, cAccent, cHullFill, cDarkFill, cScan } = palette;
    const over = isOverdriveActive();

    // Ground holo projector platform & leap shadow
    if (mode === "MAIN") {
      ctx.save();
      ctx.translate(cx, groundY + 16);
      ctx.globalAlpha = spider.flickerAlpha * (apex.leapArcHeight > 2 ? 0.25 : 0.46);

      const padGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 44);
      padGrad.addColorStop(0, over ? "rgba(245, 158, 11, 0.5)" : "rgba(56, 189, 248, 0.45)");
      padGrad.addColorStop(0.6, over ? "rgba(255, 30, 86, 0.16)" : "rgba(56, 189, 248, 0.14)");
      padGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
      ctx.fillStyle = padGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, 44, 24, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(spider.ringAngle * (over ? 1.5 : 0.65));
      ctx.strokeStyle = over ? "#f59e0b" : cEdge;
      ctx.lineWidth = over ? 1.5 : 1.1;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.ellipse(0, 0, over ? 48 : 38, over ? 26 : 20, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(spider.angle);

    if (mode !== "MAIN") {
      ctx.strokeStyle = mode === "RED" ? "rgba(255, 30, 86, 0.58)" : "rgba(245, 158, 11, 0.55)";
      ctx.lineWidth = 1.8;
      ctx.strokeRect(-24, -22, 48, 44);
      ctx.restore();
      return;
    }

    // Overdrive Aura Halo around Cockpit Hull
    if (over) {
      ctx.save();
      ctx.strokeStyle = "rgba(254, 240, 138, 0.72)";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, 31 + Math.sin(spider.hoverPhase * 3) * 2.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Snapping Front Articulated Mandible Claws (bite animation during DEVOURING!)
    const chargeGlow = weapons.mandibleCharge > 0.15 || spider.state === "DEVOURING";
    const biteOffset = Math.sin(weapons.mandibleSnap * Math.PI * 3) * 5.2;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.strokeStyle = chargeGlow ? "#ffd166" : cEdge;
      ctx.lineWidth = 1.7;
      const tipY = side * Math.max(2, 6 - Math.abs(biteOffset));
      const elbowY = side * (12 - Math.abs(biteOffset) * 0.45);

      ctx.beginPath();
      ctx.moveTo(19, side * 8);
      ctx.lineTo(28, elbowY);
      ctx.lineTo(35, tipY);
      ctx.stroke();

      ctx.fillStyle = chargeGlow ? "#ff1e56" : cAccent;
      ctx.beginPath();
      ctx.arc(35, tipY, chargeGlow ? 2.7 : 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Side Micro-Missile Pods
    for (const side of [-1, 1]) {
      ctx.fillStyle = cDarkFill;
      ctx.strokeStyle = cEdge;
      ctx.lineWidth = 1.4;
      ctx.fillRect(-19, side * 19 - 5, 13, 10);
      ctx.strokeRect(-19, side * 19 - 5, 13, 10);

      ctx.fillStyle = cAccent;
      for (const mx of [-16, -12, -9]) {
        ctx.beginPath();
        ctx.arc(mx, side * 19, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Main Faceted Octagonal Cockpit Core Hull
    ctx.beginPath();
    ctx.moveTo(-22, -10);
    ctx.lineTo(-12, -21);
    ctx.lineTo(8, -21);
    ctx.lineTo(22, -12);
    ctx.lineTo(25, 0);
    ctx.lineTo(22, 12);
    ctx.lineTo(8, 21);
    ctx.lineTo(-12, 21);
    ctx.lineTo(-22, 10);
    ctx.closePath();
    ctx.fillStyle = cHullFill;
    ctx.fill();
    ctx.strokeStyle = cEdge;
    ctx.lineWidth = 1.9;
    ctx.stroke();
    fillHologramScanlines(-24, -22, 50, 44, cScan);

    ctx.strokeStyle = cMid;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-14, -14); ctx.lineTo(12, -11); ctx.lineTo(18, 0); ctx.lineTo(12, 11); ctx.lineTo(-14, 14);
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = cEdge;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(-2, 0, 10, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = cMid;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-18, -8); ctx.lineTo(-32, -13);
    ctx.moveTo(-18, 8); ctx.lineTo(-32, 13);
    ctx.stroke();

    // Glowing Amber Hexagonal Cockpit Visor
    ctx.beginPath();
    ctx.moveTo(15, -6);
    ctx.lineTo(22, -4);
    ctx.lineTo(24, 0);
    ctx.lineTo(22, 4);
    ctx.lineTo(15, 6);
    ctx.lineTo(12, 0);
    ctx.closePath();
    ctx.fillStyle = eyeScanner.warningBlend > 0.45
      ? "rgba(255, 30, 86, 0.88)"
      : (over ? "rgba(254, 240, 138, 0.95)" : "rgba(245, 158, 11, 0.88)");
    ctx.fill();
    ctx.strokeStyle = "#fef3c7";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = cEdge;
    for (const sy of [-10, 10]) {
      ctx.beginPath();
      ctx.arc(17, sy, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Top-Mounted Rotating Dual Autocannon Turret
    ctx.save();
    const turretBase = localToWorld(-4, -2, cx, cy, spider.angle);
    ctx.translate(turretBase.x, turretBase.y);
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
      const vib = Math.sin(weapons.barrelSpin + by) * 0.4;
      ctx.beginPath();
      ctx.moveTo(8 + recoilShift, by + vib);
      ctx.lineTo(24 + recoilShift, by + vib);
      ctx.stroke();
    }
    ctx.strokeStyle = cAccent;
    ctx.strokeRect(18 + recoilShift, -5, 3.5, 10);

    if (weapons.turretRecoil > 2.2) {
      ctx.fillStyle = "rgba(253, 224, 71, 0.9)";
      ctx.beginPath();
      ctx.moveTo(25 + recoilShift, 0);
      ctx.lineTo(35 + recoilShift, -5);
      ctx.lineTo(31 + recoilShift, 0);
      ctx.lineTo(35 + recoilShift, 5);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  function drawHologramMechaSpider(offsetX, offsetY, mode) {
    const bodyBob = spider.state === "LEAP_ATTACK" ? 0 : Math.sin(spider.hoverPhase) * 2.0;
    const crouchDrop = apex.crouchAmount * 8;
    const cx = spider.x + offsetX;
    const cy = spider.y + bodyBob + crouchDrop - apex.leapArcHeight + offsetY;
    const groundY = spider.y + offsetY;

    const isWarn = eyeScanner.warningBlend > 0.45;
    const over = isOverdriveActive();
    const stealth = isStealthActive();

    const palette = stealth ? {
      cEdge: "#94a3b8",
      cMid: "#cbd5e1",
      cAccent: "#38bdf8",
      cHullFill: "rgba(148, 163, 184, 0.05)",
      cDarkFill: "rgba(15, 23, 42, 0.14)",
      cScan: "rgba(148, 163, 184, 0.18)"
    } : over ? {
      cEdge: "#f59e0b",
      cMid: "#fef08a",
      cAccent: "#ff1e56",
      cHullFill: "rgba(245, 158, 11, 0.25)",
      cDarkFill: "rgba(65, 20, 10, 0.48)",
      cScan: "rgba(254, 240, 138, 0.38)"
    } : {
      cEdge: isWarn ? "#ff1e56" : "#38bdf8",
      cMid: isWarn ? "#fb923c" : "#bae6fd",
      cAccent: isWarn ? "#ffd166" : "#f59e0b",
      cHullFill: isWarn ? "rgba(255, 30, 86, 0.22)" : "rgba(14, 116, 144, 0.26)",
      cDarkFill: isWarn ? "rgba(95, 15, 35, 0.45)" : "rgba(8, 20, 40, 0.52)",
      cScan: isWarn ? "rgba(255, 123, 0, 0.36)" : "rgba(56, 189, 248, 0.34)"
    };

    ctx.save();
    if (mode === "MAIN") {
      ctx.globalAlpha = spider.flickerAlpha * (stealth ? 0.42 : 1.0);
      ctx.globalCompositeOperation = "lighter";
    } else {
      ctx.globalAlpha = (isWarn ? 0.56 : 0.42) * (stealth ? 0.4 : 1);
    }

    const backLegs = [];
    const frontLegs = [];
    for (const leg of spider.legs) {
      if (leg.footY < groundY - 6) backLegs.push(leg);
      else frontLegs.push(leg);
    }

    for (const leg of backLegs) {
      drawSingleLongHydraulicLeg(leg, cx, cy, offsetX, offsetY, mode, palette);
    }

    drawCockpitCoreHull(cx, cy, groundY, mode, palette);

    for (const leg of frontLegs) {
      drawSingleLongHydraulicLeg(leg, cx, cy, offsetX, offsetY, mode, palette);
    }

    ctx.restore();
  }

  function drawWeaponsFX() {
    for (const rb of mechaRailBeams) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = rb.alpha;

      ctx.strokeStyle = rb.color;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(rb.sx, rb.sy);
      ctx.lineTo(rb.tx, rb.ty);
      ctx.stroke();

      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(rb.sx, rb.sy);
      ctx.lineTo(rb.tx, rb.ty);
      ctx.stroke();
      ctx.restore();
    }

    for (const tr of mechaTracers) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = tr.alpha;
      ctx.strokeStyle = tr.color;
      ctx.lineWidth = 2.4;
      const tailX = tr.x - tr.vx * 0.025;
      const tailY = tr.y - tr.vy * 0.025;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(tr.x, tr.y);
      ctx.stroke();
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
        for (let i = 1; i < ms.trail.length; i++) {
          ctx.lineTo(ms.trail[i].x, ms.trail[i].y);
        }
        ctx.stroke();
      }
      ctx.fillStyle = "#fef08a";
      ctx.beginPath();
      ctx.arc(ms.x, ms.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawScene() {
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.translate(-window.scrollX, -window.scrollY);

    const isWarn = eyeScanner.warningBlend > 0.45;
    const over = isOverdriveActive();

    for (const rf of glitchRifts) {
      ctx.save();
      ctx.globalAlpha = rf.alpha * 0.72;
      ctx.fillStyle = rf.color;
      ctx.fillRect(rf.x, rf.y, rf.w, rf.h);
      ctx.restore();
    }

    for (const sh of portalShards) {
      ctx.save();
      ctx.translate(sh.x, sh.y);
      ctx.rotate(sh.rot);
      ctx.fillStyle = sh.color;
      ctx.globalAlpha = sh.alpha * 0.42;
      ctx.beginPath();
      ctx.moveTo(0, -sh.size);
      ctx.lineTo(sh.size * 0.88, sh.size * 0.72);
      ctx.lineTo(-sh.size * 0.78, sh.size * 0.56);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    for (const vx of holoVoxels) {
      ctx.save();
      ctx.globalAlpha = vx.alpha;
      ctx.fillStyle = vx.color;
      ctx.fillRect(vx.x, vx.y, vx.size, vx.size);
      ctx.restore();
    }

    // SKILL 2: Absorbed Data Devour Particles streaming into Cockpit Core
    for (const dp of devourParticles) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = dp.alpha;
      ctx.fillStyle = dp.color;
      ctx.fillRect(dp.x - dp.size * 0.5, dp.y - dp.size * 0.5, dp.size, dp.size);
      ctx.restore();
    }

    if (wordTarget) drawTargetLockRings(wordTarget);

    // SKILL 3: Hydraulic Slam Shockwaves
    for (const sw of slamWaves) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = sw.alpha;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.ellipse(sw.x, sw.y + 8, sw.r, sw.r * 0.52, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(sw.x, sw.y + 8, sw.r * 0.76, sw.r * 0.4, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const rp of stepRipples) {
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.strokeStyle = isWarn
        ? `rgba(255, 30, 86, ${rp.alpha})`
        : (over ? `rgba(245, 158, 11, ${rp.alpha})` : `rgba(56, 189, 248, ${rp.alpha})`);
      ctx.lineWidth = 1.7;
      ctx.stroke();
    }

    drawEyeScannerCones();
    drawWeaponsFX();

    const jitter = (Math.random() < (isWarn ? 0.65 : 0.36) ? 1 : 0) * (2.6 + glitchBurst * 8.5);
    if (jitter > 0 || glitchBurst > 0.22) {
      const shift = Math.max(2.6, jitter);
      drawHologramMechaSpider(-shift, (Math.random() - 0.5) * 3.8, "RED");
      drawHologramMechaSpider(shift, (Math.random() - 0.5) * 3.8, "AMBER");
    }

    drawHologramMechaSpider(0, 0, "MAIN");
    drawReconDrone();

    if (Math.random() < 0.36 + glitchBurst * 0.34) {
      const barY = spider.y - apex.leapArcHeight + (Math.random() - 0.5) * 145;
      const barW = 85 + Math.random() * 140;
      ctx.fillStyle = isWarn
        ? (Math.random() < 0.5 ? "rgba(255, 30, 86, 0.45)" : "rgba(255, 123, 0, 0.45)")
        : (Math.random() < 0.65 ? "rgba(56, 189, 248, 0.38)" : "rgba(245, 158, 11, 0.38)");
      ctx.fillRect(spider.x - barW * 0.5 + (Math.random() - 0.5) * 44, barY, barW, 2.5);
    }

    for (const cp of comicPops) {
      ctx.save();
      ctx.translate(cp.x, cp.y);
      ctx.rotate(cp.rot);
      ctx.scale(cp.scale, cp.scale);
      ctx.globalAlpha = cp.alpha;
      ctx.font = "900 18px Impact, sans-serif";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#040814";
      ctx.strokeText(cp.text, 0, 0);
      ctx.fillStyle = cp.color;
      ctx.fillText(cp.text, 0, 0);
      ctx.restore();
    }

    ctx.restore();
  }

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(40, now - lastTime);
    lastTime = now;
    if (hudEnabled) {
      updateSpider(dt, now);
      drawScene();
    }
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();