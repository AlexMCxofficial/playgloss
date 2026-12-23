# PlayGloss Internet rooms

## Use the shared relay

1. Use PlayGloss 0.3.5 or later on both sides. In Settings turn on **Advanced Mode**. Under **Internet hosting** select **Use defaults**, confirm and press **Save**.
2. Open **Play → Online → Host a game**. In the native app select **Internet**. Choose the mode, create a room and privately share its full invite or QR code.
3. Guests open the invite, enter their names and join. Approve requests and start the game. Keep the host app or tab open. No separate server computer, Cloudflare account, payment method or Cloudflare Realtime setup is needed for players.
4. Guests can reconnect while the host remains online. If the host socket closes, start a fresh room. If free quotas are exhausted, wait and try again. There is no direct fallback.

## Browser origins

Deploy the updated Worker or restart the updated Node server to apply the 0.3.6 checks. The default list allows PlayGloss on Cloudflare Pages, GitHub Pages and the packaged Tauri apps. To use a separate web client, set `PLAYGLOSS_ORIGINS` in the Worker variables or Node environment to comma-separated origins such as `https://games.example.org,http://localhost:8080`. Include the scheme and any non-default port. Omit paths and trailing slashes.

The service rejects unlisted browser origins before room creation or a WebSocket upgrade. Clients without an Origin header can still connect. Keep invites private and retain room authentication.

## Update the existing shared Worker

These steps are for the operator of `playgloss-signaling.playgloss.workers.dev`. Other addresses are treated as custom WebRTC signaling services by the client.

1. Use Node.js 24 and npm in the source folder containing `online/wrangler.jsonc`. Stay on Workers Free. Keep the existing Worker name, `ROOMS` binding, `SignalingRoom` class and v1 SQLite migration. No separate database or new migration is necessary.
2. Run the checks and sign in to the account that owns the Worker. Check the deployment history before replacing the current version.

   ```sh
   npm run check-version
   npm test
   npx --yes wrangler@4 login
   npx --yes wrangler@4 deployments list --config online/wrangler.jsonc
   npx --yes wrangler@4 deploy --dry-run --config online/wrangler.jsonc
   ```

3. For a local network test, run `npx --yes wrangler@4 dev --local --config online/wrangler.jsonc --port 8799 --log-level error`. In a second Bash terminal run `PLAYGLOSS_TEST_RELAY=ws://127.0.0.1:8799 node tests/test_relay.js`. Stop local Wrangler with Ctrl+C.
4. Coordinate the client release. The shared configuration rejects old WebRTC signaling requests and may interrupt active rooms. Deploy and verify the printed address before testing.

   ```sh
   npx --yes wrangler@4 deploy --config online/wrangler.jsonc
   PLAYGLOSS_TEST_RELAY=wss://playgloss-signaling.playgloss.workers.dev node tests/test_relay.js
   ```

5. Check that Workers Logs, invocation logging and external log exports are off. Do not stream live request logs or copy full invites into diagnostics. The smoke test creates temporary rooms with synthetic data, checks encrypted forwarding, isolation, rejoining and lobby approval in every mode, then simulates relay failure locally.
6. Publish the matching web files and native builds separately. Try an invite across two networks. A shared room should show only secure relay sockets for game traffic and no peer connection. For a failure check, block the relay locally and confirm the error. There is no need to exhaust the free quota.

The host opens `/v2/relay`. The Worker generates a random room ID and routes each guest at `/v2/relay/<room>` into the same SQLite-backed Durable Object. Hibernating WebSockets carry random routing tags and opaque encrypted game frames. The host socket owns the room. The invite key stays after `#` on the client. No game frames or addresses are written to storage. Cloudflare can see connecting IP addresses. [Durable Object free quotas](https://developers.cloudflare.com/durable-objects/platform/pricing/) and [WebSocket hibernation](https://developers.cloudflare.com/durable-objects/best-practices/websockets/) explain usage.

## Custom WebRTC services

For a separate custom signaling Worker, copy the configuration, give it a different Worker name and set `RELAY_ONLY` to false in the copy. Deploy with the copied config path and save that Worker’s HTTPS address in Settings. Never change the shared deployment to enable direct play. Custom operators should disable access logging and avoid recording request headers or encrypted messages.

## Private relay over Tailscale

Players can [apply for the contributors’ relay](../TAILSCALE.md) and read the [service terms](../TERMSOFUSEFORSIGNALING.md). The instructions below are for operators running their own relay.

On the relay laptop, run `npm ci --prefix online --omit=dev --ignore-scripts` and `node online/relay-server.mjs`. The relay listens only on `127.0.0.1:8788` and keeps rooms in memory. In a second terminal run `sudo tailscale serve --bg --set-path /relay 8788`. Grant players access to TCP 443 on the shared laptop.

In the updated `playgloss.pages.dev` client, save `wss://YOUR-LAPTOP.YOUR-TAILNET.ts.net/relay` under **Settings → Advanced Mode → Internet hosting**. Create an Internet room there and share the generated invite. Guests open the public PlayGloss invite while connected to Tailscale. If the browser asks for local network access, allow it for PlayGloss. The laptop relays game traffic without a TURN server or signaling Worker for these rooms.

When upgrading an existing relay to 0.4.1, replace the relay files and both npm manifests, run the same clean install and restart the relay after active games finish. Updating the browser alone does not update the server’s WebSocket dependency. Keep the existing HTTPS path and access rules.

## Browser and relay checks

Run `npm run test:browser -- firefox` with Node 24 and Firefox, or substitute `librewolf` or `google-chrome`. The test runs a local signaling server without public STUN and checks a real WebRTC guest join, host approval and focus change in a temporary browser profile. The shared Worker uses WebSockets. Use the separate live check above for that service. To exercise a local private relay, run `PLAYGLOSS_TEST_RELAY=ws://127.0.0.1:8788/relay node tests/test_relay.js` while it is running.

## Test locally or run your own Node server

Run these commands from the repository root in separate terminals with Node.js 24 and Python 3:

```sh
node online/server.mjs
python3 -m http.server 8000 --directory web
```

Open `http://localhost:8000/`, enable **Advanced Mode**, and save `http://localhost:8787` as the internet signaling service. Open the resulting room invite in another tab. Loopback HTTP is supported for local testing.

For a public Node deployment, run `node online/server.mjs` behind an HTTPS reverse proxy. It listens on `127.0.0.1:8787` by default. Set `HOST` and `PORT` as needed. Run one process per public URL because Node keeps the room state in memory. The proxy should forward `/v1/rooms` and its subpaths and rate-limit room creation and guest reservations.

## Protect player IP addresses with TURN

A signaling URL alone does not provide a relay. With TURN configured, 0.3.5 clients use relay-only WebRTC and skip public STUN. If the relay fails, check its credentials and reachability. Without TURN, direct WebRTC can reveal player IP addresses before lobby approval. Players can remember approval when they choose to connect and restore the warning under **Settings → Advanced Mode → Internet hosting → Show warning again**. If you already operate a TURN service such as coturn, enable its shared-secret credentials and configure:

- `PLAYGLOSS_TURN_URLS` with comma-separated TURN URLs. Include TLS over TCP when available.
- `PLAYGLOSS_TURN_SECRET` with the service’s shared secret. For your custom Worker, run `npx --yes wrangler@4 secret put PLAYGLOSS_TURN_SECRET --config path/to/custom.jsonc` and set the URLs as a Worker variable. Keep the secret out of PlayGloss settings, the repository and room links.
- `PLAYGLOSS_STUN_URLS` controls direct connections only. Set a comma-separated list to replace Google STUN, or an empty string to omit STUN.

The custom shared-secret credential format uses HMAC-SHA1 as required by [coturn’s TURN REST API](https://github.com/coturn/coturn/blob/master/README.turnserver). Both PlayGloss WebSocket relays use a separate protocol and do not issue TURN credentials.

The signaling service issues TURN credentials that last one hour. Configure the relay’s connection and bandwidth limits. The custom Worker provides signaling. TURN availability and cost depend on the relay you use. [WebRTC signaling and ICE](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Signaling_and_video_calling)

Kahoot-like, Gold Hunt, and Fish Catching internet rooms support up to 128 players. New rooms start with 30 player seats. If you operate a signaling service, redeploy the updated Worker or restart the updated Node server to handle a full room joining at once. Custom signaling reservations expire after about 90 seconds without a host poll. Shared rooms instead last for the host socket’s lifetime. Keep the host’s tab or app open while you play.