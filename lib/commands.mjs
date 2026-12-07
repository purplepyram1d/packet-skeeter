// Parses interactive Kali-style MQTT terminal commands typed inside Packet Skeeter.
// Supports mosquitto_pub, mosquitto_sub, pkill -9, nmap mqtt-subscribe, brute-force simulation, help, and clear.

export function tokenizeCommand(input) {
  const tokens = [];
  let current = '';
  let quote = null;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      if (ch === quote) quote = null;
      else current += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current) tokens.push(current);
  return tokens;
}

export function parseTerminalCommand(rawInput) {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return { action: 'noop' };
  const tokens = tokenizeCommand(trimmed);
  const bin = tokens[0].toLowerCase();

  if (bin === 'help' || bin === '?') return { action: 'help' };
  if (bin === 'clear') return { action: 'clear' };

  if (bin === 'mosquitto_pub') {
    let host = '127.0.0.1';
    let port = 1883;
    let topic = '';
    let message = '';
    let retain = false;
    let clearRetain = false;
    let user = '';
    let password = '';
    let clientId = 'cli-pub';

    for (let i = 1; i < tokens.length; i++) {
      const flag = tokens[i];
      if (flag === '-h' && tokens[i + 1]) host = tokens[++i];
      else if (flag === '-p' && tokens[i + 1]) port = Number(tokens[++i]) || 1883;
      else if (flag === '-t' && tokens[i + 1]) topic = tokens[++i];
      else if (flag === '-m' && tokens[i + 1]) message = tokens[++i];
      else if (flag === '-u' && tokens[i + 1]) user = tokens[++i];
      else if (flag === '-P' && tokens[i + 1]) password = tokens[++i];
      else if (flag === '-i' && tokens[i + 1]) clientId = tokens[++i];
      else if (flag === '-r') retain = true;
      else if (flag === '-n') clearRetain = true;
    }

    if (!topic) return { action: 'error', message: 'Missing topic. Example: mosquitto_pub -h 127.0.0.1 -t hub/gate/north/state -m open' };
    return {
      action: 'publish',
      host,
      port,
      topic,
      payload: clearRetain ? '' : message,
      retain,
      clearRetain,
      user,
      password,
      clientId
    };
  }

  if (bin === 'mosquitto_sub') {
    let topic = '#';
    let user = '';
    let password = '';
    let clientId = 'cli-sub';
    for (let i = 1; i < tokens.length; i++) {
      const flag = tokens[i];
      if (flag === '-t' && tokens[i + 1]) topic = tokens[++i];
      else if (flag === '-u' && tokens[i + 1]) user = tokens[++i];
      else if (flag === '-P' && tokens[i + 1]) password = tokens[++i];
      else if (flag === '-i' && tokens[i + 1]) clientId = tokens[++i];
    }
    return { action: 'subscribe', topic, user, password, clientId };
  }

  if (bin === 'pkill' || bin === 'kill') {
    const joined = tokens.join(' ');
    if (/cam-gate|camera/i.test(joined) || tokens.includes('-9')) {
      return { action: 'kill-camera', signal: tokens.includes('-9') ? 'SIGKILL' : 'SIGTERM' };
    }
    return { action: 'error', message: 'Try: pkill -9 -f cam-gate-north' };
  }

  if (bin === 'nmap') {
    return { action: 'nmap-scan', target: tokens[tokens.length - 1] || '127.0.0.1' };
  }

  if (bin === 'bruteforce' || bin === 'spray') {
    return { action: 'brute-force', attempts: 6 };
  }

  return {
    action: 'error',
    message: `Unknown command "${tokens[0]}". Try help, mosquitto_pub, mosquitto_sub, pkill -9 -f cam-gate-north, nmap -p 1883 --script mqtt-subscribe 127.0.0.1, or bruteforce.`
  };
}
