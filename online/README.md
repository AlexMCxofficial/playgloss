# Set up PlayGloss internet hosting

Enable **Advanced Mode** and save the shared PlayGloss signaling URL or your own HTTPS URL to host internet rooms. Guests only need the invite link or QR code. The native app can host on the same network using its LAN relay.

## Shared PlayGloss service

In **Settings → Advanced Mode → Internet hosting**, choose **Use defaults**, confirm, then select **Save**. The shared PlayGloss service has no TURN relay in 0.3.4. Hosts and guests must choose **Share IP and connect** to play directly unless they previously saved consent for that service and role. The other side could see your public IP address before lobby approval. Choose **Cancel** to decline. The shared service may also be unavailable if it reaches its usage limits.

## Free HTTPS URL with Cloudflare Workers

Cloudflare Workers Free can run the included signaling service on a stable `workers.dev` URL. You need a free Cloudflare account, a terminal with Node.js 24 and npm, and the PlayGloss source folder. The free plan requires no credit card or purchased domain. The endpoint is available on demand within free quotas, so you can close your terminal after deploying. [Cloudflare Free plan](https://www.cloudflare.com/plans/developer-platform/) · [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)

1. Sign in to [Cloudflare](https://dash.cloudflare.com/sign-up). Keep the account on **Workers Free**.
2. Open a terminal in the PlayGloss source folder. Check that `online/wrangler.jsonc` is present, then run:

   ```sh
   npx --yes wrangler@4 login
   npx --yes wrangler@4 deploy --config online/wrangler.jsonc
   ```

   Approve the browser sign-in. If prompted to register a free `workers.dev` subdomain, choose a name and rerun the deploy command if needed. [Cloudflare command-line setup](https://developers.cloudflare.com/workers/get-started/guide/) · [Subdomain setup](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)

3. Copy the base HTTPS URL that Wrangler prints. It looks like `https://playgloss-signaling.your-name.workers.dev`. Open it in a browser. A successful setup responds with:

   ```json
   {"service":"PlayGloss signaling","status":"ok"}
   ```

4. In PlayGloss, turn on **Settings → Advanced Mode**. Under **Internet hosting**, paste that same URL into **Internet signaling service** and click **Save**.
5. Choose **Play → Online → Host a game**. In the native app select **Internet**. Send the room invite to a friend on a different network. Approve them, play a round, and close the room.

The Worker exchanges encrypted offers and answers. SQLite-backed Durable Objects keep room and negotiation records across idle periods and clear expired rooms. An open room uses signaling requests while its host waits for guests. Close the room when you finish to stay within the daily free quota. [Durable Objects pricing and limits](https://developers.cloudflare.com/durable-objects/platform/pricing/)

## Test locally or run your own Node server

Run these commands from the repository root in separate terminals with Node.js 24 and Python 3:

```sh
node online/server.mjs
python3 -m http.server 8000 --directory web
```

Open `http://localhost:8000/`, enable **Advanced Mode**, and save `http://localhost:8787` as the internet signaling service. Open the resulting room invite in another tab. Loopback HTTP is supported for local testing.

For a public Node deployment, run `node online/server.mjs` behind an HTTPS reverse proxy. It listens on `127.0.0.1:8787` by default. Set `HOST` and `PORT` as needed. Run one process per public URL because Node keeps the room state in memory. The proxy should forward `/v1/rooms` and its subpaths and rate-limit room creation and guest reservations.

## Protect player IP addresses with TURN

A signaling URL alone does not provide a relay. With TURN configured, 0.3.4 clients use relay-only WebRTC and skip public STUN. If the relay fails, check its credentials and reachability. Without TURN, hosts and guests must explicitly accept a direct connection that could reveal their IP addresses before lobby approval. If you already operate a TURN service such as coturn, enable its shared-secret credentials and configure:

- `PLAYGLOSS_TURN_URLS` with comma-separated TURN URLs. Include TLS over TCP when available.
- `PLAYGLOSS_TURN_SECRET` with the service’s shared secret. For Cloudflare, run `npx --yes wrangler@4 secret put PLAYGLOSS_TURN_SECRET --config online/wrangler.jsonc` and set the URLs as a Worker variable. Keep the secret out of PlayGloss settings, the repository and room links.
- `PLAYGLOSS_STUN_URLS` controls direct connections only. Set a comma-separated list to replace Google STUN, or an empty string to omit STUN.

The signaling service issues TURN credentials that last one hour. Configure the relay’s connection and bandwidth limits. The Cloudflare Worker provides signaling. TURN availability and cost depend on the relay you use. [WebRTC signaling and ICE](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Signaling_and_video_calling)

Kahoot-like, Gold Hunt, and Fish Catching internet rooms support up to 128 players. New rooms start with 30 player seats. If you operate a signaling service, redeploy the updated Worker or restart the updated Node server to handle a full room joining at once. A room expires after about 90 seconds without a host poll. Keep the host’s tab or app open while you play.
