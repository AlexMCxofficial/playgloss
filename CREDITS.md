# Credits

PlayGloss itself, including the code and graphics for Gloss Flight, is MIT licensed (see `LICENSE`). Everything below is third-party and keeps its own license.

## Shipped with the game

### Word meanings: Princeton WordNet 3.0

The questions in `web/js/words.js` are generated from WordNet (words and their definitions).
WordNet is not MIT licensed; its notice must stay with every copy that includes it:

> WordNet Release 3.0
>
> This software and database is being provided to you, the LICENSEE, by Princeton University under the following license. By obtaining, using and/or copying this software and database, you agree that you have read, understood, and will comply with these terms and conditions.
>
> Permission to use, copy, modify and distribute this software and database and its documentation for any purpose and without fee or royalty is hereby granted, provided that you agree to comply with the following copyright notice and statements, including the disclaimer, and that the same appear on ALL copies of the software, database and documentation, including modifications that you make for internal use or for distribution.
>
> WordNet 3.0 Copyright 2006 by Princeton University. All rights reserved.
>
> THIS SOFTWARE AND DATABASE IS PROVIDED "AS IS" AND PRINCETON UNIVERSITY MAKES NO REPRESENTATIONS OR WARRANTIES, EXPRESS OR IMPLIED. BY WAY OF EXAMPLE, BUT NOT LIMITATION, PRINCETON UNIVERSITY MAKES NO REPRESENTATIONS OR WARRANTIES OF MERCHANTABILITY OR FITNESS FOR ANY PARTICULAR PURPOSE OR THAT THE USE OF THE LICENSED SOFTWARE, DATABASE OR DOCUMENTATION WILL NOT INFRINGE ANY THIRD PARTY PATENTS, COPYRIGHTS, TRADEMARKS OR OTHER RIGHTS.
>
> The name of Princeton University or Princeton may not be used in advertising or publicity pertaining to distribution of the software and/or database. Title to copyright in this software, database and any associated documentation shall at all times remain with Princeton University and LICENSEE agrees to preserve same.

Source: https://wordnet.princeton.edu/

To cite WordNet:

- Miller, G. A. (1995). WordNet: A Lexical Database for English. *Communications of the ACM*, 38(11), 39-41.
- Fellbaum, C. (Ed.). (1998). *WordNet: An Electronic Lexical Database*. Cambridge, MA: MIT Press.

### Fonts (SIL Open Font License 1.1)

Lato, Fira Code and JetBrains Mono ship as Latin web fonts in `web/fonts/`. Lato's Regular, Bold and Black weights come from `@fontsource/lato`. The variable monospace fonts come from `@fontsource-variable/fira-code` and `@fontsource-variable/jetbrains-mono`.

- Lato, Copyright 2010–2011 tyPoland Łukasz Dziedzic ([Lato font source](https://github.com/latofonts/lato-source))
- Fira Code, Copyright 2014-2020 The Fira Code Project Authors (https://github.com/tonsky/FiraCode)
- JetBrains Mono, Copyright 2020 The JetBrains Mono Project Authors (https://github.com/JetBrains/JetBrainsMono)

The font licenses are in `web/fonts/LATO-OFL.txt`, `web/fonts/FIRA-CODE-OFL.txt` and `web/fonts/JETBRAINS-MONO-OFL.txt`. PlayGloss uses Helvetica, Arial, Segoe UI and Compasse (by Dharma Type) when they are installed on your device.

## Inside the apps only (Windows, macOS, Linux and Android; not the website)

### Tauri 2 (MIT or Apache 2.0)

The apps are built with [Tauri](https://tauri.app/), including its window and web view libraries (`tao` and `wry`) and the other Rust libraries it uses. They are compiled into the app. Each keeps its own license, mostly MIT and Apache 2.0. The full list with versions is in `native/src-tauri/Cargo.lock`.

The Android app also uses the Rust project's `libc` bindings (MIT or Apache 2.0) to find its local network address.

### Web engines (provided by your system, not shipped by PlayGloss)

- Microsoft Edge WebView2 on Windows. The Windows installer can download it from Microsoft if it is missing.
- WebKit on macOS, and WebKitGTK on Linux (LGPL).
- Android System WebView on Android.
- The Linux browser launcher opens the browser you already have installed.

## Build tools only (not shipped with the game)

- Tauri CLI, `@tauri-apps/cli` (MIT or Apache 2.0), and the Rust toolchain (MIT or Apache 2.0): build the apps
- GitHub Actions: builds the apps and publishes the website on GitHub Pages
- NLTK (Apache 2.0): reads WordNet in `tools/build_words.py`
- better-profanity (MIT): filters offensive words in `tools/build_words.py`
- wordfreq (code Apache 2.0, data CC BY-SA 4.0): ranked words by how common they are in `tools/build_words.py`. Only the ordering was used; none of its data is shipped.

## Design inspiration (no code or files included)

- Gold Hunt and Fish Catching are PlayGloss games inspired by Blooket’s Gold Quest and Fishing Frenzy. [Gold Quest guide](https://help.blooket.com/hc/en-us/articles/42100784373655-Game-Overview-Gold-Quest), [Fishing Frenzy guide](https://help.blooket.com/hc/en-us/articles/42439256581655-Game-Overview-Fishing-Frenzy)

- PlayGloss’s fish and treasure chest illustrations were generated with OpenAI ImageGen and are bundled with the game.

- Yaru, Ubuntu's default theme (https://github.com/ubuntu/yaru): the Yaru color scheme in Settings borrows its look, Ubuntu orange (`#E95420`) with warm grays. No Yaru files are used. Ubuntu and Yaru belong to Canonical, and PlayGloss is not affiliated with or endorsed by Canonical.

## Shipped with the game (online play only)

The in-app join client (`native/src-tauri/src/guest.rs`), the join link reader (`web/js/online/link.js`) and the in-app QR scanning are original PlayGloss code under the MIT License. QR scanning uses the `BarcodeDetector` that a browser or system already provides; no scanning library is included, so there is nothing extra to credit or license.

The internet transport uses the runtime’s WebRTC implementation. The signaling service in `online/` is original MIT-licensed PlayGloss code using Node.js built-in libraries. The optional Cloudflare deployment uses Workers and Durable Objects. The deployment operator supplies the HTTPS service and optional TURN relay.

### lean-qr by David Evans (MIT)

A minimal QR code generator, used to draw the QR code that guests scan to join a hosted game. Only the single file `web/js/online/lean-qr.js` is included, taken from the ha.mr repository by p2r3.

> Copyright (c) 2021-2025 David Evans
>
> MIT License
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

ha.mr by p2r3 (MIT, Copyright (c) 2026 p2r3): the idea of packing QR codes into the compact alphanumeric mode inspired the all-caps link trick used for the join QR code. Only the lean-qr file from ha.mr is included; ha.mr's own compress.js and alphabets.js are not used.

### Minecraft heart image

The three red hearts used for Infinite mode come from the image supplied by the PlayGloss maintainer in this project and are credited to the Minecraft Wiki's [Health article](https://minecraft.wiki/w/Health). Minecraft heart artwork is Mojang-owned; it is **not** covered by PlayGloss's MIT license. It is included as a separate third-party asset and must keep its own attribution and any applicable rights notices. Minecraft is a trademark of Mojang Studios and Microsoft; PlayGloss is not affiliated with or endorsed by them.

## Original work

PlayGloss uses the [pako](https://github.com/nodeca/pako) 1.0.11 inflate build to read compressed OpenDocument files offline. The bundled MIT and zlib notices are in [PAKO-LICENSE.txt](web/js/vendor/PAKO-LICENSE.txt).

The wheel, rules, interface, name filters, color picker, profile editor, settings, Easter egg, app icon, and logo are original PlayGloss work credited to PlayGloss Contributors under the MIT License. Players supply their own profile artwork.

## Made with AI assistance

Claude by Anthropic helped write the original code. Codex by OpenAI helped implement versions 0.2.6, 0.2.7, 0.3.0, 0.3.4 and 0.3.6. PlayGloss Contributors decide which features to build. See "How this project was made" in `README.md`.

## Media playback

- [Mediabunny 1.66.5](https://mediabunny.dev/) by Vanilagy and contributors repackages supported MKV video for local playback. The bundled file is covered by the [Mozilla Public License 2.0](web/js/vendor/MEDIABUNNY-MPL.txt). The [upstream package](https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.5.tgz) contains the corresponding source.
- [omggif 1.0.10](https://github.com/deanm/omggif) by Dean McNamee decodes GIF frames for small LAN previews when the browser lacks a native frame decoder. Its MIT notice is in the [bundled source](web/js/vendor/omggif.js).

## Marketplace wallpaper links

PlayGloss is unaffiliated with the linked sites. The artwork and licensing belong to the respective creators and rights holders. The Marketplace links to [4K Wallpapers](https://4kwallpapers.com/), [Wallpaper Cave](https://wallpapercave.com/), [Unsplash](https://unsplash.com/wallpapers), [Wallpapers.com](https://wallpapers.com/), and [Official Minecraft Wallpapers](https://www.minecraft.net/en-us/collectibles?tabs=%7B%22tab%22%3A0%7D) from Mojang Studios and Microsoft.

### Subject vocabulary

Science, Math, Social and Geography in `web/js/subjects.js` use Princeton WordNet 3.1 from [wordnet-db 3.1.14](https://www.npmjs.com/package/wordnet-db/v/3.1.14). PlayGloss selects terms, shortens definitions and assigns difficulty levels.

> This software and database is being provided to you, the LICENSEE, by
> Princeton University under the following license.  By obtaining, using
> and/or copying this software and database, you agree that you have
> read, understood, and will comply with these terms and conditions.:
>
> Permission to use, copy, modify and distribute this software and
> database and its documentation for any purpose and without fee or
> royalty is hereby granted, provided that you agree to comply with
> the following copyright notice and statements, including the disclaimer,
> and that the same appear on ALL copies of the software, database and
> documentation, including modifications that you make for internal
> use or for distribution.
>
> WordNet 3.1 Copyright 2011 by Princeton University.  All rights reserved.
>
> THIS SOFTWARE AND DATABASE IS PROVIDED "AS IS" AND PRINCETON
> UNIVERSITY MAKES NO REPRESENTATIONS OR WARRANTIES, EXPRESS OR
> IMPLIED.  BY WAY OF EXAMPLE, BUT NOT LIMITATION, PRINCETON
> UNIVERSITY MAKES NO REPRESENTATIONS OR WARRANTIES OF MERCHANT-
> ABILITY OR FITNESS FOR ANY PARTICULAR PURPOSE OR THAT THE USE
> OF THE LICENSED SOFTWARE, DATABASE OR DOCUMENTATION WILL NOT
> INFRINGE ANY THIRD PARTY PATENTS, COPYRIGHTS, TRADEMARKS OR
> OTHER RIGHTS.
>
> The name of Princeton University or Princeton may not be used in
> advertising or publicity pertaining to distribution of the software
> and/or database.  Title to copyright in this software, database and
> any associated documentation shall at all times remain with
> Princeton University and LICENSEE agrees to preserve same.

### QR image decoding

[jsQR 1.4.0](https://github.com/cozmo/jsQR) by Cosmo Wolfe and contributors. The bundled copy is minified with Terser. See the [Apache 2.0 license](web/js/vendor/JSQR-LICENSE.txt).
