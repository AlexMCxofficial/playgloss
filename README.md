# PlayGloss

<a href="https://apps.microsoft.com/detail/9MXZB6CL66CN"><img src="https://get.microsoft.com/images/en-us%20dark.svg" alt="Get PlayGloss from Microsoft Store" height="48"></a> <a href="https://sourceforge.net/projects/playgloss/files/latest/download"><img src="https://a.fsdn.com/con/app/sf-download-button" alt="Download PlayGloss from SourceForge" height="48"></a> <a href="https://snapcraft.io/playgloss"><img src="https://snapcraft.io/en/dark/install.svg" alt="Get PlayGloss from the Snap Store" height="48"></a>

**[Apply for the free PlayGloss relay over Tailscale](TAILSCALE.md)** · [Terms of Use for Signaling](TERMSOFUSEFORSIGNALING.md)

Both hosts and guests need Tailscale access for this option. For a game without Tailscale, choose **Use defaults** in Internet hosting.

Spin the wheel and guess what a word means in English, Science, Math, Social or Geography. Race to 100 points on one screen, invite friends to an online room, or host a quiz for up to 128 players.

- Free and open source (MIT)
- PlayGloss has no ads, accounts or analytics.
- Works fully offline, on phone and desktop, in dark or light mode
- Host or join encrypted Internet rooms across networks from the website or a supported app. The native app also supports offline LAN rooms.
- Play in the browser: https://playgloss.pages.dev/ (if it does not work, please try https://alexmcxofficial.github.io/playgloss)

> [!WARNING]
> **PlayGloss versions below 0.3.5 can no longer host or join shared Internet rooms.** Both the host and guests need PlayGloss 0.3.5 or later to use the shared service.

## Download

GitHub Releases is the primary download source for PlayGloss. PlayGloss is also available on SourceForge and the Snap Store.

- **[Download from GitHub Releases](https://github.com/AlexMCxofficial/playgloss/releases)**. Choose the release asset for your platform.
- [Download from SourceForge (alternative)](https://sourceforge.net/projects/playgloss/). Open the Files tab to choose your platform, package format or an older version.
- [Get it from the Snap Store](https://snapcraft.io/playgloss) for Linux x86_64: `sudo snap install playgloss`.

PlayGloss uses rounded desktop icons and a blue PlayGloss launcher icon on Android.

The Windows, macOS, and Linux apps open in a resizable window by default. The starting size is 1120 × 630 logical pixels where space allows, with room for the title bar and desktop panels. Choose a startup mode under **Settings → General → Window mode**. Select **Windowed** to restore a resizable window after maximizing or going fullscreen. Press **F11** to switch for the current session.

In the Windows installer, select **Acknowledge** after reviewing the MIT License. **Launch PlayGloss** is checked by default, and you can opt in to a desktop shortcut on the final screen.

| Platform                          | Hardware                | Format                               | Status                                    |
| --------------------------------- | ----------------------- | ------------------------------------ | ----------------------------------------- |
| Windows 10 and 11                 | 64-bit                  | `.exe` installer                     | Tested                                    |
| Windows 10                        | 32-bit                  | `.exe` installer                     | Built, not tested on a real 32-bit PC     |
| macOS                             | Intel and Apple Silicon | `.dmg`                               | Built, not tested on a real Mac, unsigned |
| Linux | 64-bit | `.deb`, `.rpm`, `.AppImage`, browser launcher | Tested |
| Android 7.0+                      | 64-bit and 32-bit ARM   | `.apk`                               | Tested                                    |
| iPhone and iPad                   | any                     | web app (Safari, Add to Home Screen) | Works from the website                    |

Not supported: Windows 7 and 8, 32-bit Linux, Linux on ARM, Android on Intel (emulators).

Winget and F-Droid listings are not available yet. The Windows installer is unsigned and the Mac app is ad-hoc signed without notarization. Your system may ask for approval the first time.

### Install on Linux

Run the matching command from your downloads directory and replace `0.x.x` with the version in your filename. The `.deb` is for Debian and Ubuntu, and the RPM is for distributions with compatible WebKitGTK 4.1 packages.

```sh
sudo apt install ./PlayGloss_0.x.x_amd64.deb
sudo dnf install ./PlayGloss_0.x.x_amd64.rpm
```

For the AppImage, replace the filename if your download uses a different architecture suffix.

```sh
chmod +x ./PlayGloss_0.x.x_amd64.AppImage
./PlayGloss_0.x.x_amd64.AppImage
```

If the FUSE is unavailable, use `./PlayGloss_0.x.x_amd64.AppImage --appimage-extract-and-run`. The [browser launcher](linux/README.md) is available as `PlayGloss_0.x.x_linux_browser.tar.gz`.

### Install on macOS

Mount the downloaded DMG and drag PlayGloss to Applications. You can launch it with:

```sh
open /Applications/PlayGloss.app
```

If macOS flags the unidentified developer, use **System Settings → Privacy & Security → Open Anyway**. If a fresh copy from the official release still shows **“PlayGloss is damaged”**, verify the app before clearing its download quarantine. If verification fails, re-download it or report the damaged bundle. [Apple’s Gatekeeper guide](https://support.apple.com/en-us/102445)

```sh
codesign --verify --deep --strict /Applications/PlayGloss.app &&
  xattr -dr com.apple.quarantine /Applications/PlayGloss.app &&
  open /Applications/PlayGloss.app
```

## How to play

In 1 vs 1 and 2 vs 2, a random draw from 0 to 9 decides who goes first, and the play order is shown in a turn order list. Each turn the player spins the wheel, and it’ll land on a difficulty or a powerup.

- **Solo:** just you, racing to 100 points. The game tells you how many turns you took to reach 100 points. There’s no resign or draw.
- **1 vs 1:** two players, each with a card showing names, colors, scores and power-ups, and their own Offer Draw and Resign buttons.
- **2 vs 2:** two teams of two. A Team Scoreboard shows each team's combined score, and a leaderboard that shows each player's share. A draw offer is for everyone, but resigning is only for you.

| Level               | Points | Time | English words |
| ------------------- | ------ | ---- | ----- |
| Very Easy           | 1      | 15 s | 1,400 |
| Easy                | 2      | 15 s | 1,400 |
| Normal              | 3      | 20 s | 1,400 |
| Hard                | 4      | 20 s | 1,400 |
| Very Hard           | 5      | 25 s | 1,400 |
| Extremely Hard      | 8      | 25 s | 1,400 |
| Insanely Hard       | 10     | 30 s | 1,400 |
| Impossible (Almost) | 15     | 30 s | 1,400 |

- **Power-ups.** 2x and 3x multiply points for correct answers. 2x and 3x does not take effect on wrong answer though. Shield gives 50% score of the correct-answer score by default, and Free points gives 5 points immediately. Choose one earned power-up after seeing the difficulty and before seeing the word.
- **Custom power-ups.** Enable Advanced Mode in Settings, turn on Custom rules, then open **Advanced → Power-ups**. Use the slider or type a value under **Custom Multipliers** (2× to 10×) or **Custom Free Points** (1 to 50), then select Add. Free 5 can appear alongside Free 6 or be removed. All default rewards can be removed and re-added. Shield pays 50% by default and can be set from 0.01% to 100%. Set power-up colors under **Custom → Colors** with the same presets, hex, RGB, and wheel as difficulty colors.
- **Marketplace.** Open the storefront beside Settings to browse Traditional Custom Mode configurations, spectator game configurations, Settings presets and wallpaper sites. Apply a preset, save it for later with **Add as a profile**, or do both together. Better Kahoot-like, Better Gold Hunt and Fish Catching each apply to their matching game. Manage saved spectator profiles under that game’s **Advanced → Export/Import**.
- **Settings backups and profiles.** Export or import Settings JSON, or save named profiles with descriptions. Apply, overwrite, reorder and delete profiles from Settings or the Marketplace. Settings JSON uses device-local artwork references. Select missing wallpaper or profile files again after importing on another device. Use the confirmed reset to restore the active Settings defaults.
- **Custom Mode profiles.** Save and switch configurations in the Custom Mode Configurations panel. Advanced profiles can include probabilities and questions. Reset Custom Mode to restore the default Traditional rules, filters, probabilities and questions.
- **The wheel looks evenly divided, but the odds are not.** Easier levels come up far more often.
- **Names and colors:** pick any color (16 presets, a hex code, RGB sliders or a color wheel; the two sides cannot have the same or a look-alike color) and a name of up to 16 characters, with bold, italic and underline if you like. Offensive or bad names are refused with a red message.
- **Settings:** the gear at the top left opens Settings, where you can choose Light or Dark and a color scheme: PlayGloss, OLED, Yaru (Ubuntu orange), Extreme (dark red) or Custom. Under Modes, choose Default or Extreme, and switch Infinite on or off. Mode and color are separate: Extreme mode picks the Extreme color automatically, but you can still change either one. Settings stay on your device.
- **Keyboard shortcuts.** Press **Ctrl+E** to switch Extreme color on or off. In a player or team name, **Ctrl+B**, **Ctrl+I** and **Ctrl+U** toggle bold, italic and underline. On a Mac you can also use Command. If your browser reserves a shortcut, use the matching button. In the waiting lobby, open **Play Gloss Flight** and press **Space** to start or flap.
- **Reduce motion blur.** In **Settings → General**, turn this on to skip wheel spins, quiet animated effects and use still previews for moving backgrounds. Game timers still run.
- **Liquid Glass.** Under **General**, use **Clear** to adjust translucency or **Tinted** to pick a single color. Choose **Default** for solid buttons again.
- **Documentation search.** In **Settings → Documentation**, choose whether results show chapters, sub-chapters and descriptions. All three start on. These choices leave the contents list and articles alone.
- **Custom rules → Time → Custom** lets you set 1–1024 seconds for each difficulty. Profiles and configuration files keep those values.
- **Extreme mode:** level odds are flipped (Impossible comes up as often as Very Easy does in Default). Points, time per level and the Easter egg odds do not change. Every English level has its own 1,400 words (11,200 in all, packed into `web/js/words.js`), so Extreme mode uses the same list; regenerate it with the commands below if you ever want a different set.
- **Infinite mode:** no 100-point goal. Each player gets three Minecraft-style hearts; a wrong answer or time up costs a heart. See Documentation for how elimination works in solo and team games.
- **Custom rules:** turn on **Custom rules** in Solo, 1 vs 1, 2 vs 2, or the online host setup. General, Time, Colors, and Teams let you customize the game. Under **General → Custom Name Filters**, enter one word or phrase per line in any language, or import a TXT, MD, ODT, CSV, or ODS list. You can export the list in those same formats. The default includes uppercase and lowercase variants. Combine optional digit and symbol swaps, punctuation and space removal, repeated-letter matching, and Latin accent folding. The custom filter adds to the built-in filter and works with Advanced Mode on or off. Traditional and spectator configuration files save the list and matching options for their game.
- **Progress bars:** the bar above each name fills from left to right as you get closer to the goal (100 points, or the Custom target score). With Infinite it starts full and loses one share for every lost heart (a third with 3 hearts). It shows no number.
- **Fonts.** Settings → General → Fonts offers System (the default), Lato, Helvetica, Arial, Segoe UI, Compasse, Fira Code and JetBrains Mono. The size slider scales the whole app from 75% to 150%. Lato, Fira Code and JetBrains Mono ship in `web/fonts/` and work offline. The proprietary fonts use a fallback if your device does not have them installed.
- **Background:** Settings → General → Background has three types: **Scheme** (the color scheme's own background, the default), **Color** (one solid color from the color picker: presets, hex, RGB or the wheel; text and cards adapt so they stay readable) and **Image** (your own still or animated wallpaper, kept on your device). Image adds **Fit** (Cover fills the screen and crops, Contain shows the whole picture) and **Blur** (0 to 10, 0 is the default).
- **Wallpaper theme.** In Settings → General → Theme, choose **Adapt to your custom image background** to base the background and accent on the average color of your wallpaper. Animated wallpapers use their preview image. **Compress image before sampling** uses a small copy by default. Switch it off to sample every pixel. Your wallpaper stays unchanged.
- **Advanced Mode:** off by default in Settings. When it is on and Custom rules is on (Play page), an **Advanced** tab appears before Teams with:
  - **Probabilities**: the chance of each of the 8 levels and of each enabled power-up, in percent with up to two decimals. They must add up to exactly 100%, and the page always shows how much is left to give out and the most each item can still take. Extreme mode still flips the eight level chances.
  - **Enable/Disable "?"**: switches the surprise slice on or off.
  - **Questions**: English, Science, Math, Social, Geography or *Custom* (your own multiple-choice questions with 2, 3 or 4 choices, up to 1,000). Import and export them as a CSV or ODS word list (`word,meaning,wrong1,wrong2,wrong3,choices`).
  - **Advanced Custom Mode Configurations**: export or import the whole Custom setup plus the Advanced settings as one JSON file. Without Advanced Mode the same box is called **Custom Mode Configurations**. Saving a file, sharing it or copying the text all work on Windows, macOS, Linux, Android and in the browser.
  - **Export question**: before every Start game or Host a game with Custom rules, with or without Advanced Mode, PlayGloss asks "Would you like to export this configuration?". Tick "Don't show this again" to stop it (you can turn it back on in the same box).
- **Documentation navigation:** the Documentation page has tabs and sub-tabs (Getting Started, Game Modes, Settings, Online Play, Download and Install, Privacy and Legal) and a search bar. On large screens it is a sidebar with a toggle icon, and Settings → General → Documentation puts it on the left or the right. On tablets and phones it is a drawer opened with the Contents button (always on the left on phones, where the choice is greyed out).
- **App startup.** The installed app briefly shows the PlayGloss logo on launch. With the Extreme color scheme selected, it shows a dark red Extreme Color splash. Turn the splash off under **Settings → General → Startup splash screen**.
- **App icon.** Under **Settings → General → App icon**, choose from three rounded styles. Keep **Default**, set **Clear** translucency from 1% to 99%, or use the shared Presets, Hex, RGB, and Wheel picker for **Tinted**. The preference applies to the browser tab and installed startup artwork, and to the running desktop window icon or macOS Dock icon where the platform supports it. Linux and Android disable these controls. Installed web app launchers keep their packaged icons.
- **About.** Check the version and copyright at the bottom of Settings.
- **Audio.** Game and interface sounds are on at 50% by default. Use **Settings → General** to turn audio off or set its volume from 0% to 100%. LAN guests can use **Audio settings** on the join page.
- **Local player artwork:** In Solo, 1 vs 1, or 2 vs 2 setup, select **Edit artwork** next to a player. With Custom rules on, find the same button under **Teams**. Profile pictures and banners start blank and are saved per mode and player slot on this device.
- **Online profile artwork:** **Settings → Profile** imports JPG, PNG, and SVG for online play. Choose a circle or square profile picture at 128 × 128, 256 × 256, or 512 × 512. Banners use a 2:1 rectangle at 512 × 256, 1024 × 512, or 2048 × 1024. Crop circles and banners with position and zoom controls. Use the format dropdown to export either image as PNG, JPG, or SVG at its selected size. SVG embeds the saved raster image.
- **Animated artwork.** Settings and Edit artwork accept GIF, MP3, MP4, MKV and WebM. GIF works well for simple loops. Use Play preview to view motion or listen to an MP3. Playback loops over the first 15 seconds. Export the original media to preserve its format and duration. Video playback depends on the codec and the device's media engine.
- **Artwork in multiplayer:** Traditional lobbies and game cards show the profile picture and banner. Spectator rooms show artwork in the lobby, leaderboard, and podium. Full-size images stay on the device. Rooms receive smaller still or animated previews over the local network, without audio. Hosts can approve guests with their artwork hidden or hide it during play. Browser guests can import artwork directly from the join page.
- **Online modes.** The host chooses Default, Extreme or Custom and Infinite in the Host a game tab. In Traditional play the host can set the guests' color scheme to Extreme, and guests can override it with **E** or switch to Light. The lobby's Connection section helps identify open Wi-Fi, password Wi-Fi or a login-page network. For a login-page network you can note the Wi-Fi name, username (for example `ssxxxxx` at a school) and password on the host's screen. Wi-Fi names, usernames and passwords are not stored or sent by PlayGloss.
- **Guest customization.** Before joining an online game, use **B**, **I**, and **U** beside your name. In Traditional games, open **Player color** to choose your own color.
- **Winning:** when someone reaches 100, the round finishes so everyone gets the same number of turns. The higher score wins, and a tie goes to a sudden-death spin.
- **Switching pages:** open Home or Documentation and come back, and your game is still there for as long as the tab or window stays open.
- There is a very rare Easter egg. Good luck.

The full rules, the exact odds and install steps for every platform are in [`web/docs.html`](web/docs.html).

## Play Online

In the native app, use **Settings → Play Online → Allow LAN hosting** only on a trusted network. Guests opening a LAN link load the join page over HTTP. Someone who can change network traffic could change the page before the game starts.

### Free Internet Hosting Setup

1. In PlayGloss 0.3.5 or later, open **Settings**, enable **Advanced Mode** and find **Internet hosting**.
2. Select **Use defaults**, confirm the shared PlayGloss relay and click **Save**. The shared option requires no Cloudflare account or separate server.
3. Go to **Play → Online → Host a game**. Select **Internet** in the installed app, create a room and share its invite privately. Only the host needs to configure a service.

The shared relay forwards encrypted WebSocket traffic and keeps player IP addresses hidden from one another. Cloudflare can see connecting IP addresses. If the relay fails or reaches a quota, play stops without switching to direct WebRTC. If the host's room closes, create a new room and share its new invite. [Full guide in Docs](web/docs.html#online-play/signaling)

### Private Internet hosting over Tailscale

[Request free access and follow the hosting guide](TAILSCALE.md). PlayGloss Contributors operate the WebSocket relay. Everyone needs permission to reach it and must keep Tailscale connected. Only the host changes settings. Guests open the usual PlayGloss invite. If our relay computer is offline, create a new room with **Use defaults**.

### Custom Internet hosting

1. Get the HTTPS URL of a compatible PlayGloss signaling service. To deploy a separate Cloudflare Worker, copy `online/wrangler.jsonc` as `online/wrangler.custom.jsonc`, set a unique Worker name and change `RELAY_ONLY` to `false`. Run `npx --yes wrangler@4 deploy --config online/wrangler.custom.jsonc` from the repository root and use the HTTPS address it prints. You can also run `node online/server.mjs` behind an HTTPS reverse proxy. [Deployment and local testing instructions](online/README.md#custom-webrtc-services)
2. To relay WebRTC traffic, configure a separate TURN service and give the signaling server its `PLAYGLOSS_TURN_URLS` and `PLAYGLOSS_TURN_SECRET`. Keep the shared secret on the server. A signaling endpoint by itself does not relay WebRTC traffic. TURN can have its own costs or quotas. [TURN configuration](online/README.md#protect-player-ip-addresses-with-turn)
3. In **Settings → Advanced Mode → Internet hosting**, enter your service's HTTPS URL and click **Save**. Create an Internet room and test the invite from a second network. The invite tells guests which service to use.

When the service supplies TURN, PlayGloss uses relay-only WebRTC and stops if the relay fails. Without TURN, direct WebRTC can reveal public IP addresses before approval or password checks. With the warning enabled, players must choose **Share IP and connect** to proceed. Restore a dismissed warning under **Settings → Advanced Mode → Internet hosting → Show warning again**. [Privacy details](PRIVACY.md)

Share the invite link or QR code. **Online → Join a game → Upload QR Code** reads a screenshot or photo locally and rejects unrelated codes. Guests can open the link in a browser or paste it into **Play → Online → Join a game**. LAN guests need the host’s network. Internet guests can join from a different network. On Android, turn on your hotspot before creating a Same network room and have friends connect to it. Mobile carriers can block direct connections between phones. Choose **Internet** if you’re on separate networks.

The guest screen keeps the game open by leaving out the main navigation and settings gear. Guests and spectator hosts can switch between light, dark, and **E** while playing. Press **E** on a keyboard to toggle the Extreme color scheme.

### Kahoot-like hosting

Enable **Advanced Mode** and set up your chosen connection before hosting. On the Play page, open **Online → Host a game → Custom rules → Advanced → Layout**, choose **Kahoot-like**, then host. Share the invite link or QR code with at least two players. The host controls the room and spectates.

**Chat** is available in all spectator rooms. Global Chat reaches everyone in the room. In Team games, Team Chat reaches teammates and the host. Use the formatting buttons or Ctrl/Cmd+B, I or U to style a whole message. Guests can edit and delete their own messages. Hosts can do both for everyone, and mute or unmute players in the lobby or under **Manage players** during play. Use **General → Name and chat filters** to import or export terms. Both new messages and edits go through the room filter. See [Privacy](PRIVACY.md) for chat visibility and retention.

On phones, **Room settings** puts the setup tabs in one menu. The invite folds away when play starts except in Capture the Castle. Tap **Invite players and manage access** to show the QR code or lock the room. This works for all six spectator games over LAN and the Internet.

Choose **Solo** for individual scores or **Team** to play together. In **Team Settings**, pick 2–64 teams and an even room size from 2 to 128, with at least one seat per team. Select a team to change its name, formatting and color with Presets, Hex, RGB or Wheel. Players join the smallest team and keep their spot when they reconnect. The leaderboard and podium show the whole team’s score and its three highest scorers.

Spectator games start with **30 player seats**. In Advanced setup, use **Max Players** to set up to **128** for an internet room. Native LAN rooms use the host device’s memory-based limit and start with fewer seats when that limit is below 30.

- Guests in the waiting lobby can open **Play Gloss Flight** and tap or press Space to fly through green pipes. The default character is a yellow circle and the default sky is solid light blue. Your profile picture replaces the character. In **Customize flight**, use your banner, wallpaper or a local picture, set the fit and blur, and choose a pipe color or adapt it to the background. The run ends with **You Win** at 100. A failed run shows **Game Over** and awards bronze at 10–19, silver at 20–29, or gold at 30–99. The mini-game closes when the host starts the quiz. Scores and medals stay in the guest's page.
- Power-ups start off in new Kahoot-like rooms. Turn them on under **Power-Ups** to play with rewards. Everyone receives the same round reward. The first two rounds grant 2x and Shield when those rewards are present. Other rewards are drawn from the host’s configured list. Choose one before submitting an answer.
- With difficulty tiers on, one wheel spin sets each round's tier. The tier name stays hidden during play. Players draw different words until the tier needs reshuffling. Set the number of rounds and the tier probabilities in **Difficulty Tiers**.
- Turn tiers off to write or import an ordered set of up to 1,000 questions with per-question points, multipliers and answer formats. Multiple choice, tick box and matching pairs are supported.
- Customize admission, room size, previews, and timed scoring. In **Leaderboard**, choose whether to show the top five after each question and whether to display streaks. Use **Podium** to show up to three finishers at the end. The host sees the wheel and countdown while players answer, followed by aggregate results when the timer ends or everyone answers.
- Partial scoring for tick boxes and matching pairs is on by default. Correct tick-box selections earn a share, with incorrect selections offsetting them. Each correct match earns a share. Turn partial scoring off in Answer Format to award points only for a fully correct answer. Only fully correct answers build streaks. Export/Import saves the spectator settings, wheel settings and custom questions together.

### Capture the Castle

Choose **Kahoot-like → Capture the Castle**. Customize two teams in **Team Settings**. In **Map Settings**, place one castle per team on separate hexes before hosting. The host sees the live map alongside the room invite.

Answer three questions correctly in a row, wait three seconds, then select **Continue** to claim a neighboring hex. A wrong answer resets your streak and starts a three-second cooldown. You can take enemy hexes. Capturing the opposing castle wins immediately. Otherwise, the team holding more hexes when time runs out wins. Equal territory is a draw. Optional penalties affect personal points only.

### Gold Hunt, Fish Catching and Terminal Hack

Choose **Blooket-like** in the host’s **Advanced → Layout** settings, then choose **Gold Hunt**, **Fish Catching** or **Terminal Hack**. Each game has a separate configuration. Set the duration, customize reward odds under **Chest Loot**, **Fishing Loot** or **Crypto Loot**, and watch the live leaderboard. Set the odds of each question tier under **Difficulty Tiers**. All three modes use answer points to break ties and support custom questions, Gloss Flight in the lobby, and an optional podium.

- **Gold Hunt.** Answer correctly to choose one of three chests. The result reveals all three rewards and highlights your pick. Resolve any take or swap, then tap anywhere or use **Continue**. Chests can award or multiply gold, take or swap gold with another player, or feed the Dragon’s Treasure. The treasure pays out the accumulated gold lost to the dragon.
- **Fish Catching.** Watch the fish swim under white ripples, then tap anywhere or use **Cast line**. When you see **Hooked!**, tap anywhere or use **Reel in**. Answer correctly to reveal the catch’s own artwork. Unlock better lures by making catches. A Fishing Frenzy doubles catch weight for 12 seconds. The host can enable drifting jellyfish distractions.
- **Terminal Hack.** Choose one of three generated game passwords. Answer correctly to open a packet. If you draw a hack, choose a player with crypto and guess their password once. A match transfers 10–50% of their balance, rounded up. A miss transfers nothing. Hosts can turn distractions off or adjust each effect’s odds in **Distractions**.
- **Answering.** Tap a multiple-choice tile to submit it. Answer feedback uses green for correct answers and red for incorrect selections. After a wrong answer, wait three seconds, then tap anywhere or use **Continue**. All three games play without power-ups.

### Room access and wrong answers

The invite panel at the top of the host screen has a large square QR code and a copyable link. It scrolls with the page so you can reach the lobby and guest controls below. Late joining starts on, and hosts can turn it off or lock and reopen the room. Set an optional password before hosting. The host can reveal or copy it on the invite panel. Traditional late guests can take an available seat or wait for the host to open one under **Manage room seats**. In Kahoot-like games, late guests can answer from the next round.

Enable the wrong-answer penalty during any local or online setup and choose a deduction from 1 to 50. The default is 2 when enabled. The deduction uses the mode’s scoring unit and is applied to submitted wrong answers.

## Known limits

- The built-in offensive-name check is basic and focused on English. Custom Name Filters add terms from other languages. Hosts moderate player artwork.
- Wrong answers are chosen automatically from other words' meanings, so a few may be accidentally right or oddly worded. Report any you find.
- Each vocabulary entry teaches one meaning. Generated subjects and difficulty rankings are approximate.
- Memory use differs a lot between systems because the apps use each system's own web engine. I have not measured it properly yet.
- In-app QR scanning requires a browser or web view with a built-in QR reader. You can open or paste the full invite on any supported runtime.
- Android can host Traditional and all six spectator games over LAN. Shared Internet rooms require WebSocket support. Custom Internet services require WebRTC.

## Run it locally

Run this command from the extracted source folder.

```powershell
python -m http.server
```

Open [http://localhost:8000/](http://localhost:8000/). The source-folder page opens the game at `/web/`. You can also serve `web` directly with `python -m http.server --directory web` when you want the game at the server root.

## Build the apps

The apps are made with [Tauri 2](https://tauri.app/) and live in their own folder, `native/`. You can serve `web/` directly. The native build uses esbuild to minify the game scripts and CSS in `native/dist/` and omits website-only assets. To build the website as deployed by GitHub Pages, run `node build-web.mjs --website` in `native/` after `npm ci`. The output goes to `native/site/`.

    cd native
    npm ci
    npx tauri dev            # opens the app window
    npx tauri build          # builds installers for your own system

Run the game's tests and the release-version check from the project folder:

    npm test
    npm run check-version

Install Rust and the prerequisites for your system before building. See the [desktop build commands](native/README.md). GitHub Actions builds the installers for every platform (manual runs only):

- **Build desktop apps:** Windows 64-bit `.exe`, macOS `.dmg`, Linux `.deb`, `.rpm`, `.AppImage` and the browser launcher archive
- **Build Windows 32-bit app:** the 32-bit `.exe`
- **Build Android APK:** the signed `.apk` (needs signing secrets in the repository settings)
- **Deploy website:** publishes `web/` to GitHub Pages whenever it changes

For local Android builds, install the same SDK and NDK versions as the Android workflow. From `native/`, after `npx tauri android init`, apply the release settings and copy the launcher resources before building:

    python3 ../tools/configure-android.py
    cp -R src-tauri/icons/android/. src-tauri/gen/android/app/src/main/res/
    npx tauri android build --apk

The release configuration compiles against and targets SDK 36. This keeps LAN access available on Android 17 with the existing network permission.

### Memory use

The app window is the system web view (WebView2 on Windows, WebKitGTK on Linux, WKWebView on macOS, Android System WebView). Most of the memory an app like this uses belongs to that browser engine, not to the game. PlayGloss limits memory use in the following ways:

- **Windows:** WebView2 starts with the browser features PlayGloss never uses turned off (`additionalBrowserArgs` in `native/src-tauri/tauri.conf.json`): no back/forward page cache, no spare pre-started renderer, a single renderer process, no translation, background networking, sync, extensions or media casting, and V8 tuned for size. While the window is minimized, WebView2 is asked to keep as little memory as it can; restoring the window brings it back to normal (`native/src-tauri/src/memory.rs`). Online play keeps working while minimized.
- **Linux:** The native app uses WebKitGTK’s document-viewer cache model. The browser launcher reuses your default browser and avoids starting a separate WebKitGTK instance. Its incremental memory use depends on the browser and open tabs.
- **All platforms:** the app no longer loads the website's service worker or manifest, background videos and animated profile media pause while the window is hidden, and the sound engine releases the audio device while the window is hidden.

## Project layout

    web/                 the game and website (everything you need to host it)
      play.html          the game page
      docs.html          rules and install help
      settings.html      theme and color scheme
      sw.js, manifest.json   offline web app support
      js/core/           wheel odds and rendering, game rules and name filtering
      js/ui.js           game screen, timer, and saves
      js/color.js        color picker (presets, hex, RGB, wheel)
      js/theme.js, js/settings.js   theme, color scheme, fonts and background
      js/profile.js       local seat artwork, online profiles and LAN previews
      js/online/quiz-flight.js   guest waiting-lobby mini-game
      js/advanced.js     Advanced Mode (odds, "?" switch, own questions)
      js/transfer.js     saving, copying and loading configuration and word list files
      fonts/             Lato, Fira Code and JetBrains Mono (SIL OFL, see CREDITS.md)
      js/words.js        generated questions
    native/              the desktop and Android apps
      package.json       Tauri command-line tools and build scripts for the apps
      build-web.mjs      prepares the native frontend or the GitHub Pages site
      src-tauri/         Tauri app configuration and native code (LAN server, guest client, memory settings)
    online/              shared WebSocket relay and custom signaling
    linux/               user-level browser launcher
    tools/build_words.py builds the word list (1,400 words per level) from WordNet
    tools/run-tests.js   runs every test in tests/ (npm test)
    tools/check-release-version.js   checks that every version number and the Android store changelog match
    fastlane/            store text and screenshots for F-Droid
    .github/workflows/   the build and publishing workflows

## Subject vocabulary

Choose **Custom rules → Advanced → Questions** in Traditional games or **Difficulty Tiers → Vocabulary** in Kahoot-like and Blooket-like rooms. English remains the default. Science, Math, Social (social studies) and Geography each have 1,400 terms. From Very Easy through Impossible, the counts are 500, 300, 200, 150, 100, 75, 50 and 25.

To regenerate the four compressed banks in `web/js/subjects.js`, unpack the npm package `wordnet-db@3.1.14` and run `python3 tools/build_subjects.py path/to/package/dict`. The generator selects topic-related senses from WordNet 3.1 and estimates difficulty from word frequency, term length, definition length and topic relevance.

## Generate the WordNet word lists (Windows PowerShell)

From the project folder (the one containing `tools/` and `web/`), run these commands. Python 3 must be installed and available as `py`.

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
py -m pip install nltk wordfreq better-profanity
py -m nltk.downloader wordnet
py -c "from wordfreq import top_n_list; from pathlib import Path; Path('freq.txt').write_text('\n'.join(top_n_list('en', 150000)), encoding='utf-8')"
py tools/build_words.py --freq freq.txt
py tools/pack_words.py
```

This makes `tools/data/words.json` (1,400 words for each of the 8 levels), plus a review sheet in `tools/`. `pack_words.py` packs it into `web/js/words.js`. Check the review sheet before releasing. Both modes use the same words. The review sheets and legacy Extreme list are archived in `tools/word-reviews.zip`. Extract it under `tools/` to restore the original paths. If PowerShell blocks the activate line, open a fresh PowerShell and run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` first, then activate the environment.

For Mac/Linux use `python3 -m venv .venv`, `source .venv/bin/activate`, and replace `py` with `python3`.

`freq.txt` is only a local build-time ranking file; it is not included in the game. The game word meanings come from Princeton WordNet. `wordfreq` data is CC BY-SA; see `CREDITS.md` for the project's licensing notes.

## How this project was made

PlayGloss is maintained by PlayGloss Contributors, the team that decides which features to build. The project uses AI assistance, including Claude by Anthropic and Codex by OpenAI.

- **PlayGloss Contributors** maintain the rules, odds, game modes, and design, and handle testing, builds, and releases.
- **Claude** helped write the game logic, interface, offline web app files, Tauri setup, word-list script, GitHub Actions workflows, documentation, and store text. **Codex** helped implement versions 0.2.6, 0.2.7, 0.3.0, 0.3.4 and 0.3.6.
- The word meanings come from Princeton WordNet. The project supplied the app icon and Easter egg screen design.

Everything is open source under the MIT License, so you can read all of it. If you contribute, please say so in your pull request if you used an AI tool.

See the [contribution guide](CONTRIBUTING.md) for reporting bugs, running PlayGloss locally, and submitting pull requests. See the [Code of Conduct](CODE_OF_CONDUCT.md) for expectations in project spaces and online rooms.

## Privacy

PlayGloss has no analytics, accounts or advertising. The privacy policy explains what online services and room participants can see. [Privacy policy](PRIVACY.md)

## License and credits

PlayGloss is released under the MIT License (see `LICENSE`). Third-party material, including Princeton WordNet, is listed in `CREDITS.md` with its license.
