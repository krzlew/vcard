---
layout: layouts/tidbit.njk
pageNumber: P506
extensionText: "506: WOWSILICON STORMSTOUT SETUP"
title: Running Whitemane Stormstout MoP on Apple Silicon via WoWSilicon
number: 506
date: 2026-12-18
summary: Whitemane's answer for Stormstout on a Mac is "use CrossOver". The free WoWSilicon can't run the 64-bit Mists of Pandaria client from its Play button, but its bundled Wine can - here's how.
permalink: /tidbits/whitemane-stormstout-wowsilicon/
---
Whitemane's new Stormstout server runs Mists of Pandaria 5.4.8, and the launcher's "Playing on macOS" dialog sums up their Mac support in two steps: set up "a Windows compatibility environment, such as CrossOver", then run `Wow-64-rebuffed.exe` in it. CrossOver is a paid app. This tidbit gets the same client running with the free [WoWSilicon](https://wowsilicon.github.io/) instead, then compares it with every graphics option CrossOver offers.

<div class="project-shots half">
<picture><source srcset="/images/tidbits/stormstout/macos-dialog.webp" type="image/webp"><img src="/images/tidbits/stormstout/macos-dialog.png" alt="Whitemane launcher dialog Playing on macOS: set up a Windows compatibility environment such as CrossOver, then run Wow-64-rebuffed.exe from the game folder" loading="lazy"></picture>
</div>

If you play Frostmourne (WotLK), that setup is different and lives in [its own tidbit](/tidbits/whitemane-frostmourne-wowsilicon/).

*Status: Stormstout hasn't opened yet. Everything below is tested up to the login screen, where the client reaches Whitemane's server. I'll update this once I can get in-game.*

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
DYLD_FALLBACK_LIBRARY_PATH="$WINE/lib/external" WINEPREFIX="$HOME/WoWSilicon" \
  "$WINE/bin/wine" Wow-64-rebuffed.exe
```

`DYLD_FALLBACK_LIBRARY_PATH` points Wine at the GnuTLS and FreeType libraries WoWSilicon ships, which its Play button would otherwise set. Without it, Wine can't open HTTPS connections or load TrueType fonts.

The login screen comes up with Rebuffed loaded. Graphics go through Wine's OpenGL renderer, and the client picks Direct3D 9 on its own. Wine's messages stay in the terminal, which helps if something goes wrong.

### 4. Make a double-click shortcut

Once it works, save this as `Stormstout.command`, for example in `~/Library/Games/Whitemane/`, and run `chmod +x Stormstout.command`. Double-clicking it in Finder starts the game in the background, so you can close the Terminal window it opens.

```bash
#!/bin/bash
WINE=/Applications/WoWSilicon.app/Contents/Resources/Wine
cd "$HOME/Library/Games/Whitemane/whitemane-18414" || exit 1
DYLD_FALLBACK_LIBRARY_PATH="$WINE/lib/external" WINEPREFIX="$HOME/WoWSilicon" \
  nohup "$WINE/bin/wine" Wow-64-rebuffed.exe >/dev/null 2>&1 &
```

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

So Whitemane's CrossOver advice works, but it doesn't buy speed: the free WoWSilicon route is as fast as CrossOver on D3D9 and faster than D3DMetal on D3D11. D3DMetal's advantage is that it runs the client's full Direct3D 11 renderer correctly. Whether that matters in the open world, where [others running MoP on Wine's OpenGL](https://github.com/Groganj89/mop-5.4.8-apple-silicon) report artefacts and lower frame rates at higher settings, I'll know once Stormstout opens.

If you want to try D3DMetal in CrossOver:

1. Create a bottle with the Windows 10 64-bit template.
2. In the bottle's settings, set Graphics to D3DMetal.
3. Use "Run Command" with the full path in quotes, `"/Users/YOUR_USERNAME/Library/Games/Whitemane/whitemane-18414/Wow-64-rebuffed.exe"`. It doesn't understand `~/`. The game stays in its folder.
4. If you used the WoWSilicon route first, the client saved `SET gxApi "D3D9"` in `WTF/Config.wtf`. Change it to `"D3D11"` while the game is closed.

## TROUBLESHOOTING

- **"You must log in with a Battle.net account username"** - the MoP client only accepts an email address as the account name, and refuses a plain username before it even connects.
- **Battle.net Error #104** - the client reached Whitemane's server, which doesn't know the account (`LOGIN_UNKNOWN_ACCOUNT` in `Logs/connection.log`). The setup works. Before Stormstout opens, this is most likely what every login gets.
- **Extra files in the game folder** - trying a WoWSilicon profile leaves 32-bit tools behind (`d3d9.dll`, `mods/`, `libDllLdr.dll`, `dlls.txt`, `dxvk.conf`, `mtld3d.conf`, `DivxDecoder.dll.bak`), and CrossOver's DXVK writes `.dxvk-cache` and `_d3d11.log` files next to the exe. The game ignores them. Delete them so the folder matches what the Whitemane launcher installed.
- **Checking what's going on** - the client logs to `Logs/` in the game folder: `connection.log` for each login step, `gx.log` for the graphics API (`D3d11AdapterInfer(): D3D11 - RET: 1` means Direct3D 11 is available). To confirm Rebuffed loads under WoWSilicon's Wine, add `WINEDEBUG=+loaddll` to the launch command and look for `rebuffed.dll`.
- **Don't run Stormstout and Frostmourne at once** - both use the same `~/WoWSilicon` prefix.
