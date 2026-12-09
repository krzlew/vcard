---
layout: layouts/post.njk
pageNumber: P213
extensionText: "213: LOCAL DEV ENV, PART 1"
title: "Local dev environment, part 1: Windows 11 + WSL2"
number: 213
date: 2026-12-09
tags: [WSL, WINDOWS, UBUNTU, DEV-ENV]
summary: Why I build on Windows 11 with Linux in WSL2, how to install Ubuntu, the few settings worth touching, and the tools that make it feel like one machine
permalink: /blog/local-dev-env-part-1/
---
If your job runs on Windows but your tools want Linux, you don't have to pick one. This post sets up Ubuntu inside Windows 11 with WSL2, covers the few settings worth changing, and adds the tools that make the two halves feel like one machine. It's the first part of a series about my local dev environment, and everything later in the series builds on top of this setup.

## WHY WINDOWS + WSL

Linux runs the servers. The business I work with still runs on Windows, though, and SQL Server is still there, in Azure and in the AI era alike. My platform is picked by the environment I work in, not by personal taste, and that rules out bending a Mac to fit it.

So I keep Windows apps native, with no emulation and no Wine, and run Linux next to them in a subsystem. That beats fighting for basic compatibility on either side.

## WHAT WSL IS

WSL (Windows Subsystem for Linux) lets you run a Linux distribution on Windows without dual booting or managing a virtual machine yourself. WSL2, the default version, runs a real Linux kernel inside a lightweight VM that Windows starts and stops for you. Think of it as a VM you never have to manage: you open a terminal and you're in Ubuntu, with the Windows drives mounted and Windows programs callable from the shell. More background is in the [Microsoft overview](https://learn.microsoft.com/en-gb/windows/wsl/about).

## INSTALL

This setup assumes Windows 11 26H2. If your machine is on an older version, run Windows Update first - several of the settings below depend on a recent build. Then right-click PowerShell, pick "Run as administrator", and run one command:

```powershell
wsl --install
```

It turns on everything WSL needs and installs Ubuntu as the default distribution. Restart the machine when it's done.

That gives you whatever Ubuntu release is current in the catalog. I want a specific one, so I list what's available and pass the name with `-d`:

```powershell
wsl --list --online
wsl --install -d Ubuntu-26.04
```

The list is long. Trimmed, it looks like this:

```
NAME            FRIENDLY NAME
Ubuntu          Ubuntu
Ubuntu-26.04    Ubuntu 26.04 LTS
Ubuntu-24.04    Ubuntu 24.04 LTS
Debian          Debian GNU/Linux
archlinux       Arch Linux
FedoraLinux-45  Fedora Linux 45
```

The first time you start the new distribution, a console window opens and unpacks its files, which takes a minute. Every later start takes under a second. At the end it asks for a Linux username and password, which have nothing to do with your Windows account.

Two things can go wrong. If WSL was already installed, `wsl --install` on its own just prints the help text, so use the `-d` form above. If the install hangs at 0.0%, add `--web-download` to download the distribution first:

```powershell
wsl --install --web-download -d Ubuntu-26.04
```

To check what's installed and that it runs as WSL2:

```powershell
wsl --list --verbose
```

The [install guide](https://learn.microsoft.com/en-gb/windows/wsl/install) covers older Windows builds and uninstalling.

## GLOBAL SETTINGS: .WSLCONFIG

WSL2 settings that apply to every distribution go in `%UserProfile%\.wslconfig`. The file doesn't exist until you create it, and the defaults are sensible. Here are the useful keys, with defaults commented out and the ones worth changing turned on:

```ini
[wsl2]
# RAM cap, default 50% of Windows RAM
memory=8GB
# CPU threads, default all of them
processors=4
# default 25% of RAM, 0 disables swap
swap=4GB
# default %Temp%\swap.vhdx
# swapFile=C:\\wsl\\swap.vhdx
# reach Linux servers on Windows localhost
# localhostForwarding=true
# VMs inside WSL
# nestedVirtualization=true
# nat (default), mirrored, none
# mirrored: better with VPNs,
# Linux reaches Windows on 127.0.0.1
networkingMode=mirrored
# DNS through Windows
# dnsTunneling=true
# Hyper-V firewall rules
# firewall=true
# use the Windows HTTP proxy settings
# autoProxy=true
# WSLg, Linux GUI apps
# guiApplications=true
# ms before the idle VM shuts down
# vmIdleTimeout=60000
# max disk size of a new distribution
# defaultVhdSize=1TB

[experimental]
# disabled, gradual or dropCache
autoMemoryReclaim=gradual
# shrink the virtual disk automatically
sparseVhd=true
# mirrored mode only: reach Windows
# services via the host's own address
# hostAddressLoopback=false
```

Keep comments on their own lines, not after a value.

Changes apply only after WSL fully stops. Closing the terminal isn't enough on its own, because the VM keeps running for a few seconds afterwards. Run this from PowerShell to be sure:

```powershell
wsl --shutdown
```

If you'd rather not edit the file by hand, the WSL Settings app in the Start menu writes the same options. Every key and its default is listed in the [configuration reference](https://learn.microsoft.com/en-gb/windows/wsl/wsl-config).

## PER-DISTRIBUTION SETTINGS: /ETC/WSL.CONF

Settings for a single distribution live inside it, in `/etc/wsl.conf` ([reference](https://learn.microsoft.com/en-gb/windows/wsl/wsl-config#wslconf)). Where `.wslconfig` shapes the VM, `wsl.conf` shapes how this one Linux system boots, mounts Windows drives and talks to Windows. Here is every section, with the lines you'd normally leave alone commented out:

```ini
[boot]
# systemd (service manager) as init
systemd=true
# one command run as root at every start
# command=service docker start

[automount]
# mount fixed drives (C:, D:) automatically
# enabled=true
# /mnt/c by default, "/" gives /c
# root=/mnt/
# process /etc/fstab at start
# mountFsTab=true
# metadata: Linux permissions on Windows files
# umask/fmask/dmask only apply with metadata
options="metadata,umask=22,fmask=11"

[network]
# set false to manage the file yourself
# generateHosts=true
# generateResolvConf=true
# defaults to the Windows hostname
# hostname=devbox

[interop]
# run Windows programs from Linux
# keep on: code . and explorer.exe need it
# enabled=true
# add the Windows PATH to the Linux one
# appendWindowsPath=true

[user]
# user a new session starts as
# default=yourname

[gpu]
# pass the Windows GPU through
# enabled=true

[time]
# follow the Windows time zone
# useWindowsTimezone=true
```

Like `.wslconfig`, changes apply after `wsl --shutdown`. `systemd=true` is the line to keep even if you change nothing else, so services like Docker and SSH start the way they do on a server.

## WHERE YOUR CODE LIVES

WSL2 gives you two file systems. Your Linux home lives on an ext4 disk inside the WSL VM, stored on the Windows side as a single virtual disk file. Linux reads and writes it directly, at the same speed as a regular Linux machine. Windows drives work differently. They show up in Linux as `/mnt/c`, `/mnt/d` and so on, but the VM can't touch NTFS directly. Every file operation goes out of the VM to Windows over a file-sharing protocol called 9p, much like opening files on a network share.

Developer tools touch thousands of files at once:

- `git status` checks every file in the repository.
- `npm install` or `pip install` writes thousands of small files.
- A build or test run reads the whole tree, often several times.

Each of those operations pays the round trip, so a command that's instant in `~/repos` can crawl under `/mnt/c`. Speed isn't the only problem:

- File watchers that rebuild or reload on save rely on Linux file events, and those often don't fire for changes made under `/mnt/c`.
- Windows ignores case in file names and Linux doesn't, so `Readme.md` and `README.md` can't sit side by side on a Windows drive.
- Linux permissions, including the executable bit on scripts, aren't stored on Windows drives unless you turn on `metadata` in `wsl.conf`.

Keep files on the same side as the tools that work on them. Git, compilers, package managers and the shell all run in Linux, so the code goes in Linux:

```bash
mkdir -p ~/repos
cd ~/repos
git clone git@github.com:<user>/project.git
```

Don't clone into `/mnt/c/Users/<win-user>/source` out of habit.

Windows still needs to reach those files now and then, to drag a file into a browser or open a folder in a Windows app. That's what `\\wsl$` is for. WSL exposes each distribution to Windows as a network share, so typing `\\wsl$` into the File Explorer address bar lists your distributions, and `\\wsl$\Ubuntu-26.04\home\<linux-user>\repos` is your repos folder, where `<linux-user>` is the name you picked on first start. Newer builds also show it as `\\wsl.localhost` and add a Linux entry to the Explorer sidebar. From inside WSL, `explorer.exe .` opens the current folder there directly.

The same 9p crossing applies in this direction, so Windows apps working on Linux files are slower too. For opening a file now and then that doesn't matter. For your editor, it would, which is why VS Code's WSL extension (covered below) runs its file access inside Linux instead of reaching in through `\\wsl$`.

The opposite direction comes up just as often. You download a file in your Windows browser and need it in Linux. Link the Windows Downloads folder into your Linux home once:

```bash
ln -s /mnt/c/Users/<win-user>/Downloads \
  ~/Downloads
```

If `~/Downloads` already exists, move its contents out and remove it first. From then on `ls ~/Downloads` shows what you just downloaded, and `cp ~/Downloads/dump.sql ~/repos/project/` takes it where it belongs. The same trick works for Desktop or Documents. It's still `/mnt/c` underneath, so use it to pass files across and keep working in `~/repos`.

## GPU AND GUI APPS

A VM normally gets a fake graphics card and nothing else. WSL2 shares the real one, and it works without any setup on your side.

### THE GPU

Windows owns the GPU, and its driver stays the only real driver. Instead of handing the card over to Linux, WSL gives the VM a device called `/dev/dxg`. Linux programs send graphics and compute work to that device, and it forwards the work to the Windows driver, which runs it on the hardware. Windows and Linux use the same GPU at the same time, sharing its memory, the way two Windows apps would.

The Linux half of the driver comes from Windows too. When you install or update the GPU driver on Windows, it puts the matching Linux libraries in `/usr/lib/wsl/lib`, and WSL adds that folder to the library path. So:

- Update GPU drivers on Windows, the normal way.
- Never install a Linux GPU driver inside WSL. It replaces the libraries that talk to `/dev/dxg`, and acceleration stops working.

What you get on top depends on the vendor. With an NVIDIA card, CUDA works and `nvidia-smi` is available, both provided by the Windows driver. If you install the CUDA toolkit, take the WSL-specific package, which leaves the driver out. On every vendor, OpenGL and Vulkan go through Mesa (the open-source graphics stack Linux uses) and its D3D12 driver, which translates them into Direct3D 12 calls that Windows understands. My laptop has an Intel GPU, so there's no `nvidia-smi`, but the GPU is still in use.

To check that Linux sees the GPU and not a software fallback:

```bash
ls -l /dev/dxg
sudo apt install mesa-utils
glxinfo -B | grep renderer
```

A working setup names your real card in the renderer line, prefixed with `D3D12`. If it says `llvmpipe`, rendering is happening on the CPU, and the Windows GPU driver is the first thing to update.

### GUI APPS

Linux GUI apps run through WSLg, which is on by default. Next to your distribution, WSL runs a small hidden Linux system with a display server and an audio server. Your app draws its window there, and WSLg sends that single window to the Windows desktop over the same remote desktop protocol Windows uses for remote apps. You don't get a Linux desktop. Each app appears as its own window, with its own taskbar entry, and it takes part in Alt+Tab like any Windows app. Apps you install also show up in the Start menu.

Your distribution is already wired to it: `DISPLAY` points at the X11 server for older apps, `WAYLAND_DISPLAY` at the Wayland one for newer apps, and sound goes through the audio server to your Windows speakers. Drawing is GPU-accelerated through the same `/dev/dxg` route as above. A quick test:

```bash
sudo apt install x11-apps
xeyes
```

A pair of eyes should follow your cursor across the Windows desktop. In practice, this is for the Linux-only tools you need now and then, like a diff viewer, a database client or a Git history browser, and not for replacing your Windows apps. If you never need it, `guiApplications=false` in `.wslconfig` turns it off.

## TOOLS THAT FINISH THE SETUP

Four tools finish the setup. The Windows ones install with `winget`, the package manager that comes with Windows 11, from a regular PowerShell window.

### WINDOWS TERMINAL

[Windows Terminal](https://github.com/microsoft/terminal) is the terminal app that replaces the old console window. It comes with Windows 11. If it's missing, or you removed it at some point:

```powershell
winget install -e --id Microsoft.WindowsTerminal
```

Each WSL distribution gets its own profile automatically, so Ubuntu shows up in the new tab menu without any setup. Two settings make it the default way into Linux. Under Settings -> Startup, set **Default profile** to Ubuntu, so every new tab opens in Linux. Set **Default terminal application** to Windows Terminal too, so anything that opens a console opens it there.

### VS CODE WITH THE WSL EXTENSION

[VS Code](https://code.visualstudio.com/) is installed on Windows, never inside WSL. The [WSL extension](https://marketplace.visualstudio.com/items?itemName=ms-vscode-remote.remote-wsl) connects it to Linux:

```powershell
winget install -e --id Microsoft.VisualStudioCode
code --install-extension ms-vscode-remote.remote-wsl
```

Open a new terminal after the first command so `code` is on the `PATH`. Then, inside WSL, go to a project and open it:

```bash
cd ~/repos/project
code .
```

The first run installs a small VS Code server inside Linux. From then on the editor window runs on Windows, while file access, Git, the terminal and language extensions run in Linux. That's why the code can stay in `~/repos` at full speed. Extensions like Python or Go are installed separately for each distribution, and the extensions panel shows which side each one runs on.

### THE WINDOWS BROWSER

CLI tools that log you in, like `gh auth login` or `az login`, try to open a browser, and inside WSL there isn't one. Both check the `BROWSER` variable first, so point it at `explorer.exe`. Explorer hands a URL to your default Windows browser:

```bash
echo 'export BROWSER=explorer.exe' >> ~/.bashrc
```

The usual answer used to be `wslview` from the wslu package, but that project is archived now, and `explorer.exe` comes with Windows.

### CONTAINERS

I run Docker today through [Docker Desktop](https://docs.docker.com/desktop/features/wsl/) and its WSL integration:

```powershell
winget install -e --id Docker.DockerDesktop
```

After the install, turn on your distribution under Settings -> Resources -> WSL integration, and the `docker` command works inside Ubuntu, talking to the engine Docker Desktop runs. Microsoft now ships its own option, [WSL containers](https://learn.microsoft.com/en-us/windows/wsl/wsl-container), with a `wslc` command that arrives with `wsl --update`. It gets its own part later in the series.

## WHAT'S NEXT

If you'd rather have all of this done for you, Microsoft has a ready-made answer. [Windows Developer Config](https://github.com/microsoft/WindowsDeveloperConfig) is a set of scripts that set up a Windows dev machine in one go, and its [WSL Comfort](https://github.com/microsoft/WindowsDeveloperConfig#-wsl-comfort) part installs WSL and Ubuntu, then configures the shell on top: zsh with a starship prompt, common command-line tools, Git defaults and a Windows Terminal profile. It's a good look at a finished setup, built to Microsoft's taste.

The rest of this series builds something similar by hand, tailored to my own preferences, and explains each choice along the way. The next parts move inside Linux and make it comfortable to live in: configuring Bash, SSH, Git, and dotfiles that rebuild the whole environment on a new machine. Along the way come the tips and tricks I've collected, and containers get their own part.
