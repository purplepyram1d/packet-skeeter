// Zero-dependency MQTT 3.1.1 client over Transmission Control Protocol for Packet Skeeter.
// Supports CONNECT (optional username, password, Last Will and Testament), CONNACK, PUBLISH (with retain),
// SUBSCRIBE, SUBACK, PINGREQ, PINGRESP, and DISCONNECT.
import net from 'node:net';
import { EventEmitter } from 'node:events';

const MAX_PACKET_BYTES = 1024 * 1024;

export function encodeRemainingLength(value) {
  const bytes = [];
  let n = value;
  do {
    let encoded = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) encoded |= 0x80;
    bytes.push(encoded);
  } while (n > 0);
  return Buffer.from(bytes);
}

export function decodeRemainingLength(buffer, offset = 1) {
  let multiplier = 1;
  let value = 0;
  let index = offset;
  while (index < buffer.length) {
    const byte = buffer[index++];
    value += (byte & 0x7f) * multiplier;
    if ((byte & 0x80) === 0) return { length: value, nextOffset: index };
    multiplier *= 128;
    if (multiplier > 128 * 128 * 128) throw new Error('Malformed MQTT remaining length');
  }
  return null;
}

function utf8Field(text) {
  const body = Buffer.from(String(text ?? ''), 'utf8');
  const len = Buffer.alloc(2);
  len.writeUInt16BE(body.length, 0);
  return Buffer.concat([len, body]);
}

export function buildConnectPacket({ clientId = 'packet-skeeter', keepalive = 30, username = '', password = '', will = null } = {}) {
  const protocolName = utf8Field('MQTT');
  const protocolLevel = Buffer.from([4]); // MQTT 3.1.1
  let flags = 0x02; // Clean session
  const parts = [utf8Field(clientId)];

  if (will && will.topic) {
    flags |= 0x04; // Will flag
    if (will.retain) flags |= 0x20;
    parts.push(utf8Field(will.topic), utf8Field(will.payload ?? ''));
  }
  if (username) {
    flags |= 0x80;
    parts.push(utf8Field(username));
    if (password) {
      flags |= 0x40;
      parts.push(utf8Field(password));
    }
  }

  const keepaliveBuf = Buffer.alloc(2);
  keepaliveBuf.writeUInt16BE(keepalive, 0);
  const body = Buffer.concat([protocolName, protocolLevel, Buffer.from([flags]), keepaliveBuf, ...parts]);
  return Buffer.concat([Buffer.from([0x10]), encodeRemainingLength(body.length), body]);
}

export function buildSubscribePacket(packetId, topics) {
  const idBuf = Buffer.alloc(2);
  idBuf.writeUInt16BE(packetId, 0);
  const items = topics.map(topic => Buffer.concat([utf8Field(topic), Buffer.from([0x00])]));
  const body = Buffer.concat([idBuf, ...items]);
  return Buffer.concat([Buffer.from([0x82]), encodeRemainingLength(body.length), body]);
}

export function buildPublishPacket(topic, payload, { retain = false } = {}) {
  const headerByte = 0x30 | (retain ? 0x01 : 0x00);
  const topicBuf = utf8Field(topic);
  const payloadBuf = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload ?? ''), 'utf8');
  const body = Buffer.concat([topicBuf, payloadBuf]);
  return Buffer.concat([Buffer.from([headerByte]), encodeRemainingLength(body.length), body]);
}

export function buildPingReqPacket() {
  return Buffer.from([0xc0, 0x00]);
}

export function buildDisconnectPacket() {
  return Buffer.from([0xe0, 0x00]);
}

export function parsePackets(buffer) {
  const packets = [];
  let offset = 0;

  while (offset + 2 <= buffer.length) {
    const header = buffer[offset];
    const type = header >> 4;
    const flags = header & 0x0f;
    const rem = decodeRemainingLength(buffer, offset + 1);
    if (!rem) break;
    if (rem.length > MAX_PACKET_BYTES) throw new Error('MQTT packet exceeds size limit');
    const totalEnd = rem.nextOffset + rem.length;
    if (totalEnd > buffer.length) break;

    const slice = buffer.subarray(rem.nextOffset, totalEnd);
    if (type === 2 && slice.length >= 2) {
      packets.push({ type: 'CONNACK', sessionPresent: Boolean(slice[0] & 0x01), returnCode: slice[1] });
    } else if (type === 3 && slice.length >= 2) {
      const qos = (flags >> 1) & 0x03;
      const retain = Boolean(flags & 0x01);
      const topicLen = slice.readUInt16BE(0);
      let cursor = 2 + topicLen;
      const topic = slice.subarray(2, cursor).toString('utf8');
      if (qos > 0) cursor += 2; // Packet identifier for QoS 1/2
      const payload = slice.subarray(cursor).toString('utf8');
      packets.push({ type: 'PUBLISH', topic, payload, retain, qos });
    } else if (type === 9) {
      packets.push({ type: 'SUBACK' });
    } else if (type === 13) {
      packets.push({ type: 'PINGRESP' });
    } else {
      packets.push({ type: 'OTHER', code: type });
    }
    offset = totalEnd;
  }

  return { packets, rest: buffer.subarray(offset) };
}

export function topicMatches(filter, topic) {
  if (!filter || !topic) return false;
  if (topic.startsWith('$') && !filter.startsWith('$')) return false;
  const f = filter.split('/');
  const t = topic.split('/');
  for (let i = 0; i < f.length; i++) {
    if (f[i] === '#') return true;
    if (i >= t.length) return false;
    if (f[i] !== '+' && f[i] !== t[i]) return false;
  }
  return f.length === t.length;
}

export class MqttClient extends EventEmitter {
  constructor({ host = '127.0.0.1', port = 1883, clientId = 'packet-skeeter', username = '', password = '', keepalive = 25, subscriptions = ['#', '$SYS/#'] } = {}) {
    super();
    this.host = host;
    this.port = Number(port);
    this.clientId = clientId;
    this.username = username;
    this.password = password;
    this.keepalive = keepalive;
    this.subscriptions = subscriptions;
    this.socket = null;
    this.buffer = Buffer.alloc(0);
    this.connected = false;
    this.packetId = 1;
    this.pingTimer = null;
  }

  connect() {
    this.disconnect();
    const socket = net.createConnection({ host: this.host, port: this.port });
    this.socket = socket;

    socket.on('connect', () => {
      socket.write(buildConnectPacket({
        clientId: this.clientId,
        keepalive: this.keepalive,
        username: this.username,
        password: this.password
      }));
    });

    socket.on('data', chunk => {
      this.buffer = Buffer.concat([this.buffer, chunk]);
      let parsed;
      try {
        parsed = parsePackets(this.buffer);
      } catch (error) {
        this.emit('error', error);
        socket.destroy();
        return;
      }
      this.buffer = parsed.rest;
      for (const packet of parsed.packets) {
        if (packet.type === 'CONNACK') {
          if (packet.returnCode === 0) {
            this.connected = true;
            if (this.subscriptions.length) {
              socket.write(buildSubscribePacket(this.packetId++, this.subscriptions));
            }
            this.pingTimer = setInterval(() => {
              if (this.connected && this.socket && !this.socket.destroyed) {
                this.socket.write(buildPingReqPacket());
              }
            }, Math.max(5, this.keepalive - 5) * 1000);
            this.pingTimer.unref?.();
            this.emit('connected', { host: this.host, port: this.port });
          } else {
            this.emit('error', new Error(`Broker refused connection (CONNACK code ${packet.returnCode})`));
            socket.destroy();
          }
        } else if (packet.type === 'PUBLISH') {
          this.emit('message', packet);
        }
      }
    });

    socket.on('error', error => {
      this.connected = false;
      this.emit('error', error);
    });

    socket.on('close', () => {
      this.connected = false;
      clearInterval(this.pingTimer);
      this.pingTimer = null;
      this.emit('disconnected');
    });
  }

  publish(topic, payload, { retain = false } = {}) {
    if (!this.connected || !this.socket || this.socket.destroyed) return false;
    this.socket.write(buildPublishPacket(topic, payload, { retain }));
    return true;
  }

  disconnect() {
    clearInterval(this.pingTimer);
    this.pingTimer = null;
    if (this.socket && !this.socket.destroyed) {
      try {
        if (this.connected) this.socket.write(buildDisconnectPacket());
      } catch {}
      this.socket.destroy();
    }
    this.socket = null;
    this.connected = false;
    this.buffer = Buffer.alloc(0);
  }
}
