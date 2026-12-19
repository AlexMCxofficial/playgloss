# PlayGloss native apps

This folder holds everything that is only needed for the desktop (Windows, macOS, Linux) and Android apps. The game
itself is the shared `../web` folder, which is also the website.

Download prebuilt installers from [GitHub Releases](https://github.com/AlexMCxofficial/playgloss/releases) (recommended). [SourceForge](https://sourceforge.net/projects/playgloss/) is also available as an alternative download source.

    native/
      package.json        Tauri command-line tools (npm) and the build scripts
      package-lock.json
      build-web.mjs       builds dist/ from ../web for the apps (run automatically before tauri dev and tauri build)
      dist/               generated, not committed
      src-tauri/          Tauri configuration, icons, installer hooks and the Rust code
        src/lan.rs        LAN relay server for hosting online games
        src/guest.rs      joins a LAN game from inside the app
        src/quiz.rs       memory-based room size limit for desktop and Android LAN hosts
        src/memory.rs     keeps the web view's memory use low

## Build

From the repository root on Debian or Ubuntu:

```sh
sudo apt update
sudo apt install build-essential curl wget file libwebkit2gtk-4.1-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev patchelf rpm
cd native
npm ci
npx tauri dev
npx tauri build --bundles deb,rpm,appimage
```

On macOS, install the command-line developer tools and both Rust targets for the universal DMG:

```sh
xcode-select --install
rustup target add aarch64-apple-darwin x86_64-apple-darwin
cd native
npm ci
npx tauri dev
npx tauri build --bundles dmg --target universal-apple-darwin
```

Install Rust, Node.js and your system’s [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) first. GitHub Actions builds the release packages and renames the x86_64 RPM to the release’s `PlayGloss_0.x.x_amd64.rpm` format. See [installation commands](../README.md#install-on-linux) and the [Linux browser launcher](../linux/README.md).

To host internet rooms, turn on Advanced Mode and save your own signaling URL or use **Use defaults** to fill the shared PlayGloss URL before saving. The shared service is subject to usage limits. LAN rooms use the native relay. [Internet signaling setup](../online/README.md)

On desktop, Tauri opens a resizable window at 1120 × 630 logical pixels where space allows. PlayGloss can shrink it to fit the monitor’s work area, allowing for the frame and desktop panels. Linux Wayland desktops match the window to the packaged `PlayGloss.desktop` entry to show its icon. The user’s startup mode is set under **Settings → General → Window mode**, and **F11** switches modes for the current session.

## Why a separate folder

The website needs a service worker and a web app manifest so it can be installed and used offline. The apps already
contain every file, so `build-web.mjs` leaves those out (and the tags that load them) and the web view never fetches or
parses them. The web view itself is tuned for low memory in `src-tauri/tauri.conf.json` (`additionalBrowserArgs`, used
by WebView2 on Windows) and in `src-tauri/src/memory.rs`. The main README explains each setting under "Memory use".
