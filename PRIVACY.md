# Privacy

PlayGloss collects nothing.

- No analytics, cookies, ads or trackers.
- No accounts. Offline games make no network requests.
- Settings, Custom Mode power-up rules, custom questions and named profiles are stored on your device. Wallpapers, full-size profile artwork, banners and source media stay in your local browser or app storage. PlayGloss reads and plays this media locally.
- Settings exports contain preferences and references to local artwork. Export the original artwork separately to move it to another device. Configuration and profile files you choose to share may include your rules, names, filters, descriptions or questions.
- The Marketplace opens external wallpaper sites only when you select a link. Each site handles visits under its own privacy policy.
- If you install the website as a web app, your browser also keeps a copy of the game's own files so it works offline. Nothing about you is stored in it.
- The installed PlayGloss app keeps your startup splash screen and desktop window mode preferences on your device.
- Offline scores, power-ups and answers exist only while the page is open. Online games exchange the game state with the players on your network.
- Local player-slot artwork stays on the device. Use Edit artwork in the local game setup to export or remove it.
- Custom rules and Custom Mode profiles stay on your device. When you host, guests receive the rules needed to play over your local network. Name filters and full question lists stay with the host. Guests receive the questions assigned to them in the current round.
- The optional Wi-Fi name, username and password in the lobby's Login page helper only exist on the host's screen while the lobby is open. They are not saved, not sent to guests and not part of any link or QR code.
- When a host chooses the Extreme color for guests, the guest's page shows that look for the length of the game. It is never saved on the guest's device.

## Online play on the same network

The Play page has an **Online** option to host or join a game. Hosting never runs unless you turn it on, and everything only uses your own local network:

- The **Settings** switch "Play Online" only unlocks the feature; it is off by default and nothing listens on the network while it is off.
- The small network server starts only when you choose **Online**, then press **"Host a game"** on the Play page, and stops when you press Stop, leave the page, close the app, or the game ends.
- It runs on your own Wi-Fi or LAN only. Guests join with **Online > Join a game** (paste the link or scan the QR code), or by opening the link in any browser, on the same network. Nothing goes over the internet.
- **Joining** needs no switch and opens no port. It only connects to the address in the link you give it, and only if that address is on a private network (such as 192.168.x.x or 10.x.x.x); a link to anything else is refused. In the app, a small built-in client does the connecting; on the website, the link opens the host's own join page.
- **Scanning a QR code** uses your camera only after you press the button and only while the preview is open. The picture is read on your device by the browser's or system's own QR reader. It is never saved, recorded or sent anywhere, and the camera is switched off when you scan, cancel or leave. Your link is never sent to PlayGloss or anyone else.
- **Paste link** reads your clipboard only when you press it, once, and keeps nothing.
- The lobby's **Connection** box only helps guests get onto the same Wi-Fi. The Wi-Fi name and password you may type there stay on that screen (and in the optional Wi-Fi QR code drawn on it). They are never saved, never sent to guests by PlayGloss and are not part of the join link; they are gone when you stop hosting.
- The host's mode choice (Default or Extreme, Infinite on or off) is sent to guests so everybody plays by the same rules. It contains nothing about you.
- Game messages are encrypted with the secret in the link. The host's server and the join client only pass them along and never read them.
- The secret part of the join link (after the `#`) never leaves your browser. It travels only by the link or QR code you share yourself.
- The host checks guest names with the built-in filter and any Custom Name Filters active for the room.
- The room receives your chosen name formatting and, in Traditional games, any custom player color. The host and guests see these choices during the session.
- When you join or host on your local network, smaller still pictures or sampled animation previews travel with the game, without audio. They are visible to the host and participating devices while allowed by the host. PlayGloss keeps received previews in memory during the session. The full-size artwork remains on the device where it was imported.
- Traditional room hosts approve every guest who asks to join and can remove guests at any time.
- After a Traditional game, "New game" returns to the lobby with the same guests still connected.
- In a spectator room, guest approval defaults to on, and the host can switch it off. The link contains a random room key in its fragment. The join handshake sets up an encrypted channel per guest. A temporary rejoin token stays in that guest's session storage and travels only inside that channel. The host’s setup and question set may also be saved in a local Custom Mode profile or an exported configuration. Players receive their own question for each round, the lobby roster, and the results the host chooses to show. The room remains open through the final results until the host closes it.
- Gloss Flight runs on the guest's device during a spectator waiting lobby and renders the guest’s selected picture and banner locally when available. Runs, scores and medals stay in page memory and are discarded when the guest leaves the lobby.
- An optional room password goes to the host over the guest’s encrypted session channel. The QR code, invite link and exported configurations omit the password. The desktop app passes the password to the spectator host page through temporary session storage and clears that value when the room opens.
- Your IP address and any data on your local network are never sent to PlayGloss, to GitHub, or anywhere else.

Where you get the game from may keep its own standard server logs (for example your IP address) or collect its own data. That is outside the game's code:

- GitHub: https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement
- Our website host: GitHub, already linked above
