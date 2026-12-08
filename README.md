# Packet Skeeter

An interactive, visual MQTT security learning playground — Cisco Packet Tracer meets Mosquitto.

Watch a delivery van cross a security gate, a router leak a retained password, a gate camera trigger a Last Will and Testament offline alert, and winged skeeter packets buzz along glowing circuit wires into a live terminal, a loopback `tshark` capture, an alert engine, and broker SIEM audit rules.

## What makes Packet Skeeter useful for learners

- **Plain-English MQTT Cheat Sheet:** Built right into the top navigation bar for complete beginners (Publisher, Broker, Subscriber, Topics, `#` and `+` Wildcards, Retained Messages, Last Will and Testament, Port 1883 versus Port 8883, Access Control Lists, and Bridges).
- **Six Step-by-Step Guided Lessons (plus Free Play mode):** Follow an auto-checking walkthrough with glowing button highlights, plain-language explanations, and clear takeaways:
	1. Watch Your First MQTT Message (publish/subscribe and signal versus routine noise)
	2. Spot a Retained Password Leak (retained Wi-Fi password delivered on connect)
	3. Expose Active Gate Spoofing (forging gate or vehicle coordinates from the terminal)
	4. Catch a Tamper With Last Will and Testament (force-killing a camera with `pkill -9`)
	5. Lock Down Port 8883 and Access Control Lists (verifying Transport Layer Security ciphertext and bouncing spoofs off the shield)
	6. Fix a Leaky Two-Broker Bridge (turning `topic # both 0` into a locked outbound allowlist)
- **24-Hour Compressed Hub Simulation:** Play/Pause with a speed slider showing day/night lighting, van headlights at night, warehouse occupancy power jumps at shift changes, deliveries, and routine noise filtering (Cold Room, Heartbeat, and a Smart Fish Tank).
- **Zero Dependencies:** Pure HTML, CSS, JavaScript, SVG, and standard Node.js.

## Two ways to run it

### 1. Browser Mode (zero install — GitHub Pages / `packetskeeter.io`)

Open `index.html` directly in any modern browser, or deploy the repository root straight to GitHub Pages or Cloudflare Pages. No server, no build step, and no external packages required.

### 2. Optional Local Mosquitto Mode

If you want Packet Skeeter to speak real MQTT version 3.1.1 over Transmission Control Protocol to your own localhost Mosquitto broker (`127.0.0.1:1883`):

```bash
node server.mjs
```

Then open `http://127.0.0.1:8090`, click **Local Mosquitto Mode** in the top bar, and press **Connect Live Broker**. Real `mosquitto_pub` commands from your terminal animate the compound live, and clicks inside Packet Skeeter publish real packets to your terminal's `mosquitto_sub` and `tshark`.

## Hosting on a custom domain (for example `packetskeeter.io`)

1. Push this repository to GitHub (for example `github.com/<your-user>/packet-skeeter`).
2. In GitHub repository **Settings > Pages**, choose **Deploy from a branch**, select `main` and `/ (root)`, and click **Save**.
3. Add your custom domain (such as `packetskeeter.io`) in the **Custom domain** box (which creates a `CNAME` file) and point your domain's DNS records (`A` records or `CNAME`) to GitHub Pages.
4. Enable **Enforce HTTPS**.

## Running automated tests

```bash
node --test tests/*.test.mjs
```

## License

MIT License — see [LICENSE](./LICENSE). Built strictly for education and authorized localhost testing.
