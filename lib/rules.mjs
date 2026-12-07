// Shared tactical alert engine, broker SIEM audit rules, and SHA-256 baseline snapshot differ
// for Packet Skeeter (universal Northport Logistics Hub public learning edition).
import crypto from 'node:crypto';

export const HUB_LANDMARKS = Object.freeze([
  { id: 'hospital', name: 'City Hospital', lat: 47.6120, lon: -122.3320 },
  { id: 'hotel', name: 'Harbor Hotel', lat: 47.6240, lon: -122.3450 },
  { id: 'terminal', name: 'Ferry Terminal', lat: 47.6360, lon: -122.3580 }
]);

export function distanceKilometers(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function extractCoordinates(payload) {
  try {
    const data = JSON.parse(payload);
    const lat = data.lat ?? data.latitude ?? (Number.isFinite(data.latitude_i) ? data.latitude_i / 1e7 : undefined);
    const lon = data.lon ?? data.lng ?? data.longitude ?? (Number.isFinite(data.longitude_i) ? data.longitude_i / 1e7 : undefined);
    if (Number.isFinite(Number(lat)) && Number.isFinite(Number(lon)) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      return { lat: Number(lat), lon: Number(lon) };
    }
  } catch {}
  return null;
}

export function classifyMessage(topic, payload) {
  const t = String(topic || '').toLowerCase();
  const p = String(payload || '').toLowerCase();
  if (/(^|\/)(password|passwd|secret|token|key)(\/|$)|"password"\s*:|wifi-password/i.test(`${t} ${p}`)) {
    return { level: 'high', category: 'credential' };
  }
  if (t.startsWith('mesh/')) return { level: 'medium', category: 'radio' };
  if (/(\/|^)(gps|position|location)(\/|$)/.test(t) || extractCoordinates(payload)) {
    return { level: 'high', category: 'location' };
  }
  if (/(\/|^)(gate|door|alarm|camera)(\/|$)/.test(t)) return { level: 'high', category: 'access' };
  if (/(\/|^)(power|watts)(\/|$)/.test(t)) return { level: 'medium', category: 'occupancy' };
  if (t.startsWith('$sys/')) return { level: 'medium', category: 'broker' };
  return { level: 'low', category: 'routine' };
}

export function createDetectionEngine() {
  const tacticalAlerts = new Map();
  const siemAlerts = [];
  const trackCounts = new Map();
  const gateOpenings = [];
  const failedLoginTimes = [];
  let quietCount = 0;

  function addTactical(id, severity, rule, topic, detail) {
    if (tacticalAlerts.has(id)) return null;
    const entry = { id, severity, rule, topic, detail, at: new Date().toISOString() };
    tacticalAlerts.set(id, entry);
    return entry;
  }

  function addSiem(ruleId, level, mitre, description, source = '127.0.0.1') {
    const entry = { ruleId, level, mitre, description, source, at: new Date().toISOString() };
    siemAlerts.unshift(entry);
    if (siemAlerts.length > 60) siemAlerts.length = 60;
    return entry;
  }

  function observeMessage({ topic, payload, isWill = false }) {
    const c = classifyMessage(topic, payload);
    const raised = [];

    if (c.category === 'credential') {
      const a = addTactical(`cred:${topic}`, 'high', 'Credential in the clear', topic, 'A password or secret was published on a readable topic.');
      if (a) raised.push(a);
    }

    const pos = extractCoordinates(payload);
    if (pos) {
      const count = (trackCounts.get(topic) || 0) + 1;
      trackCounts.set(topic, count);
      for (const site of HUB_LANDMARKS) {
        const km = distanceKilometers(pos, site);
        if (km <= 2.0) {
          const a = addTactical(`near:${topic}:${site.id}`, 'high', 'Live position near a landmark', topic, `Position passed within ${km.toFixed(1)} kilometers of ${site.name}.`);
          if (a) raised.push(a);
        }
      }
      if (count >= 3) {
        const a = addTactical(`track:${topic}`, 'medium', 'Movement track exposed', topic, `${count} sequential coordinates reveal a live travel route.`);
        if (a) raised.push(a);
      }
    }

    if (c.category === 'access' && /open|unlock/i.test(payload)) {
      gateOpenings.push(new Date().toISOString());
      if (gateOpenings.length >= 2) {
        const a = addTactical(`shift:${topic}`, 'high', 'Shift pattern visible', topic, `${gateOpenings.length} gate openings reveal facility shift-change timing.`);
        if (a) raised.push(a);
      }
    }

    if (isWill || (c.category === 'access' && /offline|unexpected_disconnect/i.test(payload))) {
      const a = addTactical(`will:${topic}`, 'high', 'Abrupt sensor disconnect (Last Will)', topic, 'Device vanished without a clean DISCONNECT; broker published Last Will alert.');
      if (a) raised.push(a);
    }

    if (c.category === 'radio') {
      const a = addTactical(`radio:${topic}`, 'medium', 'Radio message bridged to broker', topic, `Readable off-grid radio text observed: ${String(payload).slice(0, 120)}`);
      if (a) raised.push(a);
    }

    if (c.category === 'routine' && raised.length === 0) {
      quietCount++;
    }

    return { classification: c, raised };
  }

  function observeBrokerEvent({ type, clientId = 'unknown', topic = '', srcip = '127.0.0.1' }) {
    const now = Date.now();
    const fired = [];
    if (type === 'auth-fail') {
      fired.push(addSiem('MQTT-101', 5, 'T1110', `Broker authentication refused (CONNACK 5) for client ${clientId}`, srcip));
      failedLoginTimes.push(now);
      while (failedLoginTimes.length && now - failedLoginTimes[0] > 60_000) failedLoginTimes.shift();
      if (failedLoginTimes.length >= 5) {
        fired.push(addSiem('MQTT-102', 10, 'T1110', 'Broker brute force detected: 5 or more failed logins within 60 seconds', srcip));
      }
    } else if (type === 'wildcard-sub') {
      fired.push(addSiem('MQTT-103', 8, 'T1046', `Wildcard reconnaissance subscription detected (${topic})`, srcip));
    } else if (type === 'denied-publish') {
      fired.push(addSiem('MQTT-104', 8, 'T1046', `Access Control List denied publish on ${topic} by ${clientId}`, srcip));
    } else if (type === 'scanner-client') {
      fired.push(addSiem('MQTT-105', 6, 'T1595', `Unexpected reconnaissance client identifier ${clientId} from ${srcip}`, srcip));
    }
    return fired;
  }

  function snapshot() {
    const payload = {
      capturedAt: new Date().toISOString(),
      tacticalAlerts: [...tacticalAlerts.values()],
      quietCount,
      siemAlertCount: siemAlerts.length
    };
    const canonical = JSON.stringify({
      ids: payload.tacticalAlerts.map(a => a.id).sort(),
      quietCount: payload.quietCount
    });
    const sha256 = crypto.createHash('sha256').update(canonical).digest('hex');
    return { ...payload, sha256 };
  }

  function reset() {
    tacticalAlerts.clear();
    siemAlerts.length = 0;
    trackCounts.clear();
    gateOpenings.length = 0;
    failedLoginTimes.length = 0;
    quietCount = 0;
  }

  return {
    observeMessage,
    observeBrokerEvent,
    snapshot,
    reset,
    get tacticalAlerts() { return [...tacticalAlerts.values()]; },
    get siemAlerts() { return siemAlerts.slice(); },
    get quietCount() { return quietCount; }
  };
}

export function diffSnapshots(before, after) {
  const oldIds = new Set((before?.tacticalAlerts || []).map(a => a.id));
  const newIds = new Set((after?.tacticalAlerts || []).map(a => a.id));
  return {
    hashChanged: before?.sha256 !== after?.sha256,
    added: [...newIds].filter(id => !oldIds.has(id)),
    removed: [...oldIds].filter(id => !newIds.has(id)),
    quietDelta: (after?.quietCount || 0) - (before?.quietCount || 0)
  };
}
