import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import fs from 'node:fs';
import {
  buildConnectPacket,
  buildPublishPacket,
  buildSubscribePacket,
  parsePackets,
  topicMatches,
  MqttClient
} from '../lib/mqtt-lite.mjs';
import { createDetectionEngine, diffSnapshots, classifyMessage } from '../lib/rules.mjs';
import { parseTerminalCommand } from '../lib/commands.mjs';
import { createPacketSkeeterServer } from '../server.mjs';

test('MQTT packet encoding, decoding, and wildcard topic matching work cleanly', () => {
  const pub = buildPublishPacket('hub/gate/north/state', '{"state":"open"}', { retain: true });
  const parsed = parsePackets(pub);
  assert.equal(parsed.packets.length, 1);
  assert.equal(parsed.packets[0].type, 'PUBLISH');
  assert.equal(parsed.packets[0].topic, 'hub/gate/north/state');
  assert.equal(parsed.packets[0].payload, '{"state":"open"}');
  assert.equal(parsed.packets[0].retain, true);

  const conn = buildConnectPacket({ clientId: 'van7', username: 'u', password: 'p', will: { topic: 'cam/status', payload: 'offline', retain: true } });
  assert.equal(conn[0], 0x10);
  const sub = buildSubscribePacket(1, ['#', '$SYS/#']);
  assert.equal(sub[0], 0x82);

  assert.equal(topicMatches('hub/fleet/+/gps', 'hub/fleet/van-07/gps'), true);
  assert.equal(topicMatches('hub/#', 'hub/gate/north/state'), true);
  assert.equal(topicMatches('#', '$SYS/broker/version'), false);
  assert.equal(topicMatches('$SYS/#', '$SYS/broker/version'), true);
});

test('Detection engine fires alerts, keeps routine noise quiet, escalates SIEM brute force, and hashes snapshots', () => {
  const engine = createDetectionEngine();

  assert.equal(classifyMessage('home/aquarium/temp', '{"celsius":24.8}').category, 'routine');
  engine.observeMessage({ topic: 'hub/coldroom/2/temperature', payload: '{"celsius":2.6}' });
  engine.observeMessage({ topic: 'home/aquarium/temp', payload: '{"celsius":24.8}' });
  assert.equal(engine.quietCount, 2);
  assert.equal(engine.tacticalAlerts.length, 0);

  const before = engine.snapshot();
  engine.observeMessage({ topic: 'hub/router/config', payload: '{"ssid":"HUB-OPS-WIFI","password":"Winter2026!"}' });
  engine.observeMessage({ topic: 'hub/fleet/van-07/gps', payload: '{"lat":47.6120,"lon":-122.3320}' });
  engine.observeMessage({ topic: 'hub/camera/gate-north/status', payload: '{"status":"offline"}', isWill: true });

  const after = engine.snapshot();
  const delta = diffSnapshots(before, after);
  assert.equal(delta.hashChanged, true);
  assert.ok(delta.added.includes('cred:hub/router/config'));
  assert.ok(delta.added.includes('near:hub/fleet/van-07/gps:hospital'));
  assert.ok(delta.added.includes('will:hub/camera/gate-north/status'));

  for (let i = 0; i < 5; i++) {
    engine.observeBrokerEvent({ type: 'auth-fail', clientId: 'admin' });
  }
  assert.ok(engine.siemAlerts.some(a => a.ruleId === 'MQTT-101' && a.level === 5));
  assert.ok(engine.siemAlerts.some(a => a.ruleId === 'MQTT-102' && a.level === 10));
});

test('Interactive terminal command parser handles mosquitto_pub, mosquitto_sub, pkill, and nmap', () => {
  const pub = parseTerminalCommand(`mosquitto_pub -h 127.0.0.1 -r -t 'hub/gate/north/state' -m '{"state":"closed"}'`);
  assert.equal(pub.action, 'publish');
  assert.equal(pub.topic, 'hub/gate/north/state');
  assert.equal(pub.retain, true);

  const sub = parseTerminalCommand(`mosquitto_sub -h 127.0.0.1 -t '$SYS/#' -v`);
  assert.equal(sub.action, 'subscribe');
  assert.equal(sub.topic, '$SYS/#');

  const kill = parseTerminalCommand('pkill -9 -f cam-gate-north');
  assert.equal(kill.action, 'kill-camera');
  assert.equal(kill.signal, 'SIGKILL');

  const scan = parseTerminalCommand('nmap -p 1883 --script mqtt-subscribe 127.0.0.1');
  assert.equal(scan.action, 'nmap-scan');
});

test('Live MqttClient connects to a loopback TCP broker and receives PUBLISH packets', async () => {
  const mockBroker = net.createServer(socket => {
    socket.on('data', chunk => {
      const type = chunk[0] >> 4;
      if (type === 1) {
        socket.write(Buffer.from([0x20, 0x02, 0x00, 0x00]));
      } else if (type === 8) {
        socket.write(Buffer.from([0x90, 0x03, 0x00, 0x01, 0x00]));
        socket.write(buildPublishPacket('hub/gate/north/state', '{"state":"open"}'));
      }
    });
  });

  await new Promise(resolve => mockBroker.listen(0, '127.0.0.1', resolve));
  const { port } = mockBroker.address();

  const client = new MqttClient({ host: '127.0.0.1', port, subscriptions: ['#'] });
  const received = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out waiting for live MQTT packet')), 3000);
    client.on('message', msg => { clearTimeout(timer); resolve(msg); });
    client.on('error', err => { clearTimeout(timer); reject(err); });
    client.connect();
  });

  assert.equal(received.topic, 'hub/gate/north/state');
  assert.equal(received.payload, '{"state":"open"}');
  client.disconnect();
  await new Promise(resolve => mockBroker.close(resolve));
});

test('Public Packet Skeeter HTTP server serves root static assets, /api/status, and contains zero private references', async () => {
  const app = createPacketSkeeterServer({ httpPort: 0, autoConnect: false });
  const { url } = await app.start();
  try {
    const htmlRes = await fetch(`${url}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /Packet Skeeter/);
    assert.match(html, /Guided Walkthrough/);
    assert.match(html, /MQTT Cheat Sheet/);
    assert.match(html, /Start Lesson 1 Walkthrough/);
    assert.match(html, /favicon\.svg/);
    assert.match(html, /og-preview\.png/);

    const statusRes = await fetch(`${url}/api/status`);
    assert.equal(statusRes.status, 200);
    const status = await statusRes.json();
    assert.equal(status.serverOnline, true);

    assert.equal((await fetch(`${url}/styles.css`)).status, 200);
    assert.equal((await fetch(`${url}/app.js`)).status, 200);
    assert.equal((await fetch(`${url}/favicon.svg`)).status, 200);
    assert.equal((await fetch(`${url}/og-preview.png`)).status, 200);
    assert.equal((await fetch(`${url}/server.mjs`)).status, 404);
  } finally {
    await app.close();
  }

  // Verify every lesson spotlight targetId and static DOM lookup in app.js exists in index.html
  const indexHtml = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const appJs = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  for (const m of appJs.matchAll(/targetId:\s*'([^']+)'/g)) {
    const id = m[1];
    assert.ok(indexHtml.includes(`id="${id}"`), `Missing spotlight target id="${id}" in index.html`);
  }
  const dynamicIds = new Set(['btn-spotlight', 'btn-next-lesson']);
  for (const m of appJs.matchAll(/\$\('([^']+)'\)/g)) {
    const id = m[1];
    if (dynamicIds.has(id)) continue;
    assert.ok(indexHtml.includes(`id="${id}"`), `Missing DOM id="${id}" in index.html`);
  }

  // Guardrail: verify zero private references appear in public files
  const files = ['index.html', 'styles.css', 'app.js', 'server.mjs', 'README.md', 'favicon.svg', 'lib/rules.mjs', 'lib/commands.mjs'];
  const privatePattern = /octaris|capstone|klaipeda|latvia|siem01|10\.10\.10\.|operator2|attackbox|red_admin|wazuh|digitraffic|matthew\s+hart/i;
  for (const rel of files) {
    const text = fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
    assert.equal(privatePattern.test(text), false, `Found private reference in ${rel}`);
  }
});
