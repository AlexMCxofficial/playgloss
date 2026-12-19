# PlayGloss browser launcher for Linux

This user-level launcher opens PlayGloss in your default browser. It reuses the browser you already have open, so it starts no separate WebKitGTK instance. Local games are available offline once the browser has cached the game. Use the native package if you want to host without internet access over LAN.

Download the browser-launcher archive from [GitHub Releases](https://github.com/AlexMCxofficial/playgloss/releases) (recommended), or use [SourceForge](https://sourceforge.net/projects/playgloss/) (under Files) as an alternative.

From the source tree or the directory where you extracted the browser-launcher archive, run:

```sh
sh linux/install.sh
gtk-launch playgloss-web
```

You can also choose **PlayGloss (Browser)** from your desktop’s application menu. To open the same page without installing the launcher, run `xdg-open https://alexmcxofficial.github.io/playgloss/`.

Remove the launcher with:

```sh
rm -f "${XDG_DATA_HOME:-$HOME/.local/share}/applications/playgloss-web.desktop" \
  "${XDG_DATA_HOME:-$HOME/.local/share}/icons/hicolor/scalable/apps/playgloss-web.svg"
```
