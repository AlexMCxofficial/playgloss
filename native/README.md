# PlayGloss native apps

This folder holds everything that is only needed for the desktop (Windows, macOS, Linux) and Android apps. The game
itself is the shared `../web` folder, which is also the website.

    native/
      package.json        Tauri command-line tools (npm) and the build scripts
      package-lock.json
      build-web.mjs       builds dist/ from ../web for the apps (run automatically before tauri dev and tauri build)
      dist/               generated, not committed
      src-tauri/          Tauri configuration, icons, installer hooks and the Rust code
        src/lan.rs        LAN relay server for hosting online games
        src/guest.rs      joins a LAN game from inside the app
        src/quiz.rs       room size limit for Kahoot-like hosting
        src/memory.rs     keeps the web view's memory use low

## Build

    cd native
    npm install
    npx tauri dev
    npx tauri build

You need Rust and the [Tauri prerequisites](https://tauri.app/start/prerequisites/) for your system. GitHub Actions
builds every installer from this folder (see `../.github/workflows`).

## Why a separate folder

The website needs a service worker and a web app manifest so it can be installed and used offline. The apps already
contain every file, so `build-web.mjs` leaves those out (and the tags that load them) and the web view never fetches or
parses them. The web view itself is tuned for low memory in `src-tauri/tauri.conf.json` (`additionalBrowserArgs`, used
by WebView2 on Windows) and in `src-tauri/src/memory.rs`. The main README explains each setting under "Memory use".
