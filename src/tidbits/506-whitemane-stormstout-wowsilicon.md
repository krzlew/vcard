---
layout: layouts/tidbit.njk
pageNumber: P506
extensionText: "506: WOWSILICON STORMSTOUT SETUP"
title: Running Whitemane Stormstout MoP on Apple Silicon via WoWSilicon
number: 506
date: 2026-12-18
summary: Whitemane's answer for Stormstout on a Mac is "use CrossOver". The free WoWSilicon can't run the 64-bit Mists of Pandaria client from its Play button, but its bundled Wine can - here's how.
permalink: /tidbits/whitemane-stormstout-wowsilicon/
updated: 2026-12-27
---
<div class="notice">
<p><strong>UPDATE:</strong> Since 27 Dec 2026, the Whitemane launcher starts Stormstout, Maelstrom, Frostmourne and Frostmourne Legacy straight from the Play button on Apple silicon Macs. No CrossOver or WoWSilicon needed. Requires macOS 15 or later.</p>
</div>
<p class="notice-sub">The guide below stays up for Apple silicon players whose private server doesn't ship a Mac client.</p>

Whitemane's Stormstout server runs Mists of Pandaria 5.4.8, and for Mac players the launcher says: use "a Windows compatibility environment, such as CrossOver". CrossOver is a paid app. The free [WoWSilicon](https://wowsilicon.github.io/) runs the same client just as fast, if you skip its Play button and start its Wine yourself.

<div class="project-shots half">
<picture><source srcset="/images/tidbits/stormstout/macos-dialog.webp" type="image/webp"><img src="/images/tidbits/stormstout/macos-dialog.png" alt="Whitemane launcher dialog Playing on macOS: set up a Windows compatibility environment such as CrossOver, then run Wow-64-rebuffed.exe from the game folder" loading="lazy"></picture>
</div>

If you play Frostmourne (WotLK), that setup is different and lives in [its own tidbit](/tidbits/whitemane-frostmourne-wowsilicon/).

## WHAT YOU NEED

- Apple Silicon Mac (M1/M2/M3/M4)
- The Whitemane launcher with the Stormstout client installed
- [WoWSilicon](https://wowsilicon.github.io/), only for the Wine it ships with

## WHY NOT WOWSILICON'S PLAY BUTTON

Every WoWSilicon 3.2.2 profile is built for 32-bit Direct3D 9 games. Stormstout needs `Wow-64-rebuffed.exe`, the 64-bit client with Rebuffed, Whitemane's mod, loaded. The Wine inside WoWSilicon runs 64-bit programs fine, you just have to call it directly.

## SETUP

### 1. Install the client

Install Stormstout from the Whitemane launcher and leave it where it lands, so the launcher can keep updating it:

```text
~/Library/Games/Whitemane/whitemane-18414/
```

### 2. Install WoWSilicon

Download it from [wowsilicon.github.io](https://wowsilicon.github.io/). If macOS refuses to open it, clear the quarantine flag:

```bash
xattr -cr "/Applications/WoWSilicon.app"
```

Open it once so it creates its Wine prefix in `~/WoWSilicon`. You don't need a profile.

### 3. Test it from the terminal

```bash
WINE=/Applications/WoWSilicon.app/Contents/Resources/Wine
cd "$HOME/Library/Games/Whitemane/whitemane-18414"
DYLD_FALLBACK_LIBRARY_PATH="$WINE/lib/external" WINEPREFIX="$HOME/WoWSilicon" WINEMSYNC=1 \
  "$WINE/bin/wine" Wow-64-rebuffed.exe
```

- `DYLD_FALLBACK_LIBRARY_PATH` points Wine at the GnuTLS and FreeType libraries WoWSilicon ships. Without them, Wine can't open HTTPS connections or load fonts.
- `WINEMSYNC=1` turns on msync, which lets Wine's threads sync through macOS's own primitives instead of asking the Wine server each time. WoWSilicon's Play button doesn't enable it, and it helps most in crowded places.

The game starts with Rebuffed loaded, rendering Direct3D 9 through Wine's OpenGL. Wine's messages stay in the terminal.

### 4. Make a double-click shortcut

Save this as `Stormstout.command`, for example in `~/Library/Games/Whitemane/`, and run `chmod +x Stormstout.command`. Double-clicking it starts the game in the background, so you can close the Terminal window. Wine's messages go to `Logs/wine.log` in the game folder.

```bash
#!/bin/bash
WINE=/Applications/WoWSilicon.app/Contents/Resources/Wine
cd "$HOME/Library/Games/Whitemane/whitemane-18414" || exit 1
nohup /usr/bin/env DYLD_FALLBACK_LIBRARY_PATH="$WINE/lib/external" \
  WINEPREFIX="$HOME/WoWSilicon" WINEMSYNC=1 \
  "$WINE/bin/wine" Wow-64-rebuffed.exe >Logs/wine.log 2>&1 &
```

The variables go after `nohup` through `env` on purpose: macOS strips `DYLD_*` variables before starting a system binary like `nohup`, so putting them in front silently drops the libraries.

## WOWSILICON OR CROSSOVER?

macOS stops at OpenGL 4.1, too old for Direct3D 11, so WoWSilicon's Wine runs the client on Direct3D 9. CrossOver can do Direct3D 11 through Apple's D3DMetal. I tried every path on an M2 Pro with CrossOver 25.1.1, measuring the login screen at 1920x1080 with vsync and the frame cap off:

| Setup | API | Result | Login FPS |
|---|---|---|---|
| WoWSilicon, OpenGL | D3D9 | Works | ~585 |
| CrossOver, OpenGL | D3D9 | Works | ~630 |
| CrossOver, D3DMetal | D3D11 | Works | ~140 |
| CrossOver, DXVK | D3D11 | Stutters on first run | - |
| CrossOver, DXMT | D3D11 | Hangs at start | - |
| WoWSilicon, Vulkan | D3D11 | Scene doesn't draw | - |

On D3D9 both use the same Wine renderer and run within 10% of each other. D3DMetal runs the full Direct3D 11 renderer, but about 4x slower on the login screen. Whitemane's advice works, it just doesn't buy speed.

In-game with the WoWSilicon setup above, at graphics quality 4 in an 1800x1169 window, the starting zone runs around 65 FPS, dropping to the low 40s in crowds and hitting the client's default cap of about 100 in quiet spots. [Others running MoP on Wine's OpenGL](https://github.com/Groganj89/mop-5.4.8-apple-silicon) report artefacts at higher settings. If you see them, D3DMetal is the fallback:

1. Create a CrossOver bottle with the Windows 10 64-bit template.
2. In the bottle's settings, set Graphics to D3DMetal.
3. Use "Run Command" with the full path in quotes, `"/Users/YOUR_USERNAME/Library/Games/Whitemane/whitemane-18414/Wow-64-rebuffed.exe"`. It doesn't understand `~/`.
4. With the game closed, change `SET gxApi "D3D9"` to `"D3D11"` in `WTF/Config.wtf`.

## TROUBLESHOOTING

- **Frame rate stuck at 30** - the client caps itself at 30 FPS while its window isn't focused.
- **"Server is running with WINEMSYNC but this process is not"** - Stormstout and Frostmourne share the `~/WoWSilicon` prefix, and WoWSilicon's Play button starts Frostmourne without msync. Close one fully before starting the other.
- **"Wine cannot find the FreeType font library"** - the `DYLD_FALLBACK_LIBRARY_PATH` didn't reach Wine. Check it comes after `nohup` in the shortcut.
- **Logs** - `Logs/` in the game folder has `connection.log` for login, `gx.log` for graphics and `rebuffed.log` for Rebuffed. Add `WINEDEBUG=fps` to the launch command to print the frame rate. Startup errors about `winebth` and Kerberos are harmless.
