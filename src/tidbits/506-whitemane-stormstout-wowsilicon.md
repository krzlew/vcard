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
Whitemane's new Stormstout server runs Mists of Pandaria 5.4.8, and the launcher's "Playing on macOS" dialog sums up their Mac support in two steps: set up "a Windows compatibility environment, such as CrossOver", then run `Wow-64-rebuffed.exe` in it. CrossOver is a paid app. This tidbit gets the same client running with the free [WoWSilicon](https://wowsilicon.github.io/) instead, with one catch: you launch the game from the terminal, not from WoWSilicon's Play button.

If you play Frostmourne (WotLK), that setup is different and lives in [its own tidbit](/tidbits/whitemane-frostmourne-wowsilicon/).

*Status: Stormstout hasn't opened yet. Everything below is tested up to the login screen, where the client reaches Whitemane's server. I'll update this once I can get in-game.*

## WHAT YOU NEED

- Apple Silicon Mac (M1/M2/M3/M4)
- The Whitemane launcher with the Stormstout client installed
- [WoWSilicon](https://wowsilicon.github.io/), only for the Wine it ships with

## WHY WOWSILICON'S PLAY BUTTON DOESN'T WORK

WoWSilicon 3.2.2 has profiles for Vanilla, TBC and WotLK, plus a "Non-WoW game" profile, and every one of them is built for 32-bit Direct3D 9 games. Its fast Metal renderer (MTLD3D) and its DXVK builds exist only as 32-bit DLLs.

The MoP client has to run 64-bit. Rebuffed, Whitemane's mod, is `rebuffed.dll`, a 64-bit DLL loaded by `Wow-64-rebuffed.exe`. Picking the 32-bit `Wow.exe` doesn't help either: it's a small stub that immediately starts `Wow-64.exe`, without Rebuffed.

So a WoWSilicon profile with either exe just doesn't start. The Wine inside WoWSilicon is 64-bit capable, though, and that's enough.

## SETUP

### 1. Install the client

Install Stormstout from the Whitemane launcher. Unlike Frostmourne's `FrostmourneRebuffed` folder, the game lands in a folder named after the client build:

```text
~/Library/Games/Whitemane/whitemane-18414/
```

18414 is the MoP 5.4.8 build number. Leave the folder where it is, the launcher updates and repairs the game in place.

`realmlist.wtf` already points at `auth.gamefreedom.org`, so there's nothing to change.

### 2. Install WoWSilicon

Download WoWSilicon from [wowsilicon.github.io](https://wowsilicon.github.io/). If macOS refuses to open it, clear the quarantine flag:

```bash
xattr -cr "/Applications/WoWSilicon.app"
```

Open it once so it creates its Wine prefix in `~/WoWSilicon`. You don't need to add a profile for Stormstout.

### 3. Launch the game

```bash
WINE=/Applications/WoWSilicon.app/Contents/Resources/Wine
cd "$HOME/Library/Games/Whitemane/whitemane-18414"
DYLD_FALLBACK_LIBRARY_PATH="$WINE/lib/external" WINEPREFIX="$HOME/WoWSilicon" \
  "$WINE/bin/wine" Wow-64-rebuffed.exe
```

`DYLD_FALLBACK_LIBRARY_PATH` points Wine at the GnuTLS and FreeType libraries WoWSilicon ships. Its Play button sets this for you. Without it, Wine prints "Failed to load libgnutls" and "cannot find the FreeType font library", and anything in the game that needs HTTPS quietly fails.

The login screen comes up with Rebuffed loaded. To check that Rebuffed really loads, start it with DLL logging and look for `rebuffed.dll`:

```bash
DYLD_FALLBACK_LIBRARY_PATH="$WINE/lib/external" WINEPREFIX="$HOME/WoWSilicon" WINEDEBUG=+loaddll \
  "$WINE/bin/wine" Wow-64-rebuffed.exe 2>&1 | grep -i rebuffed
```

## TROUBLESHOOTING

- **"You must log in with a Battle.net account username" message** - the MoP client only accepts an email address as the account name. A plain username is refused by the client itself, before it even connects.
- **Battle.net Error #104 at login** - with an email address, the client reaches Whitemane's server, and the server doesn't know the account. `Logs/connection.log` in the game folder shows it as `LOGIN_UNKNOWN_ACCOUNT`, after a successful connection to port 3724. The setup works. Before Stormstout opens, this is most likely what every login gets.
- **Nothing starts from WoWSilicon's Play button** - expected, see above. Launch from the terminal.
- **Extra files appeared in the game folder** - trying a WoWSilicon profile on this folder leaves its 32-bit tools behind: `d3d9.dll` from the "Non-WoW game" profile, and `mods/`, `libDllLdr.dll`, `dlls.txt`, `dxvk.conf`, `mtld3d.conf` and `DivxDecoder.dll.bak` from the WotLK one. The 64-bit client ignores them. Delete them and the profile, so the folder matches what the Whitemane launcher installed.
- **Anything else** - the client writes its own logs to `Logs/` in the game folder. `connection.log` shows each login step, and `gx.log` shows which graphics API it picked.

## NOTES

- Graphics run through Wine's built-in OpenGL renderer, not Metal, because WoWSilicon's Metal renderer is 32-bit only. The client finds no DirectX 11 there and falls back to DirectX 9 on its own, so there's no need to set `gxApi` in `Config.wtf`. The login screen is fine. In-game performance is still to be tested.
- The `~/WoWSilicon` prefix is shared with any other WoWSilicon profile, such as Frostmourne. That's fine, but don't run both games at once.
