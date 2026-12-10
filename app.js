// Packet Skeeter — Public Interactive MQTT Security Learning App.
// Runs 100% standalone in any browser (GitHub Pages / file://) AND links to
// server.mjs (/api/status, /api/events, /api/publish) when cloned and run locally beside Mosquitto.

// v3 (December 9, 2026): progress saved by older builds could count clicks from other lessons or from Free Play,
// so every browser starts the walkthrough fresh once. The old v2 entry is removed below.
const STORAGE_KEY = 'packet-skeeter-walkthrough-v3';
try { localStorage.removeItem('packet-skeeter-walkthrough-v2'); } catch {}

const ROUTE = [
  { x: 308, y: 82, lat: 47.6062, lon: -122.3321, label: 'Hub Yard' },
  { x: 448, y: 82, lat: 47.6090, lon: -122.3320, label: 'Crossing North Gate' },
  { x: 640, y: 82, lat: 47.6120, lon: -122.3320, label: 'Near City Hospital' },
  { x: 845, y: 82, lat: 47.6240, lon: -122.3450, label: 'Near Harbor Hotel' },
  { x: 1050, y: 82, lat: 47.6360, lon: -122.3580, label: 'Near Ferry Terminal' }
];

const LESSONS = [
  {
    id: 'intro',
    shortName: 'First Message',
    title: 'Lesson 1: Watch Your First MQTT Message',
    why: 'In MQTT, devices do not message each other directly. Every van, gate, and sensor publishes short updates to one central broker (Mosquitto), which forwards copies to every subscriber that asked for them. On an open broker, any stranger subscribed to # receives everything.',
    whatToNotice: 'Watch the winged packets fly from Hub Devices through the Mosquitto Broker to every subscriber on the right, including Outsider (#).',
    takeaway: 'You just saw publish and subscribe in action. The alert engine checks every message against five rules: a password, a live position near a landmark, a gate opening pattern, radio text, and a device dropping offline. The van matched one (it drove past City Hospital), so it raised an alert. The fish tank matched none (a water temperature tells an outsider nothing useful), so it was counted as quiet noise instead of a false alarm.',
    steps: [
      {
        id: 'intro-1',
        targetId: 'btn-drive',
        doText: 'Click "Drive Van 07" under the hub map.',
        watchText: 'Watch the North Gate swing open, Van 07 drive past City Hospital, and red packets stream into Outsider (#) and the MQTT Terminal.',
        resultText: "The gate published OPEN, then Van 07 published its position every few seconds. Each message went to the broker once, and the broker copied it to every subscriber: the dispatch console, the alert engine, the audit log, and Outsider (#), a stranger subscribed to everything. The alert engine raised two alerts because the positions passed within 2 kilometers of City Hospital and traced the whole route."
      },
      {
        id: 'intro-2',
        targetId: 'btn-aquarium',
        doText: 'Click "Fish Tank" to send one harmless message: the tank\'s water temperature.',
        watchText: 'Read the last Alert Engine line in the MQTT Terminal below. It says QUIET and lists the five rules the fish tank failed to match: no password, no position, no gate opening, no radio text, and no device dropping offline. Compare it with the ALERT line the van caused near City Hospital.',
        resultText: "The fish tank published its water temperature. The broker delivered it to Outsider (#) like any other message, but the alert engine checked it against its five rules, found nothing an outsider could use, and counted it under Quiet Noise Ignored. Separating real exposure from harmless clutter is what keeps the van's alerts from being buried."
      }
    ]
  },
  {
    id: 'leak',
    shortName: 'Retained Leak',
    title: 'Lesson 2: Spot a Retained Password Leak',
    why: 'When a device publishes with the retain flag (-r), Mosquitto saves that message in memory and hands it immediately to every new subscriber the instant they connect — even if the device has been silent for days.',
    whatToNotice: 'Retained messages make exposed Wi-Fi passwords and device configs instantly readable to anyone who connects.',
    takeaway: 'Never store passwords or router settings as retained messages on an open broker. Any newcomer subscribing to # receives them immediately without waiting.',
    steps: [
      {
        id: 'leak-1',
        targetId: 'btn-router',
        doText: 'Click "Retain Password" under the hub map.',
        watchText: 'Watch the red RETAINED: Winter2026! bubble pop above the Router and Mosquitto show 1 saved retained message.',
        resultText: "The router published its Wi-Fi name and password with the retain flag. Mosquitto saved that one message (Retained store: 1 message), so it will hand the password to anyone who subscribes later, even if the router never speaks again."
      },
      {
        id: 'leak-2',
        targetId: 'preset-reconnect',
        doText: 'In the MQTT Terminal, click the "reconnect -t \'#\'" preset button.',
        watchText: 'Watch Mosquitto hand over the saved Winter2026! Wi-Fi password the moment the outsider reconnects.',
        resultText: "The outsider disconnected and subscribed to # again. Nobody published anything, yet Mosquitto immediately delivered the saved Wi-Fi password Winter2026! from its retained store. A stranger who connects tomorrow gets it the same way."
      }
    ]
  },
  {
    id: 'spoof',
    shortName: 'Gate Spoofing',
    title: 'Lesson 3: Expose Active Gate Spoofing',
    why: 'Open MQTT brokers are not just read-only leaks. A topic like hub/gate/north/state is a report: the gate publishes whether it is open or closed, and the security desk, the dispatch screen, and the alarm rules all believe it. Without per-device passwords and topic permissions, any outsider can publish a fake report onto that topic, and every subscriber believes it.',
    whatToNotice: 'The striped barrier on the map is the real gate. The words beside it are what every screen believes. After the forgery, they no longer agree.',
    takeaway: 'The forgery did not move the gate; it changed what everyone believes about the gate. People act on their screens, so a gate that every screen shows as closed while it stands open is an unwatched way in. The reverse works too: a fake OPEN at 3:00 in the morning sends a guard running to the wrong place. Per-device passwords and Access Control Lists (Lesson 5) let only the gate itself publish its state.',
    steps: [
      {
        id: 'spoof-1',
        targetId: 'gate-assembly',
        doText: 'Click the North Gate on the hub map (top right) to open it for the next delivery.',
        watchText: 'Watch the barrier lift, the lamp turn green, and the gate report OPEN to every subscriber, including Outsider (#).',
        resultText: "The gate published OPEN, and every subscriber, including Outsider (#), now shows the North Gate as open. That report is the only way the security desk knows what the gate is doing."
      },
      {
        id: 'spoof-2',
        targetId: 'btn-spoof',
        doText: 'While the gate is still open, click "Spoof Gate Closed" in the Run Security Tests panel.',
        watchText: 'Watch the barrier stay up while the words beside it change to Real gate: OPEN and Screens: CLOSED (forged). The gate is open, but the security desk now sees it shut.',
        resultText: "An anonymous outsider published CLOSED onto the gate's own topic. The barrier did not move, but every screen now believes the gate is shut while it stands open, so nobody watching a screen would send anyone to check it."
      }
    ]
  },
  {
    id: 'will',
    shortName: 'Last Will Alert',
    title: 'Lesson 4: Catch a Tamper With Last Will and Testament',
    why: 'When a critical sensor like a gate camera connects, it hands the broker a pre-written offline alert called a Last Will and Testament. If power is cut or the process is killed abruptly without a clean DISCONNECT packet, the broker broadcasts that alert automatically.',
    whatToNotice: 'The Gate Camera never sends the offline message itself — Mosquitto fires it on the camera\'s behalf when the connection drops abruptly.',
    takeaway: 'Last Will and Testament turns the MQTT broker into a tamper tripwire for cameras, gate controllers, and remote gateways.',
    steps: [
      {
        id: 'will-1',
        targetId: 'btn-kill-cam',
        doText: 'Click "Kill Camera (Last Will)" in Run Security Tests (or run pkill -9 in the terminal).',
        watchText: 'Watch the Gate Camera lose its green vision cone, show X_X eyes, and fire an amber Last Will packet.',
        resultText: "You killed the camera's process abruptly, with no clean goodbye. The camera could not send anything, so Mosquitto published the offline message the camera had left with it when it connected (its Last Will). Every subscriber now knows the camera went dark."
      },
      {
        id: 'will-2',
        targetId: 'tab-btn-alerts',
        doText: 'Click the "Alert Engine" tab in the evidence panel.',
        watchText: 'Inspect the high-severity abrupt disconnect alert that Mosquitto and the alert engine logged automatically.',
        resultText: "The Alert Engine tab lists Abrupt sensor disconnect (Last Will) at high severity. A camera that vanishes without saying goodbye is what a cut cable or a pulled plug looks like, so it is treated as possible tampering."
      }
    ]
  },
  {
    id: 'harden',
    shortName: 'Port 8883 Lock',
    title: 'Lesson 5: Lock Down Port 8883 and Access Control Lists',
    why: 'Adding a password on plain port 1883 is not enough because passwords still travel in plain text across the wire. Real hardening pairs Transport Layer Security encryption on port 8883 with per-device Access Control Lists.',
    whatToNotice: 'Watch how the wire capture turns from plain text into unreadable ciphertext and how unauthorized writes bounce off the emerald shield.',
    takeaway: 'Transport Layer Security hides credentials and payloads from network sniffers, while Access Control Lists stop unauthorized clients from subscribing to # or spoofing commands.',
    steps: [
      {
        id: 'harden-1',
        targetId: 'mode-locked',
        doText: 'Click "2. Encrypted Port 8883 + Access Control List" above the hub map.',
        watchText: 'Watch the emerald force-field shield activate around Mosquitto and block the outsider connection.',
        resultText: "The broker now accepts only encrypted connections on port 8883, requires a password from every device, and enforces an Access Control List. The outsider's anonymous subscription to # is refused (CONNACK 5: Refused), so it receives nothing."
      },
      {
        id: 'harden-2',
        targetId: 'btn-drive',
        doText: 'Click "Drive Van 07" and watch the Wire Capture (tshark) panel.',
        watchText: 'Confirm that plain-text logins and coordinates turned into unreadable TLSv1.3 ciphertext.',
        resultText: "Van 07 published the same positions as in Lesson 1, but the Wire Capture now shows only TLSv1.3 Application Data. Someone sniffing the network sees that traffic happened, never the username, password, or coordinates."
      },
      {
        id: 'harden-3',
        targetId: 'btn-spoof',
        doText: 'Click "Spoof Gate Closed" to test the hardened broker.',
        watchText: 'Watch the spoof bounce off the shield with ZAP! DENIED and fire SIEM rule MQTT-104 (Level 8).',
        resultText: "The same forged CLOSED from Lesson 3 was refused: the outsider has no account, and the Access Control List lets only the gate publish its own state. The audit log raised SIEM rule MQTT-104 (Level 8), so the failed attempt is still on record."
      }
    ]
  },
  {
    id: 'bridge',
    shortName: 'Fix the Bridge',
    title: 'Lesson 6: Fix a Leaky Two-Broker Bridge',
    why: 'Many private devices end up exposed on the public internet because an internal site broker on port 1884 was bridged to a public broker on port 1883 using a careless wildcard rule (topic # both 0).',
    whatToNotice: 'Compare what leaks across a wildcard two-way bridge versus a strict outbound allowlist that rewrites prefixes.',
    takeaway: 'Never bridge internal brokers with topic # both 0. Bridge only specific harmless topics outbound and rewrite prefixes so passwords and controls stay trapped inside.',
    steps: [
      {
        id: 'bridge-1',
        targetId: 'mode-bridge-leaky',
        doText: 'Click "3. Leaky Bridge" above the hub map.',
        watchText: "Nothing is published in this step. Watch the wire diagram change: the broker box becomes Site 1884 + Bridge and the outsider box becomes Public Edge 1883, joined by the rule topic # both 0.",
        resultText: "Nothing was sent yet; you changed the setup. Devices now publish to a private site broker on port 1884 that the outsider cannot reach. That broker is bridged to a public broker on port 1883 with the rule topic # both 0, which copies every topic across in both directions. On the wire diagram, the broker box now reads Site 1884 + Bridge, and the outsider box now reads Public Edge 1883."
      },
      {
        id: 'bridge-2',
        targetId: 'btn-router',
        doText: 'Click "Retain Password" while in Leaky Bridge mode.',
        watchText: 'Watch the internal router password leak straight across the bridge onto Public Edge 1883.',
        resultText: "The router published its password to the private broker only, but the bridge rule copied it to the public broker on port 1883, where anyone can read it. The router did nothing wrong; one careless bridge line exposed it."
      },
      {
        id: 'bridge-3',
        targetId: 'mode-bridge-locked',
        doText: 'Click "4. Locked Bridge" to enforce a narrow outbound-only allowlist.',
        watchText: "Watch the emerald shield return and the bridge rule change to an allowlist: only cold-room temperatures may cross, outbound only.",
        resultText: "The bridge now forwards one harmless topic family (cold-room temperatures), outbound only, and renames it under public/northport/ on the way out. Everything else, including passwords and gate states, stays inside port 1884."
      },
      {
        id: 'bridge-4',
        targetId: 'btn-noise',
        doText: 'Click "Cold Room" to verify the locked outbound allowlist.',
        watchText: 'Watch harmless temperature cross safely as public/northport/coldroom/2/temperature while passwords stay blocked.',
        resultText: "The cold-room temperature crossed the bridge as public/northport/coldroom/2/temperature, the only thing the public side can now see. Passwords and controls stay on the private broker."
      }
    ]
  }
];

// Lesson focus: which evidence panel each lesson shows, and any extra controls it needs beyond its step targets.
// evidence is 'terminal' (the MQTT Terminal card) or 'inspector' (the tabbed Wire Capture / Alert Engine / SIEM card),
// or a per-step map. tab is the inspector tab to open when the lesson starts.
const LESSON_FOCUS = {
  intro: { evidence: 'terminal' },
  leak: { evidence: 'terminal' },
  spoof: { evidence: 'terminal' },
  will: { evidence: { 'will-1': 'terminal', 'will-2': 'inspector' }, extras: ['preset-kill-cam'] },
  harden: { evidence: 'inspector', tab: 'wire', extras: ['mode-open'] },
  bridge: { evidence: 'terminal' }
};

// Every control that lesson mode can hide. In Guided Walkthrough, only the current lesson's targets stay visible.
const LESSON_CONTROLLED_IDS = [
  'btn-drive', 'btn-router', 'btn-radio', 'btn-noise', 'btn-aquarium',
  'btn-spoof', 'btn-kill-cam', 'btn-bruteforce',
  'mode-open', 'mode-locked', 'mode-bridge-leaky', 'mode-bridge-locked',
  'preset-reconnect', 'preset-spoof-gate', 'preset-spoof-van', 'preset-kill-cam', 'preset-sys', 'preset-nmap'
];
const POSTURE_IDS = ['mode-open', 'mode-locked', 'mode-bridge-leaky', 'mode-bridge-locked'];
const WELCOME_KEY = 'packet-skeeter-welcome-seen';
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const state = {
  workspaceMode: 'guided',
  mode: 'open',
  activeTab: 'wire',
  activeLessonId: 'intro',
  focusedLessonId: null,
  spotlightEl: null,
  completedSteps: new Set(),
  completedLessons: new Set(),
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
    if (raw && Array.isArray(raw.lessons)) raw.lessons.forEach(l => state.completedLessons.add(l));
    const firstOpen = LESSONS.find(l => !state.completedLessons.has(l.id));
    if (firstOpen) state.activeLessonId = firstOpen.id;
  } catch {}
}

function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      steps: [...state.completedSteps],
      lessons: [...state.completedLessons]
    }));
  } catch {}
}

// ---------- Optional Gentle Web Audio Synth FX ----------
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
  for (let i = 0; i < 40; i++) {
    const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    const x = 320 + Math.random() * 560;
    const y = 70 + Math.random() * 60;
    const vx = (Math.random() - 0.5) * 6.2;
    const vy = -3 - Math.random() * 4.2;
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
  if (!el) return;
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

function setExplainer(title, detail, cliCmd = null) {
  if (cliCmd) state.lastCliCommand = cliCmd;
  const el = $('explainer');
  if (el && el.firstElementChild) {
    el.firstElementChild.innerHTML = `<strong>${esc(title)}:</strong> <span style="color:var(--muted);">${esc(detail)}</span>`;
  }
}

function nowTime() { return new Date().toTimeString().slice(0, 8); }

function appendLog(containerId, html) {
  const box = $(containerId);
  if (!box) return;
  const div = document.createElement('div');
  div.className = 'log-line';
  div.innerHTML = html;
  box.appendChild(div);
  while (box.children.length > 140) box.firstChild.remove();
  box.scrollTop = box.scrollHeight;
}

function switchTab(target) {
  state.activeTab = target;
  document.querySelectorAll('.tab-btn').forEach(b => {
    const isTarget = b.dataset.tab === target;
    b.classList.toggle('active', isTarget);
    if (isTarget) b.classList.remove('has-new');
  });
  $('pane-wire')?.classList.toggle('hidden', target !== 'wire');
  $('pane-alerts')?.classList.toggle('hidden', target !== 'alerts');
  $('pane-siem')?.classList.toggle('hidden', target !== 'siem');
}

function markTabNew(tabName) {
  if (state.activeTab === tabName) return;
  const btn = $(`tab-btn-${tabName}`);
  if (btn) btn.classList.add('has-new');
}

// ---------- Spotlight Management ----------
function clearSpotlight() {
  if (state.spotlightEl) {
    state.spotlightEl.classList.remove('guide-spotlight');
    state.spotlightEl = null;
  }
}

function applyActiveStepSpotlight(scrollToTarget = false) {
  clearSpotlight();
  if (state.workspaceMode !== 'guided') return;
  const lesson = LESSONS.find(l => l.id === state.activeLessonId) || LESSONS[0];
  const nextStep = lesson.steps.find(s => !state.completedSteps.has(s.id));
  if (!nextStep) return;
  const el = $(nextStep.targetId);
  if (!el) return;
  el.classList.add('guide-spotlight');
  state.spotlightEl = el;
  if (scrollToTarget) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    showToast(`Next step: ${nextStep.doText}`);
  }
}

function setWorkspaceMode(mode) {
  state.workspaceMode = mode;
  $('view-guided')?.classList.toggle('active', mode === 'guided');
  $('view-freeplay')?.classList.toggle('active', mode === 'freeplay');
  $('tutor-panel')?.classList.toggle('hidden', mode !== 'guided');
  if (mode === 'freeplay') {
    clearSpotlight();
    applyLessonFocus();
    showToast('Free Play mode active — every device, mode, and terminal command is unlocked.');
  } else {
    renderWalkthrough();
    applyActiveStepSpotlight(false);
  }
}

// ---------- Lesson Focus (Guided Walkthrough only) ----------
// Shows only what the current lesson needs: its step targets, the one evidence panel that proves the step,
// and the broker posture buttons only in the lessons that use them. Free Play removes the lesson-mode class,
// so every control comes back.
function lessonEvidence(lesson) {
  const focus = LESSON_FOCUS[lesson.id] || {};
  if (typeof focus.evidence === 'string') return focus.evidence;
  const pending = lesson.steps.find(s => !state.completedSteps.has(s.id));
  const stepId = pending ? pending.id : lesson.steps[lesson.steps.length - 1].id;
  return (focus.evidence && focus.evidence[stepId]) || 'terminal';
}

function applyLessonFocus() {
  const guided = state.workspaceMode === 'guided';
  document.body.classList.toggle('lesson-mode', guided);
  if (!guided) {
    state.focusedLessonId = null;
    return;
  }

  const lesson = LESSONS.find(l => l.id === state.activeLessonId) || LESSONS[0];
  const focus = LESSON_FOCUS[lesson.id] || {};
  const allowed = new Set([...lesson.steps.map(s => s.targetId), ...(focus.extras || [])]);

  LESSON_CONTROLLED_IDS.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.toggle('lesson-off', !allowed.has(id));
  });

  // Hide a control group when none of its buttons belong to this lesson (the 24-hour clock is Free Play only).
  document.querySelectorAll('.deck-group').forEach(group => {
    const ids = [...group.querySelectorAll('button')].map(b => b.id);
    group.classList.toggle('lesson-off', !ids.some(id => allowed.has(id)));
  });
  // The posture buttons appear only in Lessons 5 and 6; the color legend beside them always stays.
  document.querySelector('.posture-switch')?.classList.toggle('lesson-off', !POSTURE_IDS.some(id => allowed.has(id)));
  const presets = document.querySelector('.cmd-presets');
  if (presets) presets.classList.toggle('lesson-off', ![...presets.querySelectorAll('button')].some(b => allowed.has(b.id)));

  const evidence = lessonEvidence(lesson);
  $('card-terminal').classList.toggle('lesson-off', evidence !== 'terminal');
  $('card-inspector').classList.toggle('lesson-off', evidence === 'terminal');

  // One-time setup when a lesson is entered: start from a clean broker posture and the right evidence tab.
  if (state.focusedLessonId !== lesson.id) {
    state.focusedLessonId = lesson.id;
    // The browser saves finished steps but not the hub itself (the retained password, the broker mode),
    // so an unfinished lesson always restarts from Step 1. Otherwise a reload could leave Step 1 marked done
    // while the thing it created no longer exists, and Step 2 would have nothing to show.
    const lessonDone = state.completedLessons.has(lesson.id);
    const staleSteps = lessonDone ? [] : lesson.steps.filter(s => state.completedSteps.has(s.id));
    if (state.mode !== 'open') setMode('open');
    // Lesson 3 starts with the gate closed, so the learner's click opens it before the forged CLOSED arrives.
    if (lesson.id === 'spoof' && !lessonDone && state.gateOpen) setGate(false);
    if (focus.tab) switchTab(focus.tab);
    // Lesson 4 asks the learner to open the Alert Engine tab themselves, so make sure it is not already open.
    if (lesson.id === 'will' && !state.completedSteps.has('will-2') && state.activeTab === 'alerts') switchTab('wire');
    const coach = $('coach-column');
    if (coach) coach.scrollTop = 0;
    if (staleSteps.length) {
      staleSteps.forEach(s => state.completedSteps.delete(s.id));
      saveProgress();
      renderWalkthrough();
    }
  }
}

// ---------- Collapsible Welcome ----------
function setHeroCollapsed(collapsed) {
  $('hero-intro').classList.toggle('collapsed', collapsed);
  try { localStorage.setItem(WELCOME_KEY, collapsed ? '1' : '0'); } catch {}
}

// ---------- Guided 6-Lesson Walkthrough Renderer ----------
function renderWalkthrough() {
  const rail = $('curriculum-list');
  if (!rail) return;
  rail.innerHTML = '';

  LESSONS.forEach((lesson, idx) => {
    const done = state.completedLessons.has(lesson.id);
    const active = state.activeLessonId === lesson.id;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `rail-btn${active ? ' active' : ''}${done ? ' done' : ''}`;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
    btn.title = `Lesson ${idx + 1}: ${lesson.shortName}${done ? ' (done)' : ''}`;
    btn.innerHTML = `<span class="rail-num">${done ? 'Done' : `Lesson ${idx + 1}`}</span><span class="rail-name">${esc(lesson.shortName)}</span><span class="rail-short">${done ? '&#10003;' : idx + 1}</span>`;
    btn.addEventListener('click', () => {
      state.activeLessonId = lesson.id;
      renderWalkthrough();
      applyActiveStepSpotlight(false);
    });
    rail.appendChild(btn);
  });

  const doneCount = state.completedLessons.size;
  $('lessons-progress').textContent = `${doneCount} / ${LESSONS.length}`;
  $('progress-fill').style.width = `${Math.round((doneCount / LESSONS.length) * 100)}%`;
  $('badge-swatter')?.classList.toggle('hidden', doneCount < LESSONS.length);

  const lesson = LESSONS.find(l => l.id === state.activeLessonId) || LESSONS[0];
  const lessonNum = LESSONS.findIndex(l => l.id === lesson.id) + 1;
  const isLessonDone = state.completedLessons.has(lesson.id);
  const firstPending = lesson.steps.find(s => !state.completedSteps.has(s.id));
  const nextLesson = LESSONS[lessonNum] || LESSONS.find(l => !state.completedLessons.has(l.id));

  // One step at a time: finished steps shrink to one line, the current step is the only full card,
  // and later steps stay closed until the step before them passes its automatic check.
  const total = lesson.steps.length;
  const stepsHtml = lesson.steps.map((step, i) => {
    const stepDone = state.completedSteps.has(step.id);
    const isCurrent = firstPending && firstPending.id === step.id;
    if (stepDone) {
      return `
        <div class="step-card done compact" data-step-target="${esc(step.targetId)}" data-step-text="${esc(step.doText)}" title="Click to highlight this control again">
          <div class="step-badge-row"><span class="step-status-tag">Step ${i + 1} of ${total} — Completed</span></div>
          <div class="step-do">${esc(step.doText)}</div>
          ${step.resultText ? `<div class="step-result"><b>What happened and why it matters:</b> ${esc(step.resultText)}</div>` : ''}
        </div>
      `;
    }
    if (isCurrent) {
      return `
        <div class="step-card current" data-step-target="${esc(step.targetId)}" data-step-text="${esc(step.doText)}" title="Click to highlight and jump to this control">
          <div class="step-badge-row"><span class="step-status-tag">Step ${i + 1} of ${total} — Do This Now</span></div>
          <div class="step-do">${esc(step.doText)}</div>
          <div class="step-watch">${esc(step.watchText)}</div>
        </div>
      `;
    }
    return `
      <div class="step-card locked">
        <div class="step-badge-row"><span class="step-status-tag">Step ${i + 1} of ${total}</span></div>
        <div class="step-next-hint">Opens when Step ${i} is done.</div>
      </div>
    `;
  }).join('');

  const conceptHtml = `
    <span class="lesson-tag">Lesson ${lessonNum} of ${LESSONS.length}</span>
    <h3 class="lesson-title">${esc(lesson.title)}</h3>
    <p class="lesson-why">${esc(lesson.why)}</p>
  `;
  const completeHtml = isLessonDone ? `
    <div class="lesson-complete-box">
      <strong>Lesson ${lessonNum} Complete — Key Takeaway</strong>
      <p>${esc(lesson.takeaway)}</p>
      <div>
        ${nextLesson && nextLesson.id !== lesson.id
          ? `<button type="button" id="btn-next-lesson" class="primary">Continue to ${esc(nextLesson.title.split(':')[0])}: ${esc(nextLesson.shortName)}</button>`
          : '<span class="pill live">All 6 Lessons Complete — Certified Skeeter Swatter!</span>'}
      </div>
    </div>
  ` : '';

  $('active-lesson-box').innerHTML = `
    <div class="lesson-grid">
      <div class="lesson-concept">
        ${conceptHtml}
        <div class="lesson-what-box">
          <strong>What to watch for:</strong> ${esc(lesson.whatToNotice)}
        </div>
      </div>

      <div class="lesson-steps-panel">
        ${completeHtml}
        <div class="steps-header">
          <h3>Your Turn — Follow These Steps</h3>
          ${!isLessonDone ? '<button type="button" id="btn-spotlight" class="warn">Show Me the Button</button>' : ''}
        </div>
        <div class="step-list">${stepsHtml}</div>
      </div>
    </div>
  `;
  // On wide screens the lesson explanation moves above the hub map, so the left column has room for the evidence.
  $('lesson-banner').innerHTML = conceptHtml;

  $('btn-spotlight')?.addEventListener('click', () => applyActiveStepSpotlight(true));
  $('btn-next-lesson')?.addEventListener('click', () => {
    if (!nextLesson) return;
    state.activeLessonId = nextLesson.id;
    renderWalkthrough();
    applyActiveStepSpotlight(false);
    $('lesson-layout')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  document.querySelectorAll('.step-card[data-step-target]').forEach(card => {
    card.addEventListener('click', () => {
      const targetId = card.dataset.stepTarget;
      const el = $(targetId);
      if (!el) return;
      clearSpotlight();
      el.classList.add('guide-spotlight');
      state.spotlightEl = el;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      showToast(`Highlighted: ${card.dataset.stepText}`);
    });
  });

  applyLessonFocus();
  applyActiveStepSpotlight(false);
}

function completeStep(stepId) {
  if (state.completedSteps.has(stepId)) return;
  // A step only counts in Guided Walkthrough, and only for the lesson on screen. Clicking a hub device that a
  // later lesson uses (for example the Router during Lesson 1) must not tick off that later lesson early.
  const activeLesson = LESSONS.find(l => l.id === state.activeLessonId);
  if (state.workspaceMode !== 'guided' || !activeLesson || !activeLesson.steps.some(s => s.id === stepId)) return;
  // Steps count only in order, so a later step's button cannot finish the lesson before the earlier step happened.
  const position = activeLesson.steps.findIndex(s => s.id === stepId);
  if (activeLesson.steps.slice(0, position).some(s => !state.completedSteps.has(s.id))) return;
  state.completedSteps.add(stepId);

  for (const lesson of LESSONS) {
    if (!state.completedLessons.has(lesson.id) && lesson.steps.every(s => state.completedSteps.has(s.id))) {
      state.completedLessons.add(lesson.id);
      playTone('win');
      if (state.completedLessons.size === LESSONS.length) {
        burstConfetti();
        showToast('All 6 Lessons Complete — Certified Skeeter Swatter unlocked!');
      } else {
        showToast(`Lesson Complete: ${lesson.shortName}!`);
      }
    }
  }
  saveProgress();
  renderWalkthrough();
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
  $('gate-screen-txt').setAttribute('opacity', '0');
  $('gate-lamp').setAttribute('fill', open ? 'var(--mint)' : 'var(--coral)');
  playTone('gate');
  if (open && state.mode === 'open') {
    completeStep('intro-1');
    if (state.activeLessonId === 'spoof') completeStep('spoof-1');
  }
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
    list.innerHTML = '<span style="color:var(--muted);">No tactical alerts yet. Follow Lesson 1 or click Drive Van 07 to see how an alert engine separates sensitive leaks from routine noise.</span>';
    return;
  }
  list.innerHTML = '';
  for (const a of [...state.tacticalAlerts.values()].reverse()) {
    const div = document.createElement('div');
    div.className = `alert-card${a.severity === 'medium' ? ' med' : ''}`;
    div.innerHTML = `<div style="display:flex;justify-content:space-between;gap:8px;"><strong>${esc(a.rule)}</strong><span class="mono" style="color:${a.severity === 'high' ? 'var(--coral)' : 'var(--amber)'};text-transform:uppercase;">${esc(a.severity)}</span></div><div style="color:var(--muted);margin-top:4px;">${esc(a.detail)}</div><div class="mono" style="color:var(--cyan);margin-top:4px;">${esc(a.topic)}</div>`;
    list.appendChild(div);
  }
}

function addTactical(id, severity, rule, topic, detail) {
  if (!state.tacticalAlerts.has(id)) {
    state.tacticalAlerts.set(id, { id, severity, rule, topic, detail });
    markTabNew('alerts');
    renderAlerts();
    // Say in the terminal why the engine fired, so the learner sees the decision next to the message that caused it.
    appendLog('terminal-log', `<span style="color:var(--coral)">[${nowTime()}] Alert Engine: ${esc(topic)} → ALERT (${esc(rule)}). ${esc(detail)}</span>`);
  }
}

function renderSiem() {
  $('tab-siem-count').textContent = String(state.siemAlerts.length);
  $('siem-last').textContent = state.siemAlerts.length ? `Latest: ${state.siemAlerts[0].ruleId} (Level ${state.siemAlerts[0].level})` : 'Rules MQTT-101 to 105';
  const list = $('siem-alerts-list');
  if (!state.siemAlerts.length) {
    list.innerHTML = '<span style="color:var(--muted);">No SIEM alerts yet. Try 6x Brute Force, nmap mqtt-subscribe, sub "$SYS/#", or spoof a write in Encrypted Port 8883 mode.</span>';
    return;
  }
  list.innerHTML = '';
  for (const w of state.siemAlerts.slice(0, 25)) {
    const div = document.createElement('div');
    div.className = `alert-card ${w.level >= 8 ? 'siem-hi' : 'siem-med'}`;
    div.innerHTML = `<div style="display:flex;justify-content:space-between;gap:8px;"><strong>${esc(w.ruleId)} · Level ${w.level}</strong><span class="mono" style="color:var(--violet);">${esc(w.mitre)} · ${esc(w.time)}</span></div><div style="margin-top:4px;color:var(--muted);">${esc(w.description)}</div>`;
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
    if (state.workspaceMode === 'guided') switchTab('siem');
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
    if (state.workspaceMode === 'guided' && !state.completedSteps.has('harden-2')) switchTab('wire');
    else markTabNew('wire');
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
        completeStep('bridge-4');
      } else {
        flySkeeter('wire-broker-outsider', '#fb7185', 'HELD INSIDE', true);
        $('outsider-last').textContent = 'Blocked by allowlist';
      }
    } else {
      const outTag = bridgeLeaky ? 'LEAK 1883' : shortTag;
      flySkeeter('wire-broker-outsider', color, outTag, false);
      $('outsider-last').textContent = `${bridgeLeaky ? '[Bridged] ' : ''}${topic.slice(0, 26)}`;
      appendLog('terminal-log', `<span style="color:var(--muted)">[${ts}]</span> <span style="color:${color}">${esc(topic)}</span> ${esc(payload)}${retain ? ' <span style="color:var(--amber)">[RETAINED]</span>' : ''}`);
      if (bridgeLeaky && topic === 'hub/router/config') completeStep('bridge-2');
    }

    if (fromLiveServer) {
      if (topic.endsWith('/gate/north/state')) { if (/"spoofed"\s*:\s*true/.test(payload)) showForgedGate(/open/i.test(payload)); else setGate(/open/i.test(payload)); }
      else if (topic.includes('/camera/') && /offline/i.test(payload)) setCameraVisual(false);
      else if (topic.endsWith('/router/config') && payload) {
        state.retainedRouter = true;
        $('router-sub').textContent = 'RETAINED pass!';
        $('router-bubble').setAttribute('opacity', '1');
        $('broker-retained').textContent = 'Retained store: 1 message';
      } else if (topic.includes('/power') && /watts/i.test(payload)) {
        try { setPowerDisplay(JSON.parse(payload).watts); } catch {}
      }
    }

    if (kind === 'noise' || topic.includes('aquarium') || topic.includes('coldroom') || topic.endsWith('heartbeat')) {
      state.quietCount++;
      renderAlerts();
      // Say in the terminal why the engine stayed quiet: the message matched none of the five alert rules below.
      appendLog('terminal-log', `<span style="color:var(--mint)">[${ts}] Alert Engine: ${esc(topic)} → QUIET. Checked all five rules: no password, no position, no gate opening, no radio text, no device dropping offline. Nothing an outsider could use, so no alert (Quiet Noise Ignored: ${state.quietCount}).</span>`);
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
    $('term-status-pill').textContent = 'Locked (Port 8883)';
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
    setExplainer('Leaky Two-Way Bridge', 'Devices only publish to private port 1884, but topic # both 0 leaks private passwords onto public port 1883. Click Retain Password next to see it leak.');
    completeStep('bridge-1');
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
    setExplainer('Locked Outbound Bridge', 'Passwords stay trapped inside private port 1884. Click Cold Room to verify that only harmless temperature crosses to Public Edge 1883.');
    completeStep('bridge-3');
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
  $('router-sub').textContent = 'RETAINED pass!';
  $('router-bubble').setAttribute('opacity', '1');
  $('broker-retained').textContent = 'Retained store: 1 message';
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
  // Step 2 counts only when the forgery is a lie: the gate is really open and the screens now say closed.
  if (ok && showForgedGate(false)) completeStep('spoof-2');
}

// A forged gate report changes what every subscriber believes, not the barrier itself: hub/gate/north/state is the
// gate's own report, not a remote control. The map keeps the real barrier and shows the forged belief beside it.
function showForgedGate(forgedOpen, cmd = null) {
  const real = state.gateOpen ? 'OPEN' : 'CLOSED', forged = forgedOpen ? 'OPEN' : 'CLOSED';
  $('gate-state-txt').textContent = `Real gate: ${real}`;
  $('gate-screen-txt').textContent = `Screens: ${forged} (forged)`;
  $('gate-screen-txt').setAttribute('opacity', '1');
  const lie = real !== forged;
  setExplainer(
    lie ? `Forged Report: Screens Say ${forged}, Gate Is ${real}` : 'Forged Report Accepted',
    lie
      ? `Look at the North Gate: the barrier did not move, but every screen now says ${forged}. hub/gate/north/state is a report, not a remote control. It is how the gate tells everyone what it is doing, and an anonymous outsider just forged it. ${real === 'OPEN' ? 'The security desk, the dispatch screen, and the alarm rules now believe the gate is shut while it stands open, so a person or vehicle can come through and nobody looks.' : 'The security desk now believes the gate is open, so a guard runs to a gate that is fine while the real break-in happens somewhere else.'} Try Encrypted Port 8883 in Lesson 5 to see this forgery refused.`
      : `This time the forged report happens to match the real gate, which is ${real}. It still matters: the broker accepted a gate report from an anonymous outsider, so the next one can say the opposite. Open the gate first (click it on the map), then spoof it closed to see the screens disagree with the barrier.`,
    cmd || `mosquitto_pub -h 127.0.0.1 -t 'hub/gate/north/state' -m '{"state":"${forged.toLowerCase()}","spoofed":true}'`
  );
  return lie;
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
  setExplainer('Last Will and Testament Fired', 'Because kill -9 dropped the connection with zero goodbye packet, Mosquitto automatically broadcast the offline alert. Open the Alert Engine tab below to inspect it.', cmd);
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
  setExplainer('Routine Sensor Chatter Kept Quiet', 'A cold-room temperature and an ok heartbeat match none of the alert rules (no password, no position, no gate opening, no radio text, no device dropping offline), so the Alert Engine counts them as Quiet Noise Ignored instead of raising false alarms. The MQTT Terminal shows each decision.');
}

function sendFishTank() {
  const temp = (24.5 + Math.random() * 0.6).toFixed(1);
  $('aqua-txt').textContent = `${temp}°C · quiet`;
  const cmd = `mosquitto_pub -h 127.0.0.1 -t 'home/aquarium/tank1/temp' -m '{"celsius":${temp},"filter":"bubbles_ok"}'`;
  processMessage({
    topic: 'home/aquarium/tank1/temp',
    payload: `{"celsius":${temp},"filter":"bubbles_ok"}`,
    kind: 'noise',
    user: 'fish-tank',
    pass: 'bubbles'
  });
  completeStep('intro-2');
  setExplainer('Smart Fish Tank (Signal Versus Noise)', 'Why was it ignored? The Alert Engine checks every message for five things an outsider could use: a password, a live position near a landmark, a gate opening pattern, radio text, and a device dropping offline. The fish tank sent only a water temperature and a filter status, which matches none of them, so the engine counted it as Quiet Noise Ignored. That matters because most open brokers on the internet carry clutter like this; an engine that alerted on every fish tank would bury the van driving past City Hospital.', cmd);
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
  $('btn-play-24h').textContent = state.playing24h ? 'Pause 24-Hour Cycle' : 'Play 24-Hour Cycle';
  clearInterval(state.simTimer);
  if (state.playing24h) {
    state.simTimer = setInterval(tick24h, Math.round(1800 / state.speed));
    setExplainer('24-Hour Hub Simulation Running', 'Watch the day and night cycle, warehouse lights glowing when shift power spikes at 06:00, van headlights turning on at night, gate shifts, and deliveries.');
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
        if (showForgedGate(/open/i.test(payload), trimmed)) completeStep('spoof-2');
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
    box.innerHTML = `<strong>Baseline Snapshot Saved (${state.lastSnapshot.at})</strong><div class="mono" style="margin-top:4px;color:var(--cyan);">SHA-256: ${hash.slice(0, 24)}...</div><div style="color:var(--muted);margin-top:4px;">Trigger new events, then click Hash Snapshot again to compare what changed.</div>`;
  } else {
    const added = ids.filter(id => !state.lastSnapshot.ids.has(id));
    const quietDelta = state.quietCount - state.lastSnapshot.quietCount;
    const changed = hash !== state.lastSnapshot.hash;
    box.innerHTML = `<strong>Snapshot Delta Compared to ${state.lastSnapshot.at}</strong><div class="mono" style="margin-top:4px;color:${changed ? 'var(--amber)' : 'var(--mint)'};">SHA-256: ${hash.slice(0, 24)}... (${changed ? 'CHANGED' : 'IDENTICAL'})</div><div style="color:var(--muted);margin-top:4px;">New alerts: ${added.length ? esc(added.join(', ')) : 'none'} | Noise delta: +${quietDelta}</div>`;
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
  // Only look for the optional local server when the page itself is served from this machine.
  // On a public host (such as GitHub Pages) there is no /api/status, and asking would log a 404 error.
  if (location.protocol === 'file:' || !LOCAL_HOSTS.has(location.hostname)) return;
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
  state.driveTimers.forEach(clearTimeout);
  state.driveTimers = [];
  clearInterval(state.simTimer);
  state.playing24h = false;
  $('btn-play-24h').textContent = 'Play 24-Hour Cycle';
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
  $('router-sub').textContent = 'No retained pass';
  $('router-bubble').setAttribute('opacity', '0');
  $('broker-retained').textContent = 'Retained store: 0 messages';
  $('dispatch-last').textContent = 'fleet and gate';
  $('snapshot-box').classList.add('hidden');
  $('terminal-log').innerHTML = '';
  $('pane-wire').innerHTML = '';
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('has-new'));

  renderAlerts();
  renderSiem();
  renderWalkthrough();
  setMode(state.mode);
  appendLog('terminal-log', '<span style="color:var(--muted)">$ mosquitto_sub -h 127.0.0.1 -t "#" -v   # Ready — follow the lesson steps or type a command below</span>');
  appendLog('pane-wire', '<span style="color:var(--muted)">$ sudo tshark -l -i lo -f "tcp port 1883 or tcp port 8883"   # Listening on loopback...</span>');
}

// ---------- Event Listeners ----------
document.querySelectorAll('.mode-btn').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));

$('view-guided').addEventListener('click', () => setWorkspaceMode('guided'));
$('view-freeplay').addEventListener('click', () => setWorkspaceMode('freeplay'));

$('btn-cheatsheet').addEventListener('click', () => $('cheatsheet-drawer').classList.toggle('hidden'));
$('btn-close-cheatsheet').addEventListener('click', () => $('cheatsheet-drawer').classList.add('hidden'));
$('btn-hero-cheatsheet').addEventListener('click', () => {
  $('cheatsheet-drawer').classList.remove('hidden');
  $('cheatsheet-drawer').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
$('btn-toggle-hero').addEventListener('click', () => setHeroCollapsed(true));
$('btn-show-hero').addEventListener('click', () => setHeroCollapsed(false));
$('btn-start-walkthrough').addEventListener('click', () => {
  setHeroCollapsed(true);
  setWorkspaceMode('guided');
  $('lesson-layout').scrollIntoView({ behavior: 'smooth', block: 'start' });
  applyActiveStepSpotlight(false);
  showToast('Lesson 1 is ready — click the glowing button to begin!');
});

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
  state.completedLessons.clear();
  state.activeLessonId = 'intro';
  saveProgress();
  renderWalkthrough();
  showToast('Walkthrough progress reset to 0 / 6.');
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
    showToast('Clone this repository and run "node server.mjs" locally to connect to real Mosquitto.');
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
    switchTab(target);
    if (target === 'alerts' && state.tacticalAlerts.has('will')) {
      completeStep('will-2');
    }
  });
});

try { if (localStorage.getItem(WELCOME_KEY) === '1') $('hero-intro').classList.add('collapsed'); } catch {}
loadProgress();
resetHub();
void detectLocalServer();
