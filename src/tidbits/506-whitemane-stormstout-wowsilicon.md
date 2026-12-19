---
layout: layouts/tidbit.njk
pageNumber: P506
extensionText: "506: WOWSILICON STORMSTOUT SETUP"
title: Running Whitemane Stormstout MoP on Apple Silicon via WoWSilicon
number: 506
date: 2026-12-18
summary: Whitemane's answer for Stormstout on a Mac is "use CrossOver". The free WoWSilicon can't run the 64-bit Mists of Pandaria client from its Play button, but its bundled Wine can - here's how.
permalink: /tidbits/whitemane-stormstout-wowsilicon/
updated: 2026-12-19
---
Whitemane's new Stormstout server runs Mists of Pandaria 5.4.8, and the launcher's "Playing on macOS" dialog sums up their Mac support in two steps: set up "a Windows compatibility environment, such as CrossOver", then run `Wow-64-rebuffed.exe` in it. CrossOver is a paid app. This tidbit gets the same client running with the free [WoWSilicon](https://wowsilicon.github.io/) instead, then compares it with every graphics option CrossOver offers.

<div class="project-shots half">
<picture><source srcset="/images/tidbits/stormstout/macos-dialog.webp" type="image/webp"><img src="/images/tidbits/stormstout/macos-dialog.png" alt="Whitemane launcher dialog Playing on macOS: set up a Windows compatibility environment such as CrossOver, then run Wow-64-rebuffed.exe from the game folder" loading="lazy"></picture>
</div>

If you play Frostmourne (WotLK), that setup is different and lives in [its own tidbit](/tidbits/whitemane-frostmourne-wowsilicon/).

## WHAT YOU NEED

- Apple Silicon Mac (M1/M2/M3/M4)
- The Whitemane launcher with the Stormstout client installed
- [WoWSilicon](https://wowsilicon.github.io/), only for the Wine it ships with

## WHY NOT WOWSILICON'S PLAY BUTTON

Every WoWSilicon 3.2.2 profile, including "Non-WoW game", is built for 32-bit Direct3D 9, and so are its Metal renderer (MTLD3D) and its DXVK builds. The MoP client has to run 64-bit: Rebuffed, Whitemane's mod, is a 64-bit `rebuffed.dll` loaded by `Wow-64-rebuffed.exe`. The 32-bit `Wow.exe` doesn't help either, it's a stub that starts `Wow-64.exe` without Rebuffed.

So no WoWSilicon profile starts the game. The Wine inside WoWSilicon is 64-bit capable, though, and you can run it directly.

## SETUP

### 1. Install the client

Install Stormstout from the Whitemane launcher. The game lands in a folder named after the MoP 5.4.8 build number:

```text
~/Library/Games/Whitemane/whitemane-18414/
```

Leave it there, the launcher updates and repairs the game in place. `realmlist.wtf` already points at `auth.gamefreedom.org`.

### 2. Install WoWSilicon

Download WoWSilicon from [wowsilicon.github.io](https://wowsilicon.github.io/). If macOS refuses to open it, clear the quarantine flag:

```bash
xattr -cr "/Applications/WoWSilicon.app"
```

Open it once so it creates its Wine prefix in `~/WoWSilicon`. You don't need a profile for Stormstout.

### 3. Test it from the terminal

```bash
WINE=/Applications/WoWSilicon.app/Contents/Resources/Wine
cd "$HOME/Library/Games/Whitemane/whitemane-18414"
DYLD_FALLBACK_LIBRARY_PATH="$WINE/lib/external" WINEPREFIX="$HOME/WoWSilicon" WINEMSYNC=1 \
  "$WINE/bin/wine" Wow-64-rebuffed.exe
```

`DYLD_FALLBACK_LIBRARY_PATH` points Wine at the GnuTLS and FreeType libraries WoWSilicon ships, which its Play button would otherwise set. Without it, Wine can't open HTTPS connections or load TrueType fonts.

`WINEMSYNC=1` turns on msync, which lets Wine's threads wait for each other through macOS's own Mach semaphores instead of asking the Wine server every time. WoWSilicon's Wine supports it, but the Play button doesn't enable it. It helps most in crowded places, where the CPU is the limit.

The login screen comes up with Rebuffed loaded. Graphics go through Wine's OpenGL renderer, and the client picks Direct3D 9 on its own. Wine's messages stay in the terminal, which helps if something goes wrong.

### 4. Make a double-click shortcut

Once it works, save this as `Stormstout.command`, for example in `~/Library/Games/Whitemane/`, and run `chmod +x Stormstout.command`. Double-clicking it in Finder starts the game in the background, so you can close the Terminal window it opens. Wine's messages go to `Logs/wine.log` in the game folder.

```bash
#!/bin/bash
WINE=/Applications/WoWSilicon.app/Contents/Resources/Wine
cd "$HOME/Library/Games/Whitemane/whitemane-18414" || exit 1
nohup /usr/bin/env DYLD_FALLBACK_LIBRARY_PATH="$WINE/lib/external" \
  WINEPREFIX="$HOME/WoWSilicon" WINEMSYNC=1 \
  "$WINE/bin/wine" Wow-64-rebuffed.exe >Logs/wine.log 2>&1 &
```

The variables go after `nohup` on purpose. `nohup` is a protected macOS system binary, and macOS strips every `DYLD_*` variable before starting one, so `DYLD_FALLBACK_LIBRARY_PATH nohup wine` silently loses the libraries. `env` sets them again after that point. If `Logs/wine.log` says "Wine cannot find the FreeType font library", this is why.

## WOWSILICON OR CROSSOVER?

macOS stops at OpenGL 4.1, which is too old for Direct3D 11, so the WoWSilicon route can't use the client's full renderer. I tried every graphics path I had on an M2 Pro: WoWSilicon's Wine with its two renderers, and CrossOver 25.1.1 with each of its backends.

| Setup | API | Result |
|---|---|---|
| WoWSilicon Wine, OpenGL | D3D9 | Correct, free |
| WoWSilicon Wine, Vulkan | D3D11 / D3D9 | UI only, scene broken |
| CrossOver, D3DMetal | D3D11 | Correct, no stutter |
| CrossOver, DXVK | D3D11 | Correct, stutters on first run |
| CrossOver, DXMT | D3D11 | Hangs before the window opens |

The Vulkan test used `WINE_D3D_CONFIG=renderer=vulkan` with WoWSilicon's MoltenVK: the interface draws, most of the scene doesn't. DXVK pauses for 2-3 seconds whenever it compiles a new shader, less on later starts thanks to its cache. DXMT never gets past the point where Rebuffed opens `rebuffed.mpq`.

### FRAME RATE

Wine prints its frame rate with `WINEDEBUG=fps` (in CrossOver, `CX_DEBUGMSG=+fps`), and D3DMetal shows Apple's Metal HUD with `MTL_HUD_ENABLED=1`. I measured the login screen at 1920x1080 windowed, graphics quality 4, with `SET gxVSync "0"` and `SET maxFPS "999"` in `Config.wtf`, so nothing caps the result:

| Setup | API | Login screen FPS |
|---|---|---|
| WoWSilicon Wine, OpenGL | D3D9 | ~585 |
| CrossOver, OpenGL | D3D9 | ~630 |
| CrossOver, D3DMetal | D3D11 | ~140 |

With the client on D3D9, CrossOver uses the same Wine OpenGL renderer as WoWSilicon, and they're within 10% of each other. D3DMetal only takes over for Direct3D 11, and there the login screen runs about 4x slower. Either D3DMetal costs more per frame, or MoP's D3D11 renderer simply draws more. This test can't tell which.

So Whitemane's CrossOver advice works, but it doesn't buy speed: the free WoWSilicon route is as fast as CrossOver on D3D9 and faster than D3DMetal on D3D11. D3DMetal's advantage is that it runs the client's full Direct3D 11 renderer correctly. In-game, at graphics quality 4 in an 1800x1169 window, the WoWSilicon route ran 40-60 FPS in the crowded starting zone on launch day without msync. With msync and a few addons, a 20-minute session had a median of 66 FPS, dipping to the low 40s in crowds and reaching the client's default cap of about 100 in quiet spots. Those two runs weren't in the same spot, so take the msync gain as likely, not measured. [Others running MoP on Wine's OpenGL](https://github.com/Groganj89/mop-5.4.8-apple-silicon) report artefacts and lower frame rates at higher settings, so D3DMetal may still pay off there. I haven't measured it in-game.

If you want to try D3DMetal in CrossOver:

1. Create a bottle with the Windows 10 64-bit template.
2. In the bottle's settings, set Graphics to D3DMetal.
3. Use "Run Command" with the full path in quotes, `"/Users/YOUR_USERNAME/Library/Games/Whitemane/whitemane-18414/Wow-64-rebuffed.exe"`. It doesn't understand `~/`. The game stays in its folder.
4. If you used the WoWSilicon route first, the client saved `SET gxApi "D3D9"` in `WTF/Config.wtf`. Change it to `"D3D11"` while the game is closed.

## TROUBLESHOOTING

- **Account name** - log in with your Whitemane account name, without an `@domain` part.
- **Battle.net Error #104** - the client reached Whitemane's server, which doesn't know the account (`LOGIN_UNKNOWN_ACCOUNT` in `Logs/connection.log`). The setup works, check the account name and password.
- **Extra files in the game folder** - trying a WoWSilicon profile leaves 32-bit tools behind (`d3d9.dll`, `mods/`, `libDllLdr.dll`, `dlls.txt`, `dxvk.conf`, `mtld3d.conf`, `DivxDecoder.dll.bak`), and CrossOver's DXVK writes `.dxvk-cache` and `_d3d11.log` files next to the exe. The game ignores them. Delete them so the folder matches what the Whitemane launcher installed.
- **Frame rate stuck at 30** - the client drops to 30 FPS while its window isn't focused (`maxFPSBk` in `Config.wtf`). Click into the game before you judge performance.
- **Disconnected back to the login screen** - if `Logs/wine.log` shows no errors at that moment, it's the server, not the setup. It happened to me on launch day.
- **Checking what's going on** - the client logs to `Logs/` in the game folder: `connection.log` for each login step, `gx.log` for the graphics API (`D3d11AdapterInfer(): D3D11 - RET: 1` means Direct3D 11 is available), `rebuffed.log` for Rebuffed itself. Wine's own messages land in `Logs/wine.log` when you start the game with the shortcut. Add `WINEDEBUG=fps` to print the frame rate there, or `WINEDEBUG=+loaddll` to confirm `rebuffed.dll` loads. Two errors at startup, about `winebth` (Bluetooth) and Kerberos, are harmless.
- **"Server is running with WINEMSYNC but this process is not"** - every Wine program in a prefix must agree on msync. Stormstout and Frostmourne share the `~/WoWSilicon` prefix, and WoWSilicon's Play button starts Frostmourne without msync, so don't run both at once. Close one fully before starting the other.
