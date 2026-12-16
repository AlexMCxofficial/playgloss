# Privacy

PlayGloss has no ads, accounts or analytics. Online play uses the network services described below.

- No analytics, cookies, ads or trackers.
- No accounts. Offline games make no network requests.
- Settings, Custom Mode power-up rules, custom questions and named profiles are stored on your device. Wallpapers, full-size profile artwork, banners and source media stay in your local browser or app storage. PlayGloss reads and plays this media locally.
- Settings exports contain preferences and references to local artwork. Export the original artwork separately to move it to another device. Configuration and profile files you choose to share may include your rules, names, filters, descriptions or questions.
- The Marketplace opens external wallpaper sites only when you select a link. Each site handles visits under its own privacy policy.
- If you install the website as a web app, your browser also keeps a copy of the game's own files so it works offline. Nothing about you is stored in it.
- PlayGloss keeps your app icon and signaling warning preferences on your device. The installed app also keeps your startup splash screen and desktop window mode preferences on your device.
- Offline scores, power-ups and answers exist only while the page is open. Online games exchange game state with the people in your room. Team results show team totals and the names and scores of up to three contributors per team.
- Local player-slot artwork stays on the device. Use Edit artwork in the local game setup to export or remove it.
- Custom rules and Custom Mode profiles stay on your device. When you host, guests receive the rules needed for the game. Name filters and full question lists stay with the host. Guests receive the questions assigned to them in the current round.
- The optional Wi-Fi name, username and password in the lobby's Login page helper only exist on the host's screen while the lobby is open. They are not saved, not sent to guests and not part of any link or QR code.
- When a host chooses the Extreme color for guests, the guest's page shows that look for the length of the game. It is never saved on the guest's device.

## Online play

Hosting starts when you choose **Online → Host a game** after enabling LAN hosting or setting up an internet service in Advanced Mode. The room closes when the host stops or leaves. Guests can join with an invite link or QR code.

- **Same network rooms** use the native app’s LAN server. The invite contains the host’s private, link-local or carrier-shared IPv4 address and port. The app’s LAN client or the host’s local join page connects guests to the host.
- **Internet rooms** use the host’s configured signaling service. This can be the shared PlayGloss service or a service the host specifies. It sees connecting IP addresses, a random room ID, and encrypted offers and answers. The Node server keeps that negotiation state temporarily in memory. The Cloudflare Worker uses temporary records in Durable Object storage and expires them after hosting stops. The service operator or its hosting provider may keep routine connection logs.
- **Relayed connections.** When the service supplies TURN, PlayGloss 0.3.4 uses only the relay. Other players see a relay address. The relay operator sees your IP and forwards encrypted traffic. If that route fails, PlayGloss stops the connection.
- **Direct connections.** The shared PlayGloss service has no TURN relay in 0.3.4. Without TURN, PlayGloss asks each person before starting WebRTC. If you select **Do not show this again** and continue, consent is saved on this device for that signaling service and for the role you used, host or guest. Choosing **Share IP and connect** can reveal your IP to the other side, even before lobby approval or password checks. A host accepts this for everyone who connects to that room. STUN servers also see your IP. The bundled service defaults to Google STUN for direct connections. Choose **Cancel** to decline. The signaling service has already received the initial request at this point.
- **Scanning a QR code** uses your camera only after you press the button and only while the preview is open. The picture is read on your device by the browser's or system's own QR reader. It is never saved, recorded or sent anywhere, and the camera is switched off when you scan, cancel or leave. The scanner passes the link to the join page on the same device.
- **Paste link** reads your clipboard only when you press it, once, and keeps nothing.
- The lobby's **Connection** box only helps guests get onto the same Wi-Fi. The Wi-Fi name and password you may type there stay on that screen (and in the optional Wi-Fi QR code drawn on it). They are never saved, never sent to guests by PlayGloss and are not part of the join link; they are gone when you stop hosting.
- The host's mode choice (Default or Extreme, Infinite on or off) is sent to guests so everybody plays by the same rules. It contains nothing about you.
- Game messages are encrypted with the secret in the link. The host's server and the join client only pass them along and never read them.
- The secret part of the invite (after the `#`) is read locally by the app or browser. Share the invite only with people you want to join.
- The host checks guest names with the built-in filter and any Custom Name Filters active for the room.
- The room receives your chosen name formatting and, in Traditional games, any custom player color. The host and guests see these choices during the session.
- When you join or host, smaller still pictures or sampled animation previews travel with the encrypted game messages, without audio. They are visible to the host and participating devices while allowed by the host. PlayGloss keeps received previews in memory during the session. The full-size artwork remains on the device where it was imported.
- Traditional room hosts approve every guest who asks to join and can remove guests at any time.
- After a Traditional game, "New game" returns to the lobby with the same guests still connected.
- In a spectator room, guest approval defaults to on, and the host can switch it off. The link contains a random room key in its fragment. The join handshake sets up an encrypted channel per guest. A temporary rejoin token stays in that guest's session storage and travels only inside that channel. The host’s setup and question set may also be saved in a local Custom Mode profile or an exported configuration. Players receive their own question for each round, the lobby roster, and the results the host chooses to show. The room remains open through the final results until the host closes it.
- Gloss Flight runs on the guest's device during a spectator waiting lobby and renders the guest’s selected picture and banner locally when available. Runs, scores and medals stay in page memory and are discarded when the guest leaves the lobby.
- An optional room password goes to the host over the guest’s encrypted session channel. The QR code, invite link and exported configurations omit the password. The app or browser passes the password to the spectator host page through temporary session storage and clears that value when the room opens.

The website and download host have their own privacy policy.

[GitHub General Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement)