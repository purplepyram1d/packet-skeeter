// Packet Skeeter — Public Interactive MQTT Security Learning App.
// Runs 100% standalone in any browser (GitHub Pages / packetskeeter.io) AND links to
// server.mjs (/api/status, /api/events, /api/publish) when cloned and run locally beside Mosquitto.

const STORAGE_KEY = 'packet-skeeter-progress-v1';

const ROUTE = [
  { x: 308, y: 82, lat: 47.6062, lon: -122.3321, label: 'Hub Yard' },
  { x: 448, y: 82, lat: 47.6090, lon: -122.3320, label: 'Crossing North Gate' },
  { x: 640, y: 82, lat: 47.6120, lon: -122.3320, label: 'Near City Hospital' },
  { x: 845, y: 82, lat: 47.6240, lon: -122.3450, label: 'Near Harbor Hotel' },
  { x: 1050, y: 82, lat: 47.6360, lon: -122.3580, label: 'Near Ferry Terminal' }
];

const MISSIONS = [
  {
    id: 'leak',
    pill: '1. Passive Leak',
    title: 'Mission 1: Spot the Passive Retained Leak',
    why: 'Retained messages stay saved inside the broker and get handed automatically to any newcomer the instant they connect.',
    takeaway: 'Takeaway: Never store Wi-Fi passwords or device configs as retained messages on an open broker — strangers receive them immediately without waiting.',
    steps: [
      { id: 'leak-1', targetId: 'btn-router', doText: 'In Open Port 1883 mode, click Retain Password.', watchText: 'Watch the red RETAINED bubble pop above the Router.' },
      { id: 'leak-2', targetId: 'preset-reconnect', doText: 'Click reconnect -t \'#\' below the MQTT Terminal.', watchText: 'Watch Mosquitto hand over Winter2026! immediately on connect.' }
    ]
  },
  {
    id: 'spoof',
    pill: '2. Active Spoof',
    title: 'Mission 2: Expose Active Message Spoofing',
    why: 'Open brokers are not just read-only leaks — any outsider can forge messages onto real device topics.',
    takeaway: 'Takeaway: Without per-device authentication and Access Control Lists, an outsider can blind operators with fake gate or vehicle states.',
    steps: [
      { id: 'spoof-1', targetId: 'btn-drive', doText: 'In Open Port 1883 mode, click Drive Van 07 to lift the North Gate.', watchText: 'Watch the striped gate arm swing open and Van 07 roll past City Hospital.' },
      { id: 'spoof-2', targetId: 'btn-spoof', doText: 'Click Spoof Gate Closed (or run the spoof preset in the terminal).', watchText: 'Watch an outsider publish directly onto hub/gate/north/state and slam the gate shut.' }
    ]
  },
  {
    id: 'will',
    pill: '3. Last Will',
    title: 'Mission 3: Catch a Tamper With Last Will',
    why: 'Last Will and Testament lets the broker itself alert defenders the moment a sensor or camera goes dark abruptly.',
    takeaway: 'Takeaway: When power is cut or a client is killed with kill -9 (no DISCONNECT packet), the broker broadcasts its stored Last Will alert automatically.',
    steps: [
      { id: 'will-1', targetId: 'btn-kill-cam', doText: 'Click Kill Camera (Last Will) or run pkill -9 camera in the terminal.', watchText: 'Watch Gate Cam lose its vision cone and show X_X eyes.' },
      { id: 'will-2', targetId: 'tab-btn-alerts', doText: 'Open the Alert Engine tab to inspect the Last Will offline alert.', watchText: 'See the high-severity abrupt disconnect alert logged automatically.' }
    ]
  },
  {
    id: 'harden',
    pill: '4. Port 8883',
    title: 'Mission 4: Lock Down Port 8883 + Access Control List',
    why: 'A password on port 1883 still travels in plain text. Real hardening pairs Transport Layer Security on port 8883 with per-device topic permissions.',
    takeaway: 'Takeaway: Transport Layer Security hides credentials from wire sniffers, and Access Control Lists stop compromised devices from reading wildcards or spoofing commands.',
    steps: [
      { id: 'harden-1', targetId: 'mode-locked', doText: 'Switch the top broker switch to 2. Encrypted Port 8883 + Access Control List.', watchText: 'Watch the emerald force-field shield activate around Mosquitto.' },
      { id: 'harden-2', targetId: 'btn-drive', doText: 'Click Drive Van 07 and check Wire Capture (tshark).', watchText: 'Confirm plain-text logins turned into unreadable TLSv1.3 ciphertext.' },
      { id: 'harden-3', targetId: 'btn-spoof', doText: 'Click Spoof Gate Closed to test the shield.', watchText: 'Watch the spoof bounce off with ZAP! DENIED and fire SIEM rule MQTT-104.' }
    ]
  },
  {
    id: 'bridge',
    pill: '5. Fix Bridge',
    title: 'Mission 5: Fix a Leaky Two-Broker Bridge',
    why: 'Internal sensors often end up on public internet brokers because an internal bridge used a careless topic # both 0 wildcard rule.',
    takeaway: 'Takeaway: Always bridge with a narrow outbound-only allowlist and rewrite internal prefixes so passwords and control topics stay inside the private network.',
    steps: [
      { id: 'bridge-1', targetId: 'mode-bridge-leaky', doText: 'Switch to 3. Leaky Bridge (1884 to 1883), then click Retain Password.', watchText: 'Watch the internal password leak onto Public Edge 1883.' },
      { id: 'bridge-2', targetId: 'mode-bridge-locked', doText: 'Switch to 4. Locked Outbound Bridge, then click Retain Password again.', watchText: 'Watch the password bounce back and stay trapped inside private port 1884.' },
      { id: 'bridge-3', targetId: 'btn-noise', doText: 'Click Cold Room to verify the allowlist.', watchText: 'Watch harmless temperature cross cleanly as public/northport/coldroom/2/temperature.' }
    ]
  }
];

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const state = {
  mode: 'open',
  activeTab: 'wire',
  activeMissionId: 'leak',
  spotlightEl: null,
  spotlightTimer: null,
  completedSteps: new Set(),
  completedMissions: new Set(),
  liveServer: false,
  liveMqttConnected: false,
  soundOn: false,
  theme: 'dark',
  gateOpen: false,
  gateOpenCount: 0,
  vanIndex: 0,
  vanDriving: false,
  cameraOnline: true,
  retainedRouter: false,
  simHour: 5,
  simMinute: 55,
  playing24h: false,
  speed: 2,
  simTimer: null,
  driveTimers: [],
  tacticalAlerts: new Map(),
  siemAlerts: [],
  quietCount: 0,
  lastSnapshot: null,
  lastCliCommand: "mosquitto_sub -h 127.0.0.1 -t '#' -v"
};

function loadProgress() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (raw && Array.isArray(raw.steps)) raw.steps.forEach(s => state.completedSteps.add(s));
    if (raw && Array.isArray(raw.missions)) raw.missions.forEach(m => state.completedMissions.add(m));
    const firstOpen = MISSIONS.find(m => !state.completedMissions.has(m.id));
    if (firstOpen) state.activeMissionId = firstOpen.id;
  } catch {}
}

function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      steps: [...state.completedSteps],
      missions: [...state.completedMissions]
    }));
  } catch {}
}

// ---------- Optional gentle Web Audio synth FX ----------
let audioCtx = null;
function playTone(type) {
  if (!state.soundOn) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    if (type === 'buzz') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.08);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now); osc.stop(now + 0.09);
    } else if (type === 'zap') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.14);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.start(now); osc.stop(now + 0.15);
    } else if (type === 'win') {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = 'sine'; o.connect(g); g.connect(audioCtx.destination);
        o.frequency.setValueAtTime(freq, now + i * 0.07);
        g.gain.setValueAtTime(0.055, now + i * 0.07);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.22);
        o.start(now + i * 0.07); o.stop(now + i * 0.07 + 0.23);
      });
    } else if (type === 'gate') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.linearRampToValueAtTime(540, now + 0.1);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.start(now); osc.stop(now + 0.11);
    }
  } catch {}
}

// ---------- Celebration Confetti inside SVG ----------
function burstConfetti() {
  const layer = $('confetti-layer');
  if (!layer) return;
  const colors = ['#38bdf8', '#34d399', '#fbbf24', '#fb7185', '#a78bfa'];
  for (let i = 0; i < 36; i++) {
    const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    const x = 350 + Math.random() * 500;
    const y = 80 + Math.random() * 60;
    const vx = (Math.random() - 0.5) * 6;
    const vy = -3 - Math.random() * 4;
    r.setAttribute('width', '8');
    r.setAttribute('height', '5');
    r.setAttribute('rx', '1.5');
    r.setAttribute('fill', colors[i % colors.length]);
    layer.appendChild(r);
    let cx = x, cy = y, cvy = vy, rot = Math.random() * 360;
    const start = performance.now();
    function fall(now) {
      const elapsed = now - start;
      cx += vx;
      cvy += 0.22;
      cy += cvy;
      rot += 9;
      r.setAttribute('transform', `translate(${cx.toFixed(1)}, ${cy.toFixed(1)}) rotate(${rot.toFixed(0)})`);
      r.setAttribute('opacity', String(Math.max(0, 1 - elapsed / 1700)));
      if (elapsed < 1700) requestAnimationFrame(fall);
      else r.remove();
    }
    requestAnimationFrame(fall);
  }
}

// ---------- UI Helpers ----------
let toastTimer = null;
function showToast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2900);
}

function setExplainer(title, detail, cliCmd = null) {
  if (cliCmd) state.lastCliCommand = cliCmd;
  $('explainer').firstElementChild.innerHTML = `<strong>${esc(title)}:</strong> <span style="color:var(--muted);">${esc(detail)}</span>`;
}

function nowTime() { return new Date().toTimeString().slice(0, 8); }

function appendLog(containerId, html) {
  const box = $(containerId);
  const div = document.createElement('div');
  div.className = 'log-line';
  div.innerHTML = html;
  box.appendChild(div);
  while (box.children.length > 140) box.firstChild.remove();
  box.scrollTop = box.scrollHeight;
}

function markTabNew(tabName) {
  if (state.activeTab === tabName) return;
  const btn = $(`tab-btn-${tabName}`);
  if (btn) btn.classList.add('has-new');
}

function clearSpotlight() {
  if (state.spotlightEl) {
    state.spotlightEl.classList.remove('spotlight-target');
    state.spotlightEl = null;
  }
  clearTimeout(state.spotlightTimer);
}

function spotlightNextStep() {
  clearSpotlight();
  const mission = MISSIONS.find(m => m.id === state.activeMissionId) || MISSIONS[0];
  const nextStep = mission.steps.find(s => !state.completedSteps.has(s.id));
  if (!nextStep) {
    showToast('This mission is already complete — pick the next mission!');
    return;
  }
  const el = $(nextStep.targetId);
  if (!el) return;
  el.classList.add('spotlight-target');
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  state.spotlightEl = el;
  showToast(`Spotlight: ${nextStep.doText}`);
  state.spotlightTimer = setTimeout(clearSpotlight, 6500);
}

// ---------- Guided Missions Ribbon + Walkthrough ----------
function renderMissions() {
  const pills = $('mission-pills');
  pills.innerHTML = '';
  for (const m of MISSIONS) {
    const done = state.completedMissions.has(m.id);
    const selected = state.activeMissionId === m.id;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `mission-pill${done ? ' done' : ''}${selected ? ' selected' : ''}`;
    btn.innerHTML = `<span>${done ? '✓' : '○'}</span><span>${esc(m.pill)}</span>`;
    btn.addEventListener('click', () => {
      clearSpotlight();
      state.activeMissionId = m.id;
      renderMissions();
    });
    pills.appendChild(btn);
  }
  $('missions-progress').textContent = `${state.completedMissions.size} / ${MISSIONS.length}`;
  $('badge-swatter').classList.toggle('hidden', state.completedMissions.size < MISSIONS.length);

  const mission = MISSIONS.find(m => m.id === state.activeMissionId) || MISSIONS[0];
  const isDone = state.completedMissions.has(mission.id);
  const firstPending = mission.steps.find(s => !state.completedSteps.has(s.id));
  const nextUnfinishedMission = MISSIONS.find(m => !state.completedMissions.has(m.id));

  const chipsHtml = mission.steps.map((s, idx) => {
    const stepDone = state.completedSteps.has(s.id);
    const isNext = firstPending && firstPending.id === s.id;
    return `<div class="step-chip${stepDone ? ' done' : isNext ? ' next-up' : ''}">
      <div><strong>${stepDone ? '✓ Done' : `Step ${idx + 1}`}:</strong> ${esc(s.doText)}</div>
      <div style="color:var(--muted);font-size:11.5px;">${esc(s.watchText)}</div>
    </div>`;
  }).join('');

  $('walkthrough-bar').innerHTML = `
    <div class="walkthrough-top">
      <div>
        <strong>${esc(mission.title)}</strong>
        <span style="color:var(--muted);margin-left:8px;">${esc(mission.why)}</span>
      </div>
      <div style="display:flex;align-items:center;gap:6px;">
        ${!isDone ? '<button type="button" id="btn-spotlight" class="warn" style="padding:4px 10px;font-size:12px;">Spotlight Next Step</button>' : ''}
      </div>
    </div>
    <div class="step-chips">${chipsHtml}</div>
    ${isDone ? `<div class="takeaway-banner">
      <span><strong>${esc(mission.takeaway)}</strong></span>
      ${nextUnfinishedMission ? `<button type="button" id="btn-next-mission" class="primary" style="padding:4px 10px;font-size:12px;">Next: ${esc(nextUnfinishedMission.pill)}</button>` : '<span class="pill live">All 5 Missions Mastered!</span>'}
    </div>` : ''}
  `;

  $('btn-spotlight')?.addEventListener('click', spotlightNextStep);
  $('btn-next-mission')?.addEventListener('click', () => {
    clearSpotlight();
    state.activeMissionId = nextUnfinishedMission.id;
    renderMissions();
  });
}

function completeStep(stepId) {
  if (state.completedSteps.has(stepId)) return;
  clearSpotlight();
  state.completedSteps.add(stepId);

  for (const m of MISSIONS) {
    if (!state.completedMissions.has(m.id) && m.steps.every(s => state.completedSteps.has(s.id))) {
      state.completedMissions.add(m.id);
      playTone('win');
      if (state.completedMissions.size === MISSIONS.length) {
        burstConfetti();
        showToast('All 5 Missions Complete — Certified Skeeter Swatter unlocked!');
      } else {
        showToast(`Mission Complete: ${m.pill}`);
      }
    }
  }
  saveProgress();
  renderMissions();
}

// ---------- Animated Winged Skeeter Packet Bug ----------
function flySkeeter(pathId, color, label, blocked = false) {
  const path = $(pathId);
  const layer = $('packet-layer');
  if (!path || !layer) return;

  const len = path.getTotalLength();
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  const wingL = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
  wingL.setAttribute('cx', '-4'); wingL.setAttribute('cy', '-5');
  wingL.setAttribute('rx', '6'); wingL.setAttribute('ry', '3');
  wingL.setAttribute('fill', '#e0f2fe'); wingL.setAttribute('opacity', '0.78');

  const wingR = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
  wingR.setAttribute('cx', '4'); wingR.setAttribute('cy', '-5');
  wingR.setAttribute('rx', '6'); wingR.setAttribute('ry', '3');
  wingR.setAttribute('fill', '#e0f2fe'); wingR.setAttribute('opacity', '0.78');

  const body = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  body.setAttribute('r', '6.5'); body.setAttribute('fill', color);
  body.setAttribute('stroke', '#0f111a'); body.setAttribute('stroke-width', '1.6');

  const txt = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  txt.setAttribute('y', '-13'); txt.setAttribute('text-anchor', 'middle');
  txt.setAttribute('font-size', '11.5'); txt.setAttribute('font-weight', '700');
  txt.setAttribute('fill', color);
  txt.textContent = label;

  g.append(wingL, wingR, body, txt);
  layer.appendChild(g);

  const start = performance.now();
  const duration = 640;
  const limit = blocked ? 0.48 : 1;

  function frame(now) {
    const t = Math.min(1, (now - start) / duration);
    const pt = path.getPointAtLength(len * t * limit);
    const flap = Math.sin(now * 0.055) * 18;
    wingL.setAttribute('transform', `rotate(${-20 + flap} -4 -5)`);
    wingR.setAttribute('transform', `rotate(${20 - flap} 4 -5)`);
    g.setAttribute('transform', `translate(${pt.x}, ${pt.y})`);
    if (t < 1) {
      requestAnimationFrame(frame);
    } else if (blocked) {
      txt.textContent = 'ZAP! DENIED';
      txt.setAttribute('fill', '#fb7185');
      body.setAttribute('fill', '#fb7185');
      playTone('zap');
      setTimeout(() => g.remove(), 460);
    } else {
      setTimeout(() => g.remove(), 110);
    }
  }
  requestAnimationFrame(frame);
}

// ---------- Compound Visuals ----------
function setGate(open) {
  state.gateOpen = open;
  const g = $('gate-assembly');
  g.classList.toggle('gate-open', open);
  g.classList.toggle('gate-closed', !open);
  $('gate-state-txt').textContent = open ? 'OPEN' : 'CLOSED';
  $('gate-lamp').setAttribute('fill', open ? 'var(--mint)' : 'var(--coral)');
  playTone('gate');
  if (open && state.mode === 'open') completeStep('spoof-1');
}

function moveVan(idx, customCoords = null) {
  const pt = ROUTE[idx];
  state.vanIndex = idx;
  $('van-group').setAttribute('transform', `translate(${pt.x}, ${pt.y})`);
  $('van-coords-txt').textContent = customCoords || `Van 07: ${pt.lat.toFixed(4)}, ${pt.lon.toFixed(4)} (${pt.label})`;
  if (idx === 2) {
    $('pin-hospital').classList.add('beacon-ping');
    setTimeout(() => $('pin-hospital').classList.remove('beacon-ping'), 2600);
  }
}

function setPowerDisplay(watts) {
  const clamped = Math.max(800, Math.min(7500, watts));
  $('power-bar').setAttribute('width', String(Math.round((clamped / 7500) * 116)));
  $('power-txt').textContent = `${clamped} W`;
  const active = clamped > 3500;
  document.querySelectorAll('.wh-win').forEach(w => w.setAttribute('fill', active ? '#fbbf24' : '#334155'));
}

function updateDayNightVisuals() {
  const h = state.simHour, m = state.simMinute;
  $('sim-clock').textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  let phase = 'Day', nightOpacity = 0, beamOpacity = 0.12;
  if (h >= 21 || h < 5) { phase = 'Night'; nightOpacity = 0.42; beamOpacity = 0.92; }
  else if (h === 5 || h === 6) { phase = 'Dawn'; nightOpacity = 0.2; beamOpacity = 0.55; }
  else if (h >= 18 && h <= 20) { phase = 'Dusk'; nightOpacity = 0.26; beamOpacity = 0.68; }
  $('day-badge').textContent = phase;
  $('night-overlay').style.opacity = String(nightOpacity);
  $('van-beams').setAttribute('opacity', String(beamOpacity));
}

function setCameraVisual(online) {
  state.cameraOnline = online;
  $('cam-box').setAttribute('stroke', online ? 'var(--mint)' : 'var(--coral)');
  $('cam-led').setAttribute('fill', online ? 'var(--mint)' : 'var(--coral)');
  $('cam-cone').setAttribute('opacity', online ? '1' : '0');
  $('cam-dead-fx').setAttribute('opacity', online ? '0' : '1');
  $('cam-status-txt').textContent = online ? 'Online (Will)' : 'OFFLINE!';
  $('broker-will').textContent = online ? 'Last Will armed: cam-gate' : 'Last Will FIRED!';
}

// ---------- Alert Engine & SIEM Panels ----------
function renderAlerts() {
  const count = state.tacticalAlerts.size;
  $('tab-alert-count').textContent = String(count);
  $('cap-alerts-num').textContent = String(count);
  $('cap-quiet-num').textContent = String(state.quietCount);
  $('alerts-last').textContent = `${count} alerts | ${state.quietCount} quiet`;

  const list = $('alerts-list');
  if (!count) {
    list.innerHTML = '<span style="color:var(--muted);">No tactical alerts yet. Drive Van 07, retain the router password, or hit Play 24h to see how an alert engine separates sensitive leaks from routine noise.</span>';
    return;
  }
  list.innerHTML = '';
  for (const a of [...state.tacticalAlerts.values()].reverse()) {
    const div = document.createElement('div');
    div.className = `alert-card${a.severity === 'medium' ? ' med' : ''}`;
    div.innerHTML = `<div style="display:flex;justify-content:space-between;gap:8px;"><strong>${esc(a.rule)}</strong><span class="mono" style="color:${a.severity === 'high' ? 'var(--coral)' : 'var(--amber)'};text-transform:uppercase;">${esc(a.severity)}</span></div><div style="color:var(--muted);margin-top:2px;">${esc(a.detail)}</div><div class="mono" style="color:var(--cyan);margin-top:2px;">${esc(a.topic)}</div>`;
    list.appendChild(div);
  }
}

function addTactical(id, severity, rule, topic, detail) {
  if (!state.tacticalAlerts.has(id)) {
    state.tacticalAlerts.set(id, { id, severity, rule, topic, detail });
    markTabNew('alerts');
    renderAlerts();
  }
}

function renderSiem() {
  $('tab-siem-count').textContent = String(state.siemAlerts.length);
  $('siem-last').textContent = state.siemAlerts.length ? `Latest: ${state.siemAlerts[0].ruleId} (Lvl ${state.siemAlerts[0].level})` : 'Rules MQTT-101 to 105';
  const list = $('siem-alerts-list');
  if (!state.siemAlerts.length) {
    list.innerHTML = '<span style="color:var(--muted);">No SIEM alerts yet. Try 6x Brute Force, nmap mqtt-subscribe, sub "$SYS/#", or spoof a write in Encrypted Port 8883 mode.</span>';
    return;
  }
  list.innerHTML = '';
  for (const w of state.siemAlerts.slice(0, 25)) {
    const div = document.createElement('div');
    div.className = `alert-card ${w.level >= 8 ? 'siem-hi' : 'siem-med'}`;
    div.innerHTML = `<div style="display:flex;justify-content:space-between;gap:8px;"><strong>${esc(w.ruleId)} · Level ${w.level}</strong><span class="mono" style="color:var(--violet);">${esc(w.mitre)} · ${esc(w.time)}</span></div><div style="margin-top:2px;color:var(--muted);">${esc(w.description)}</div>`;
    list.appendChild(div);
  }
}

function fireSiem(ruleId, level, mitre, description) {
  state.siemAlerts.unshift({ ruleId, level, mitre, description, time: nowTime() });
  if (state.siemAlerts.length > 50) state.siemAlerts.length = 50;
  flySkeeter('wire-broker-siem', level >= 8 ? '#fb7185' : '#a78bfa', ruleId, false);
  markTabNew('siem');
  renderSiem();
}

// ---------- Core Message Pipeline ----------
function processMessage({ topic, payload, retain = false, kind = 'leak', user = 'van7', pass = 'labpass-van7', spoofed = false, isWill = false, fromLiveServer = false }) {
  const ts = nowTime();
  const locked = state.mode === 'locked';
  const bridgeLeaky = state.mode === 'bridge-leaky';
  const bridgeLocked = state.mode === 'bridge-locked';

  if (!fromLiveServer && state.liveServer && state.liveMqttConnected && !(spoofed && locked)) {
    void fetch('/api/publish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic, payload, retain })
    }).catch(() => {});
  }

  if (spoofed && locked) {
    flySkeeter('wire-pub-broker', '#fb7185', 'SPOOF', true);
    appendLog('terminal-log', `<span style="color:var(--coral)">[${ts}] Broker Denied PUBLISH on ${esc(topic)} (Access Control List blocked unauthorized writer)</span>`);
    appendLog('pane-wire', `<span style="color:var(--mint)">[${ts}] TCP 8883 TLSv1.3 Application Data [encrypted] — unauthorized write dropped</span>`);
    markTabNew('wire');
    fireSiem('MQTT-104', 8, 'T1046', `Access Control List denied publish on ${topic} by unauthorized client`);
    setExplainer('Spoof Bounced Off the Shield', 'Encrypted Port 8883 plus per-device Access Control Lists rejected the spoofed command and raised SIEM rule MQTT-104 (Level 8).', `mosquitto_pub -h 127.0.0.1 -p 8883 --cafile ca.crt -u van7 -P labpass-van7 -t '${topic}' -m '${payload}'`);
    completeStep('harden-3');
    return false;
  }

  if (spoofed && bridgeLocked) {
    flySkeeter('wire-broker-outsider', '#fb7185', 'INBOUND', true);
    appendLog('terminal-log', `<span style="color:var(--mint)">[${ts}] Outbound-only bridge ignored inbound spoof from public port 1883!</span>`);
    setExplainer('Inbound Command Blocked by Outbound Bridge', 'Because the locked bridge uses direction "out", nothing published on public port 1883 can travel back into private port 1884.');
    return false;
  }

  const color = isWill ? '#fbbf24' : kind === 'noise' ? '#9aa5c4' : locked ? '#34d399' : '#fb7185';
  const shortTag = topic.split('/').slice(-2).join('/').slice(0, 18);
  playTone('buzz');
  if (!isWill) flySkeeter('wire-pub-broker', color, shortTag, false);

  if (locked) {
    const hex = Array.from({ length: 8 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')).join(' ');
    appendLog('pane-wire', `<span style="color:var(--muted)">[${ts}]</span> <span style="color:var(--mint)">127.0.0.1:8883 TLSv1.3 Application Data [${hex} ...] (unreadable ciphertext)</span>`);
    markTabNew('wire');
    completeStep('harden-2');
  } else {
    const portLabel = bridgeLeaky ? '1884 to 1883' : bridgeLocked ? '1884' : '1883';
    const creds = spoofed ? 'anonymous' : `${user}/${pass}`;
    appendLog('pane-wire', `<span style="color:var(--muted)">[${ts}]</span> <span style="color:${color}">TCP ${portLabel} MQTT PUBLISH | login=${esc(creds)} | ${esc(topic)} | ${esc(payload)}</span>`);
  }

  setTimeout(() => {
    const forDispatch = topic.startsWith('hub/fleet/') || topic.startsWith('hub/gate/') || topic.startsWith('hub/camera/');
    if (forDispatch) {
      flySkeeter('wire-broker-dispatch', color, shortTag, false);
      $('dispatch-last').textContent = `${shortTag}: ${payload.slice(0, 20)}`;
    }

    flySkeeter('wire-broker-alerts', color, shortTag, false);

    if (locked) {
      flySkeeter('wire-broker-outsider', '#fb7185', 'BLOCKED', true);
      $('outsider-last').textContent = 'CONNACK 5: Refused';
    } else if (bridgeLocked) {
      const allowedOut = topic.startsWith('hub/coldroom/');
      if (allowedOut) {
        const rewritten = topic.replace(/^hub\//, 'public/northport/');
        flySkeeter('wire-broker-outsider', '#9aa5c4', 'public/temp', false);
        $('outsider-last').textContent = rewritten;
        appendLog('terminal-log', `<span style="color:var(--muted)">[${ts}] [Public 1883]</span> <span style="color:var(--mint)">${esc(rewritten)}</span> ${esc(payload)}`);
        completeStep('bridge-3');
      } else {
        flySkeeter('wire-broker-outsider', '#fb7185', 'HELD INSIDE', true);
        $('outsider-last').textContent = 'Blocked by allowlist';
        if (topic === 'hub/router/config') completeStep('bridge-2');
      }
    } else {
      const outTag = bridgeLeaky ? 'LEAK 1883' : shortTag;
      flySkeeter('wire-broker-outsider', color, outTag, false);
      $('outsider-last').textContent = `${bridgeLeaky ? '[Bridged] ' : ''}${topic.slice(0, 26)}`;
      appendLog('terminal-log', `<span style="color:var(--muted)">[${ts}]</span> <span style="color:${color}">${esc(topic)}</span> ${esc(payload)}${retain ? ' <span style="color:var(--amber)">[RETAINED]</span>' : ''}`);
      if (bridgeLeaky && topic === 'hub/router/config') completeStep('bridge-1');
    }

    if (fromLiveServer) {
      if (topic.endsWith('/gate/north/state')) setGate(/open/i.test(payload));
      else if (topic.includes('/camera/') && /offline/i.test(payload)) setCameraVisual(false);
      else if (topic.endsWith('/router/config') && payload) {
        state.retainedRouter = true;
        $('router-sub').textContent = 'RETAINED pw!';
        $('router-bubble').setAttribute('opacity', '1');
        $('broker-retained').textContent = 'Retained store: 1 msg';
      } else if (topic.includes('/power') && /watts/i.test(payload)) {
        try { setPowerDisplay(JSON.parse(payload).watts); } catch {}
      }
    }

    if (kind === 'noise' || topic.includes('aquarium') || topic.includes('coldroom') || topic.endsWith('heartbeat')) {
      state.quietCount++;
      renderAlerts();
    } else if (topic.endsWith('/router/config') || /password/i.test(payload)) {
      addTactical('cred', 'high', 'Credential in the clear', topic, 'Router Wi-Fi password published on a readable broker.');
    } else if (topic.startsWith('hub/fleet/')) {
      if (payload.includes('47.612')) addTactical('near-hosp', 'high', 'Live position near a landmark', topic, 'Passed within 2 kilometers of City Hospital.');
      if (payload.includes('47.636')) addTactical('track', 'medium', 'Movement track exposed', topic, 'Sequential coordinates revealed the full delivery route.');
    } else if (topic.endsWith('/gate/north/state') && /open/i.test(payload)) {
      state.gateOpenCount++;
      if (state.gateOpenCount >= 2) addTactical('shift', 'high', 'Shift pattern visible', topic, 'Repeated gate openings reveal facility shift-change schedule.');
    } else if (topic.startsWith('mesh/')) {
      addTactical('radio', 'medium', 'Radio message bridged to broker', topic, 'Off-grid radio convoy text is readable on the broker.');
    } else if (isWill || (topic.includes('camera') && /offline/i.test(payload))) {
      addTactical('will', 'high', 'Abrupt sensor disconnect (Last Will)', topic, 'Gate camera vanished without DISCONNECT; broker published Last Will offline alert.');
      if (state.activeTab === 'alerts') completeStep('will-2');
    }
  }, 390);

  return true;
}

// ---------- Mode Switching ----------
function setMode(mode) {
  state.mode = mode;
  document.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('active-mode', b.dataset.mode === mode));
  $('shield-dome').classList.toggle('active', mode === 'locked' || mode === 'bridge-locked');

  if (mode === 'open') {
    $('topology-mode-txt').textContent = 'Open Port 1883 — Plain text, anonymous allowed, outsider receives #';
    $('wire-port-label').textContent = 'Port 1883 (Plain Text)';
    $('wire-outsider-label').textContent = 'Subscribed to # (Open)';
    $('broker-title').textContent = 'Mosquitto Broker';
    $('broker-addr').textContent = '127.0.0.1 : 1883 (Open)';
    $('broker-rect').setAttribute('stroke', 'var(--cyan)');
    $('outsider-title').textContent = 'Outsider (#)';
    $('outsider-rect').setAttribute('stroke', 'var(--coral)');
    $('outsider-last').textContent = 'Listening silently';
    $('term-status-pill').textContent = 'Subscribed: # (Open 1883)';
    $('term-status-pill').className = 'pill danger';
    setExplainer('Open Port 1883', 'Unencrypted and open to anyone. Credentials appear in plain text inside Wire Capture (tshark) and every topic streams straight into the outsider terminal.');
  } else if (mode === 'locked') {
    $('topology-mode-txt').textContent = 'Encrypted Port 8883 + Access Control List — Ciphertext on wire, outsider blocked';
    $('wire-port-label').textContent = 'Port 8883 (Transport Layer Security)';
    $('wire-outsider-label').textContent = 'Access Control List: Denied';
    $('broker-title').textContent = 'Hardened Mosquitto';
    $('broker-addr').textContent = '127.0.0.1 : 8883 (Locked)';
    $('broker-rect').setAttribute('stroke', 'var(--mint)');
    $('outsider-title').textContent = 'Outsider (#)';
    $('outsider-rect').setAttribute('stroke', 'var(--muted)');
    $('outsider-last').textContent = 'CONNACK 5: Refused';
    $('term-status-pill').textContent = 'Locked (Port 8883 + ACL)';
    $('term-status-pill').className = 'pill live';
    setExplainer('Encrypted Port 8883 + Access Control List', 'Click Drive Van 07 to verify ciphertext in Wire Capture (tshark), then click Spoof Gate Closed to watch the emerald shield zap it.');
    completeStep('harden-1');
  } else if (mode === 'bridge-leaky') {
    $('topology-mode-txt').textContent = 'Leaky Bridge — Private Site 1884 forwards topic # both 0 to Public Edge 1883';
    $('wire-port-label').textContent = 'Private 1884 bridged to 1883';
    $('wire-outsider-label').textContent = 'topic # both 0 (Leaking!)';
    $('broker-title').textContent = 'Site 1884 + Bridge';
    $('broker-addr').textContent = '1884 bridged to Edge 1883';
    $('broker-rect').setAttribute('stroke', 'var(--amber)');
    $('outsider-title').textContent = 'Public Edge 1883';
    $('outsider-rect').setAttribute('stroke', 'var(--coral)');
    $('outsider-last').textContent = 'Receiving internal topics!';
    $('term-status-pill').textContent = 'Public Edge 1883 (Leaky)';
    $('term-status-pill').className = 'pill warn';
    setExplainer('Leaky Two-Way Bridge', 'Devices only publish to private port 1884, but topic # both 0 leaks private passwords onto public port 1883. Click Retain Password to see it happen.');
  } else {
    $('topology-mode-txt').textContent = 'Locked Outbound Bridge — Only coldroom/+/temperature out 0 crosses to Public 1883';
    $('wire-port-label').textContent = 'Private 1884 (Allowlist Only)';
    $('wire-outsider-label').textContent = 'coldroom temp out 0 only';
    $('broker-title').textContent = 'Locked Bridge 1884';
    $('broker-addr').textContent = 'Outbound Allowlist Active';
    $('broker-rect').setAttribute('stroke', 'var(--mint)');
    $('outsider-title').textContent = 'Public Edge 1883';
    $('outsider-rect').setAttribute('stroke', 'var(--mint)');
    $('outsider-last').textContent = 'public/northport/temp only';
    $('term-status-pill').textContent = 'Outbound Allowlist Only';
    $('term-status-pill').className = 'pill live';
    setExplainer('Locked Outbound Bridge', 'Click Retain Password (blocked from leaving port 1884), then click Cold Room (only harmless temperature crosses safely).');
  }
}

// ---------- Scenario Actions ----------
function driveVanOutGate() {
  if (state.vanDriving) return;
  state.vanDriving = true;
  moveVan(0);
  setGate(true);

  processMessage({
    topic: 'hub/gate/north/state',
    payload: `{"state":"open","local_time":"${$('sim-clock').textContent}"}`,
    user: 'gate-north',
    pass: 'labpass-gate'
  });

  setExplainer(
    'Van 07 Crossing North Gate',
    'Watch the striped barrier lift and Van 07 roll past City Hospital, Harbor Hotel, and Ferry Terminal while skeeter packets buzz through the broker.',
    `mosquitto_pub -h 127.0.0.1 -t 'hub/fleet/van-07/gps' -m '{"lat":47.6120,"lon":-122.3320,"speed_kmh":36}'`
  );

  ROUTE.slice(1).forEach((pt, idx) => {
    const t = setTimeout(() => {
      moveVan(idx + 1);
      processMessage({
        topic: 'hub/fleet/van-07/gps',
        payload: `{"lat":${pt.lat.toFixed(4)},"lon":${pt.lon.toFixed(4)},"speed_kmh":36}`,
        user: 'van7',
        pass: 'labpass-van7'
      });
      if (idx === 1) {
        setGate(false);
        processMessage({
          topic: 'hub/gate/north/state',
          payload: `{"state":"closed","local_time":"${$('sim-clock').textContent}"}`,
          user: 'gate-north',
          pass: 'labpass-gate'
        });
      }
      if (idx === ROUTE.length - 2) state.vanDriving = false;
    }, (idx + 1) * 1000);
    state.driveTimers.push(t);
  });
}

function retainRouterPassword() {
  state.retainedRouter = true;
  $('router-sub').textContent = 'RETAINED pw!';
  $('router-bubble').setAttribute('opacity', '1');
  $('broker-retained').textContent = 'Retained store: 1 msg';
  const cmd = `mosquitto_pub -h 127.0.0.1 -r -t 'hub/router/config' -m '{"ssid":"HUB-OPS-WIFI","password":"Winter2026!"}'`;
  appendLog('terminal-log', `<span style="color:var(--muted)">$ ${esc(cmd)}</span>`);
  processMessage({
    topic: 'hub/router/config',
    payload: '{"ssid":"HUB-OPS-WIFI","password":"Winter2026!"}',
    retain: true,
    user: 'router1',
    pass: 'labpass-router'
  });
  setExplainer('Retained Router Password Stored', 'Mosquitto saved this password because of the -r retain flag. Click reconnect -t "#" below the terminal to see a brand-new subscriber receive it immediately.', cmd);
  if (state.mode === 'open') completeStep('leak-1');
}

function spoofGateClosed() {
  const cmd = `mosquitto_pub -h 127.0.0.1 -t 'hub/gate/north/state' -m '{"state":"closed","spoofed":true}'`;
  appendLog('terminal-log', `<span style="color:var(--coral)">$ ${esc(cmd)}</span>`);
  const ok = processMessage({
    topic: 'hub/gate/north/state',
    payload: '{"state":"closed","spoofed":true}',
    spoofed: true
  });
  if (ok) {
    setGate(false);
    setExplainer('Gate Spoofed Closed From Terminal', 'An outsider published directly onto hub/gate/north/state and closed the gate on every subscriber screen. Switch to Encrypted Port 8883 to see it blocked.', cmd);
    completeStep('spoof-2');
  }
}

function killCameraLastWill() {
  if (!state.cameraOnline) {
    setCameraVisual(true);
    processMessage({
      topic: 'hub/camera/gate-north/status',
      payload: '{"status":"online"}',
      retain: true,
      user: 'cam-gate',
      pass: 'labpass-cam'
    });
    setExplainer('Gate Camera Back Online', 'Camera reconnected and re-armed its Last Will and Testament inside Mosquitto.');
    return;
  }
  setCameraVisual(false);
  const cmd = `pkill -9 -f 'cam-gate-north'`;
  appendLog('terminal-log', `<span style="color:var(--amber)">$ ${esc(cmd)}  # Abrupt kill — no DISCONNECT packet!</span>`);
  completeStep('will-1');
  processMessage({
    topic: 'hub/camera/gate-north/status',
    payload: '{"status":"offline","reason":"unexpected_disconnect"}',
    retain: true,
    isWill: true
  });
  setExplainer('Last Will and Testament Fired', 'Because kill -9 dropped the connection with zero goodbye packet, Mosquitto automatically broadcast the offline alert. Open the Alert Engine tab to see it logged!', cmd);
}

function sendRadioMessage() {
  const el = $('dev-radio');
  el.classList.add('radio-pulsing');
  setTimeout(() => el.classList.remove('radio-pulsing'), 2400);
  const cmd = `mosquitto_pub -h 127.0.0.1 -t 'mesh/radio/longfast/node07' -m '{"from":"node07","text":"Delivery group leaves north gate 06:00"}'`;
  processMessage({
    topic: 'mesh/radio/longfast/node07',
    payload: '{"from":"node07","text":"Delivery group leaves north gate 06:00"}',
    user: 'mesh-gw',
    pass: 'labpass-mesh'
  });
  setExplainer('Bridged Off-Grid Radio Text', 'An off-grid radio gateway bridged its text channel onto MQTT, exposing operational messages to anyone subscribed.', cmd);
}

function sendNoise() {
  const temp = (2.3 + Math.random() * 0.6).toFixed(1);
  $('coldroom-txt').textContent = `${temp}°C · quiet`;
  processMessage({
    topic: 'hub/coldroom/2/temperature',
    payload: `{"celsius":${temp}}`,
    kind: 'noise',
    user: 'sensor2',
    pass: 'labpass-s2'
  });
  setTimeout(() => {
    processMessage({
      topic: 'hub/heartbeat',
      payload: 'ok',
      kind: 'noise',
      user: 'sensor2',
      pass: 'labpass-s2'
    });
  }, 260);
  setExplainer('Routine Sensor Chatter Kept Quiet', 'Cold-room temperature and heartbeat messages buzz past as grey skeeters and increment Quiet Noise Ignored in the Alert Engine without causing false alarms.');
}

function sendFishTank() {
  const temp = (24.5 + Math.random() * 0.6).toFixed(1);
  $('aqua-txt').textContent = `${temp}°C · bubbles ok`;
  const cmd = `mosquitto_pub -h 127.0.0.1 -t 'home/aquarium/tank1/temp' -m '{"celsius":${temp},"filter":"bubbles_ok"}'`;
  processMessage({
    topic: 'home/aquarium/tank1/temp',
    payload: `{"celsius":${temp},"filter":"bubbles_ok"}`,
    kind: 'noise',
    user: 'fish-tank',
    pass: 'bubbles'
  });
  setExplainer('Smart Fish Tank (Signal vs Noise Lesson)', 'Most open Internet of Things brokers on the internet are harmless clutter like smart aquariums and thermostats. Good monitoring keeps them in the Quiet column.', cmd);
}

function runBruteForceSpray() {
  const cmd = `for i in 1 2 3 4 5 6; do mosquitto_pub -h 127.0.0.1 -u admin -P wrongpass$i -t hub/test -m probe; done`;
  appendLog('terminal-log', `<span style="color:var(--coral)">$ ${esc(cmd)}</span>`);
  for (let i = 1; i <= 6; i++) {
    setTimeout(() => {
      flySkeeter('wire-pub-broker', '#fb7185', `TRY ${i}`, true);
      fireSiem('MQTT-101', 5, 'T1110', `Broker authentication refused (CONNACK 5) for client admin attempt ${i}`);
      if (i === 5) {
        fireSiem('MQTT-102', 10, 'T1110', 'Broker brute force detected: 5 or more failed logins within 60 seconds');
        showToast('SIEM Rule MQTT-102 (Level 10 Brute Force) Fired!');
      }
    }, i * 190);
  }
  setExplainer('SIEM Brute-Force Escalation', 'Open the SIEM Audit Logs tab: five failed logins within 60 seconds escalate rule MQTT-101 (Level 5) into rule MQTT-102 (Level 10 Brute Force, MITRE T1110).', cmd);
}

// ---------- 24-Hour Compressed Simulation ----------
function tick24h() {
  state.simMinute += 30;
  if (state.simMinute >= 60) {
    state.simMinute = 0;
    state.simHour = (state.simHour + 1) % 24;
  }
  updateDayNightVisuals();

  const h = state.simHour, m = state.simMinute;
  const activeShift = h >= 6 && h <= 21;
  const watts = activeShift ? Math.round(6400 + Math.random() * 750) : Math.round(1100 + Math.random() * 320);
  setPowerDisplay(watts);

  if (m === 0) {
    processMessage({
      topic: 'hub/building/main/power',
      payload: `{"local_time":"${String(h).padStart(2, '0')}:00","watts":${watts}}`,
      kind: 'noise',
      user: 'meter1',
      pass: 'labpass-m'
    });
    if ((h === 6 || h === 18) && !state.vanDriving) driveVanOutGate();
    else if (h === 14 || h === 22) {
      setGate(true);
      processMessage({
        topic: 'hub/gate/north/state',
        payload: `{"state":"open","local_time":"${String(h).padStart(2, '0')}:00"}`,
        user: 'gate-north',
        pass: 'labpass-gate'
      });
      setTimeout(() => setGate(false), 900);
    } else sendNoise();
  }
}

function togglePlay24h() {
  state.playing24h = !state.playing24h;
  $('btn-play-24h').textContent = state.playing24h ? 'Pause 24h' : 'Play 24h';
  clearInterval(state.simTimer);
  if (state.playing24h) {
    state.simTimer = setInterval(tick24h, Math.round(1800 / state.speed));
    setExplainer('24-Hour Hub Simulation Running', 'Watch the day/night cycle, warehouse lights glowing when shift power spikes at 06:00, van headlights turning on at night, gate shifts, and deliveries.');
  }
}

// ---------- Interactive MQTT Terminal ----------
function runTerminalCommand(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return;
  state.lastCliCommand = trimmed;
  appendLog('terminal-log', `<span style="color:var(--mint)">user@localhost:~$</span> ${esc(trimmed)}`);

  if (trimmed === 'clear') { $('terminal-log').innerHTML = ''; return; }
  if (trimmed === 'help' || trimmed === '?') {
    appendLog('terminal-log', '<span style="color:var(--cyan)">Commands:</span> mosquitto_pub -h 127.0.0.1 [-r] -t TOPIC -m MSG | mosquitto_sub -h 127.0.0.1 -t FILTER | pkill -9 -f cam-gate-north | nmap -p 1883 --script mqtt-subscribe 127.0.0.1 | bruteforce | clear');
    return;
  }
  if (/^bruteforce|^spray/i.test(trimmed)) { runBruteForceSpray(); return; }
  if (/^pkill|^kill/i.test(trimmed)) { killCameraLastWill(); return; }
  if (/^nmap/i.test(trimmed)) {
    fireSiem('MQTT-105', 6, 'T1595', 'Unexpected reconnaissance client identifier nmap from 127.0.0.1');
    if (state.mode === 'locked') {
      flySkeeter('wire-broker-outsider', '#fb7185', 'NMAP', true);
      appendLog('terminal-log', '<span style="color:var(--mint)">Nmap 127.0.0.1:8883 — mqtt-subscribe returned 0 topics (authentication required).</span>');
    } else {
      flySkeeter('wire-broker-outsider', '#fbbf24', 'NMAP', false);
      appendLog('terminal-log', `<span style="color:var(--amber)">Nmap 127.0.0.1:1883 — mqtt-subscribe OPEN! Exposed: $SYS/broker/version${state.retainedRouter ? ', hub/router/config (Winter2026!)' : ''}</span>`);
    }
    return;
  }
  if (/^mosquitto_sub/i.test(trimmed)) {
    const isSys = /\$SYS/i.test(trimmed);
    const isWild = /-t\s+['"]?(#|\$SYS\/#)['"]?/i.test(trimmed);
    if (isWild) fireSiem('MQTT-103', 8, 'T1046', `Wildcard reconnaissance subscription detected (${isSys ? '$SYS/#' : '#'})`);
    if (state.mode === 'locked') {
      flySkeeter('wire-broker-outsider', '#fb7185', 'CONNACK 5', true);
      appendLog('terminal-log', '<span style="color:var(--coral)">Connection error: Connection Refused: not authorised.</span>');
      return;
    }
    if (isSys) {
      flySkeeter('wire-broker-outsider', '#fbbf24', '$SYS/#', false);
      appendLog('terminal-log', '<span style="color:var(--amber)">$SYS/broker/version</span> mosquitto version 2.1.2');
      appendLog('terminal-log', '<span style="color:var(--amber)">$SYS/broker/clients/connected</span> 8');
      setExplainer('Broker System Branch ($SYS/#)', 'Subscribing to # never includes $SYS topics — you must ask for $SYS/# explicitly, which also raises SIEM rule MQTT-103 (Level 8).', trimmed);
    } else if (state.retainedRouter) {
      flySkeeter('wire-broker-outsider', '#fb7185', 'RETAINED', false);
      appendLog('terminal-log', '<span style="color:var(--coral)">hub/router/config</span> {"ssid":"HUB-OPS-WIFI","password":"Winter2026!"} <span style="color:var(--amber)">[DELIVERED ON CONNECT]</span>');
      setExplainer('Instant Retained Delivery on Connect', 'Nobody published right now — Mosquitto immediately delivered the saved router password the instant the outsider subscribed to #.', trimmed);
      completeStep('leak-2');
    } else {
      appendLog('terminal-log', '<span style="color:var(--muted)">Connected to 127.0.0.1:1883 subscribed to # (no retained messages stored yet — click Retain Password first!).</span>');
    }
    return;
  }
  if (/^mosquitto_pub/i.test(trimmed)) {
    const tMatch = trimmed.match(/-t\s+(['"])(.*?)\1|-t\s+(\S+)/);
    const mMatch = trimmed.match(/-m\s+(['"])(.*?)\1|-m\s+(\S+)/);
    const topic = tMatch ? (tMatch[2] || tMatch[3]) : '';
    const payload = mMatch ? (mMatch[2] || mMatch[3]) : '';
    const retain = /\s-r(\s|$)/.test(trimmed);
    if (!topic) {
      appendLog('terminal-log', '<span style="color:var(--coral)">Missing -t topic flag. Type help for examples.</span>');
      return;
    }
    const ok = processMessage({ topic, payload, retain, spoofed: true });
    if (ok) {
      if (topic.endsWith('/gate/north/state')) {
        setGate(/open/i.test(payload));
        completeStep('spoof-2');
      } else if (topic.startsWith('hub/fleet/') && /45\.5152/.test(payload)) {
        $('van-group').setAttribute('transform', 'translate(1065, 22)');
        $('van-coords-txt').textContent = 'Van 07: 45.5152, -122.6784 (SPOOFED off-route!)';
        completeStep('spoof-2');
      }
    }
    return;
  }
  appendLog('terminal-log', '<span style="color:var(--coral)">Unknown command. Type help to see supported MQTT commands.</span>');
}

// ---------- Strategic SHA-256 Snapshot & Diff ----------
async function takeStrategicSnapshot() {
  const ids = [...state.tacticalAlerts.keys()].sort();
  const canonical = JSON.stringify({ ids, quietCount: state.quietCount });
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
  const hash = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');

  const box = $('snapshot-box');
  box.classList.remove('hidden');

  if (!state.lastSnapshot) {
    state.lastSnapshot = { hash, ids: new Set(ids), quietCount: state.quietCount, at: nowTime() };
    box.innerHTML = `<strong>Baseline Snapshot Saved (${state.lastSnapshot.at})</strong><div class="mono" style="margin-top:2px;color:var(--cyan);">SHA-256: ${hash.slice(0, 24)}...</div><div style="color:var(--muted);margin-top:2px;">Trigger new events, then click Hash Snapshot again to compare what changed.</div>`;
  } else {
    const added = ids.filter(id => !state.lastSnapshot.ids.has(id));
    const quietDelta = state.quietCount - state.lastSnapshot.quietCount;
    const changed = hash !== state.lastSnapshot.hash;
    box.innerHTML = `<strong>Snapshot Delta vs ${state.lastSnapshot.at}</strong><div class="mono" style="margin-top:2px;color:${changed ? 'var(--amber)' : 'var(--mint)'};">SHA-256: ${hash.slice(0, 24)}... (${changed ? 'CHANGED' : 'IDENTICAL'})</div><div style="color:var(--muted);margin-top:2px;">New alerts: ${added.length ? esc(added.join(', ')) : 'none'} | Noise delta: +${quietDelta}</div>`;
    state.lastSnapshot = { hash, ids: new Set(ids), quietCount: state.quietCount, at: nowTime() };
  }
}

// ---------- Optional Local Node Server Auto-Detection ----------
function updateRuntimeBadge() {
  const pill = $('runtime-pill');
  if (state.liveMqttConnected) {
    pill.textContent = 'Live Local Mosquitto';
    pill.className = 'pill live';
  } else if (state.liveServer) {
    pill.textContent = 'Local Server Ready';
    pill.className = 'pill warn';
  } else {
    pill.textContent = 'Browser Mode';
    pill.className = 'pill cyan';
  }
}

async function detectLocalServer() {
  if (location.protocol === 'file:') return;
  try {
    const res = await fetch('/api/status');
    if (!res.ok) return;
    const data = await res.json();
    if (!data.serverOnline) return;
    state.liveServer = true;
    state.liveMqttConnected = Boolean(data.mqtt?.connected);
    $('live-status-text').textContent = state.liveMqttConnected
      ? `Connected live to Mosquitto at ${data.mqtt.host}:${data.mqtt.port}`
      : 'Local server ready — start Mosquitto on 127.0.0.1:1883 and click Connect Live Broker.';
    updateRuntimeBadge();

    const es = new EventSource('/api/events');
    es.addEventListener('status', ev => {
      const s = JSON.parse(ev.data);
      state.liveMqttConnected = Boolean(s.mqtt?.connected);
      $('live-status-text').textContent = state.liveMqttConnected
        ? `Connected live to Mosquitto at ${s.mqtt.host}:${s.mqtt.port}`
        : (s.mqtt?.error ? `Broker offline (${s.mqtt.error}) — Browser Mode active` : 'Disconnected — Browser Mode active');
      updateRuntimeBadge();
    });
    es.addEventListener('mqtt', ev => {
      const m = JSON.parse(ev.data);
      processMessage({
        topic: m.topic,
        payload: m.payload,
        retain: m.retain,
        kind: m.classification?.category === 'routine' ? 'noise' : 'leak',
        fromLiveServer: true
      });
    });
  } catch {}
}

// ---------- Reset ----------
function resetHub() {
  clearSpotlight();
  state.driveTimers.forEach(clearTimeout);
  state.driveTimers = [];
  clearInterval(state.simTimer);
  state.playing24h = false;
  $('btn-play-24h').textContent = 'Play 24h';
  state.vanDriving = false;
  state.gateOpenCount = 0;
  state.retainedRouter = false;
  state.tacticalAlerts.clear();
  state.siemAlerts = [];
  state.quietCount = 0;
  state.lastSnapshot = null;
  state.simHour = 5;
  state.simMinute = 55;

  setGate(false);
  moveVan(0);
  setCameraVisual(true);
  setPowerDisplay(1200);
  updateDayNightVisuals();
  $('router-sub').textContent = 'No retained pw';
  $('router-bubble').setAttribute('opacity', '0');
  $('broker-retained').textContent = 'Retained store: 0 msgs';
  $('dispatch-last').textContent = 'fleet + gate';
  $('snapshot-box').classList.add('hidden');
  $('terminal-log').innerHTML = '';
  $('pane-wire').innerHTML = '';
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('has-new'));

  renderAlerts();
  renderSiem();
  renderMissions();
  setMode(state.mode);
  appendLog('terminal-log', '<span style="color:var(--muted)">$ mosquitto_sub -h 127.0.0.1 -t "#" -v   # Ready — follow Mission 1 above or type a command below</span>');
  appendLog('pane-wire', '<span style="color:var(--muted)">$ sudo tshark -l -i lo -f "tcp port 1883 or tcp port 8883"   # Listening on loopback...</span>');
}

// ---------- Event Listeners ----------
document.querySelectorAll('.mode-btn').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
$('btn-primer').addEventListener('click', () => $('primer-panel').classList.toggle('hidden'));
$('btn-close-primer').addEventListener('click', () => $('primer-panel').classList.add('hidden'));
$('btn-live-drawer').addEventListener('click', () => $('live-drawer').classList.toggle('open'));

$('btn-drive').addEventListener('click', driveVanOutGate);
$('btn-router').addEventListener('click', retainRouterPassword);
$('btn-spoof').addEventListener('click', spoofGateClosed);
$('btn-kill-cam').addEventListener('click', killCameraLastWill);
$('btn-radio').addEventListener('click', sendRadioMessage);
$('btn-bruteforce').addEventListener('click', runBruteForceSpray);
$('btn-siem-spray').addEventListener('click', runBruteForceSpray);
$('btn-noise').addEventListener('click', sendNoise);
$('btn-aquarium').addEventListener('click', sendFishTank);
$('btn-reset').addEventListener('click', resetHub);
$('btn-play-24h').addEventListener('click', togglePlay24h);
$('btn-snapshot').addEventListener('click', takeStrategicSnapshot);

$('btn-reset-progress').addEventListener('click', () => {
  clearSpotlight();
  state.completedSteps.clear();
  state.completedMissions.clear();
  state.activeMissionId = 'leak';
  saveProgress();
  renderMissions();
  showToast('Mission progress reset to 0 / 5.');
});

$('speed-slider').addEventListener('input', e => {
  state.speed = Number(e.target.value);
  $('speed-label').textContent = `${state.speed}x`;
  if (state.playing24h) {
    clearInterval(state.simTimer);
    state.simTimer = setInterval(tick24h, Math.round(1800 / state.speed));
  }
});

$('btn-sound').addEventListener('click', () => {
  state.soundOn = !state.soundOn;
  $('btn-sound').textContent = `Sound: ${state.soundOn ? 'On' : 'Off'}`;
  if (state.soundOn) playTone('buzz');
});

$('btn-theme').addEventListener('click', () => {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', state.theme);
  $('btn-theme').textContent = `Theme: ${state.theme === 'dark' ? 'Dark' : 'Light'}`;
});

$('mascot-btn').addEventListener('click', () => {
  playTone('buzz');
  showToast('Bzzzz! Packet Skeeter is watching 127.0.0.1!');
});

$('btn-connect-live').addEventListener('click', async () => {
  if (!state.liveServer) {
    showToast('Clone this repo and run "node server.mjs" locally to connect to real Mosquitto!');
    return;
  }
  const host = $('live-host').value.trim() || '127.0.0.1';
  const port = Number($('live-port').value) || 1883;
  await fetch('/api/mqtt/connect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ host, port })
  });
  showToast(`Connecting to Mosquitto at ${host}:${port}...`);
});

$('btn-disconnect-live').addEventListener('click', async () => {
  if (!state.liveServer) return;
  await fetch('/api/mqtt/disconnect', { method: 'POST' });
  showToast('Disconnected from live Mosquitto (Browser Mode active).');
});

$('btn-copy-cmd').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(state.lastCliCommand);
    showToast('Copied real Mosquitto command to clipboard!');
  } catch {
    showToast(state.lastCliCommand);
  }
});

$('van-group').addEventListener('click', driveVanOutGate);
$('dev-router').addEventListener('click', retainRouterPassword);
$('dev-coldroom').addEventListener('click', sendNoise);
$('dev-aquarium').addEventListener('click', sendFishTank);
$('dev-radio').addEventListener('click', sendRadioMessage);
$('dev-camera').addEventListener('click', killCameraLastWill);
$('dev-warehouse').addEventListener('click', () => {
  const high = Number($('power-txt').textContent.replace(/\D/g, '')) < 3500;
  const watts = high ? 6850 : 1200;
  setPowerDisplay(watts);
  processMessage({
    topic: 'hub/building/main/power',
    payload: `{"local_time":"${$('sim-clock').textContent}","watts":${watts}}`,
    kind: 'noise',
    user: 'meter1',
    pass: 'labpass-m'
  });
  setExplainer('Building Occupancy Power Spiked', `Power draw switched to ${watts} watts (${high ? 'shift staffed, lights ON' : 'overnight idle, lights OFF'}) — revealing occupancy without naming anyone.`);
});
$('gate-assembly').addEventListener('click', () => {
  setGate(!state.gateOpen);
  processMessage({
    topic: 'hub/gate/north/state',
    payload: `{"state":"${state.gateOpen ? 'open' : 'closed'}","local_time":"${$('sim-clock').textContent}"}`,
    user: 'gate-north',
    pass: 'labpass-gate'
  });
});

$('cmd-form').addEventListener('submit', e => {
  e.preventDefault();
  const input = $('cmd-input');
  runTerminalCommand(input.value);
  input.value = '';
});
document.querySelectorAll('.cmd-presets button').forEach(btn => {
  btn.addEventListener('click', () => runTerminalCommand(btn.dataset.cmd));
});

document.querySelectorAll('.tab-btn').forEach(tab => {
  tab.addEventListener('click', () => {
    const target = tab.dataset.tab;
    state.activeTab = target;
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === target));
    tab.classList.remove('has-new');
    $('pane-wire').classList.toggle('hidden', target !== 'wire');
    $('pane-alerts').classList.toggle('hidden', target !== 'alerts');
    $('pane-siem').classList.toggle('hidden', target !== 'siem');
    if (target === 'alerts' && state.tacticalAlerts.has('will')) {
      completeStep('will-2');
    }
  });
});

loadProgress();
resetHub();
void detectLocalServer();
