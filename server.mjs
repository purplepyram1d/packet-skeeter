// Packet Skeeter optional local server (zero external dependencies).
// Serves the static web app (index.html, styles.css, app.js) at http://127.0.0.1:8090
// and bridges live MQTT traffic to a real localhost Mosquitto broker (default 127.0.0.1:1883).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MqttClient } from './lib/mqtt-lite.mjs';
import { createDetectionEngine, diffSnapshots } from './lib/rules.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const STATIC_ALLOWLIST = new Map([
  ['/', { file: 'index.html', mime: 'text/html; charset=utf-8' }],
  ['/index.html', { file: 'index.html', mime: 'text/html; charset=utf-8' }],
  ['/styles.css', { file: 'styles.css', mime: 'text/css; charset=utf-8' }],
  ['/app.js', { file: 'app.js', mime: 'application/javascript; charset=utf-8' }],
  ['/favicon.svg', { file: 'favicon.svg', mime: 'image/svg+xml' }],
  ['/og-preview.png', { file: 'og-preview.png', mime: 'image/png' }]
]);

export function createPacketSkeeterServer({
  httpPort = Number(process.env.PORT || 8090),
  httpHost = '127.0.0.1',
  mqttHost = process.env.MQTT_HOST || '127.0.0.1',
  mqttPort = Number(process.env.MQTT_PORT || 1883),
  autoConnect = process.env.MQTT_AUTOCONNECT !== '0'
} = {}) {
  const engine = createDetectionEngine();
  const sseClients = new Set();
  const recentMessages = [];
  let baselineSnapshot = null;

  let mqttConfig = { host: mqttHost, port: mqttPort, username: '', password: '' };
  let mqttStatus = { connected: false, host: mqttHost, port: mqttPort, error: null, since: null };
  let mqttClient = null;

  function broadcast(eventName, data) {
    const line = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of sseClients) {
      try { res.write(line); } catch { sseClients.delete(res); }
    }
  }

  function connectLiveBroker({ host = mqttConfig.host, port = mqttConfig.port, username = '', password = '' } = {}) {
    if (mqttClient) {
      mqttClient.removeAllListeners();
      mqttClient.disconnect();
      mqttClient = null;
    }
    mqttConfig = { host: String(host || '127.0.0.1'), port: Number(port || 1883), username: String(username || ''), password: String(password || '') };
    mqttStatus = { connected: false, host: mqttConfig.host, port: mqttConfig.port, error: null, since: null };

    const client = new MqttClient({
      host: mqttConfig.host,
      port: mqttConfig.port,
      clientId: `packet-skeeter-${Math.random().toString(16).slice(2, 8)}`,
      username: mqttConfig.username,
      password: mqttConfig.password,
      subscriptions: ['#', '$SYS/#']
    });
    mqttClient = client;

    client.on('connected', () => {
      mqttStatus = { connected: true, host: mqttConfig.host, port: mqttConfig.port, error: null, since: new Date().toISOString() };
      broadcast('status', { mqtt: mqttStatus });
    });

    client.on('message', packet => {
      const result = engine.observeMessage({ topic: packet.topic, payload: packet.payload });
      const record = {
        at: new Date().toISOString(),
        topic: packet.topic,
        payload: packet.payload,
        retain: Boolean(packet.retain),
        classification: result.classification,
        raised: result.raised,
        source: 'live-mosquitto'
      };
      recentMessages.unshift(record);
      if (recentMessages.length > 100) recentMessages.length = 100;
      broadcast('mqtt', record);
    });

    client.on('error', err => {
      mqttStatus = { connected: false, host: mqttConfig.host, port: mqttConfig.port, error: err.message, since: null };
      broadcast('status', { mqtt: mqttStatus });
    });

    client.on('disconnected', () => {
      if (mqttClient === client) {
        mqttStatus = { ...mqttStatus, connected: false, since: null };
        broadcast('status', { mqtt: mqttStatus });
      }
    });

    client.connect();
    return mqttStatus;
  }

  function disconnectLiveBroker() {
    if (mqttClient) {
      mqttClient.removeAllListeners();
      mqttClient.disconnect();
      mqttClient = null;
    }
    mqttStatus = { ...mqttStatus, connected: false, error: null, since: null };
    broadcast('status', { mqtt: mqttStatus });
  }

  function sendJson(res, statusCode, body) {
    res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  }

  function readBody(req) {
    return new Promise((resolve, reject) => {
      let data = '';
      req.on('data', chunk => {
        data += chunk;
        if (data.length > 65536) reject(new Error('Body too large'));
      });
      req.on('end', () => {
        try { resolve(data ? JSON.parse(data) : {}); } catch { resolve({}); }
      });
      req.on('error', reject);
    });
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);

    if (url.pathname === '/api/status' && req.method === 'GET') {
      return sendJson(res, 200, {
        serverOnline: true,
        mqtt: mqttStatus,
        tacticalAlerts: engine.tacticalAlerts,
        siemAlerts: engine.siemAlerts,
        quietCount: engine.quietCount,
        recentMessages: recentMessages.slice(0, 30)
      });
    }

    if (url.pathname === '/api/events' && req.method === 'GET') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive'
      });
      res.write(`event: status\ndata: ${JSON.stringify({ mqtt: mqttStatus })}\n\n`);
      sseClients.add(res);
      req.on('close', () => sseClients.delete(res));
      return;
    }

    if (url.pathname === '/api/mqtt/connect' && req.method === 'POST') {
      const body = await readBody(req);
      const status = connectLiveBroker({
        host: body.host || '127.0.0.1',
        port: Number(body.port || 1883),
        username: body.username || '',
        password: body.password || ''
      });
      return sendJson(res, 200, { ok: true, mqtt: status });
    }

    if (url.pathname === '/api/mqtt/disconnect' && req.method === 'POST') {
      disconnectLiveBroker();
      return sendJson(res, 200, { ok: true, mqtt: mqttStatus });
    }

    if (url.pathname === '/api/publish' && req.method === 'POST') {
      const body = await readBody(req);
      const topic = String(body.topic || '').trim();
      const payload = String(body.payload ?? '');
      const retain = Boolean(body.retain);
      if (!topic) return sendJson(res, 400, { ok: false, error: 'Topic is required.' });
      const sentLive = Boolean(mqttClient && mqttClient.connected && mqttClient.publish(topic, payload, { retain }));
      return sendJson(res, 200, { ok: true, sentLive });
    }

    if (url.pathname === '/api/snapshot' && req.method === 'POST') {
      const snap = engine.snapshot();
      const diff = baselineSnapshot ? diffSnapshots(baselineSnapshot, snap) : null;
      baselineSnapshot = snap;
      return sendJson(res, 200, { snapshot: snap, diff });
    }

    const asset = STATIC_ALLOWLIST.get(url.pathname);
    if (!asset) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': asset.mime });
    fs.createReadStream(path.join(__dirname, asset.file)).pipe(res);
  });

  async function start() {
    await new Promise(resolve => server.listen(httpPort, httpHost, resolve));
    const address = server.address();
    if (autoConnect) connectLiveBroker({ host: mqttHost, port: mqttPort });
    return { url: `http://${httpHost}:${address.port}`, port: address.port };
  }

  async function close() {
    disconnectLiveBroker();
    for (const res of sseClients) {
      try { res.end(); } catch {}
    }
    sseClients.clear();
    await new Promise(resolve => server.close(resolve));
  }

  return { server, start, close, connectLiveBroker };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const app = createPacketSkeeterServer();
  const { url } = await app.start();
  console.log(`Packet Skeeter listening at ${url}`);
  console.log('Watching localhost Mosquitto on 127.0.0.1:1883 (falls back cleanly to Browser Mode if Mosquitto is stopped).');
}
