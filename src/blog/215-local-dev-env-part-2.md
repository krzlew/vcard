---
layout: layouts/post.njk
pageNumber: P215
extensionText: "215: LOCAL DEV ENV, PART 2"
title: "Local dev environment, part 2: Bash and Git in WSL"
number: 215
date: 2026-12-23
tags: [WSL, BASH, GIT, DEV-ENV]
summary: Making Ubuntu in WSL2 comfortable to live in - a Bash setup worth keeping and Git configured once for every repo
permalink: /blog/local-dev-env-part-2/
---
If you have Ubuntu running in WSL2 and the shell still feels like a fresh server, this post makes it a place you want to work in. You'll build a `~/.bashrc` from scratch with sane history, a prompt that shows the Git branch, a handful of command-line tools that replace the old defaults, and Git set up once with signed commits and readable diffs. Most of it is plain Bash and Git config that works on any Ubuntu box. The few lines that only make sense in WSL say so.

This is part 2 of a series. [Part 1](/blog/local-dev-env-part-1/) installed Ubuntu 26.04 in WSL2, turned on systemd and connected VS Code and Windows Terminal to it. If your Linux is already running, you have everything you need.

## WHY BASH

Zsh and fish have nicer defaults, but Bash is what every server and container I log in to already runs. Keeping the same shell locally means the same habits, scripts and muscle memory work everywhere, so I configure Bash instead of replacing it.

## A FRESH ~/.BASHRC

Ubuntu ships a `~/.bashrc` full of commented-out examples. I start over with an empty file, so I know what every line does. Keep a copy first:

```bash
cp ~/.bashrc ~/.bashrc.orig
```

The sections below go through the file piece by piece, and the whole file is at the end, in the right order. Changes apply to new tabs, or to the current one after `source ~/.bashrc`.

The first line stops the file early when the shell isn't interactive, for example when `scp` or a script runs Bash. Those shells don't need a prompt or aliases, and printing anything there can break them:

```bash
# If not running interactively, don't do anything
[[ -n $PS1 ]] || return
```

### HISTORY

Bash keeps the commands you type in memory and writes them to `~/.bash_history` when the shell exits. The defaults keep 1000 of them, store the same command five times if you run it five times, and lose everything a tab typed if that tab never exits cleanly. In WSL that happens a lot: `wsl --shutdown`, a Windows update or closing the terminal window kills the shells without a proper exit. These lines fix all three:

```bash
HISTCONTROL='ignoreboth'
HISTIGNORE='ls:ll:pwd:clear:exit:history'
HISTSIZE=20000
HISTFILESIZE=20000
HISTTIMEFORMAT='%F %T '
shopt -s histappend
PROMPT_COMMAND="history -a${PROMPT_COMMAND:+; $PROMPT_COMMAND}"
```

- `HISTCONTROL='ignoreboth'`: skips a command that repeats the one before it, and any command that starts with a space. If a one-off command has a token or password in it, type a space first and it never reaches the file.
- `HISTIGNORE`: commands that aren't worth keeping at all. Each entry has to match the whole command line, so `ls` is ignored but `ls /etc` is still saved.
- `HISTSIZE` and `HISTFILESIZE`: how many commands the shell keeps in memory, and how many the file keeps. Keep them equal. A new shell loads only the last `HISTSIZE` entries from the file, so anything beyond that is in the file but out of reach of the Up arrow and Ctrl+R.
- `HISTTIMEFORMAT`: adds the date and time to each entry, so `history` shows `2026-12-23 09:14:02 git push`, and you can tell what ran yesterday right before something broke.
- `histappend`: a shell that exits adds its commands to the file. By default it overwrites the file, so with several tabs open only the last tab to close keeps its history.
- `PROMPT_COMMAND`: Bash runs this before showing each prompt. `history -a` appends the command you just ran to the file right away, so a killed shell loses nothing.

Every tab now writes to the same file, but each one still has its own history in memory, read from the file when the tab opened. The Up arrow and Ctrl+R see that, plus what you typed in this tab, but not what other open tabs ran since. A new tab picks up everything. Some guides add `history -c; history -r` to `PROMPT_COMMAND`, which reloads the whole file before every prompt so all tabs share history live. The downside is that the Up arrow then mixes in commands from other tabs, so the one you just ran here isn't always the one you get.

### SHELL OPTIONS

`shopt` turns Bash features on and off. The [full list](https://ss64.com/bash/shopt.html) is long, these are the ones I use:

```bash
shopt -s autocd
shopt -s cdspell
shopt -s dirspell
shopt -s extglob
```

- `autocd`: type a directory name on its own and Bash changes into it, so `..` works like `cd ..`.
- `cdspell`: fixes small typos in `cd` arguments, so `cd ~/reops` lands in `~/repos`. It only kicks in when the directory you typed doesn't exist, and it prints the path it picked, so a jump to the wrong place is easy to spot.
- `dirspell`: the same typo fixing as `cdspell`, but while completing a path with Tab.
- `extglob`: extra pattern syntax, like `rm !(*.md)` to delete everything except Markdown files.

Older guides also set `checkwinsize`, so output wraps correctly after you resize the window. It's on by default since Bash 5.0, so you can leave it out.

### TAB COMPLETION

Ubuntu's default file also loaded bash-completion, which is what lets Tab complete Git branches, `apt` package names and command flags. Add it back:

```bash
if [ -f /usr/share/bash-completion/bash_completion ]; then
    source /usr/share/bash-completion/bash_completion
fi
```

### ENVIRONMENT VARIABLES

```bash
export EDITOR='vim'
export VISUAL='vim'
export PAGER='less'
export MANPAGER="sh -c 'col -bx | batcat -l man -p'"
export GREP_COLORS='mt=1;36'
export BROWSER='explorer.exe'
export GPG_TTY=$(tty)
```

- `EDITOR` and `VISUAL`: the editor that `git commit`, `crontab -e` and `sudoedit` open. Put `code --wait` here if you'd rather use VS Code.
- `PAGER` scrolls long output, and `MANPAGER` sends man pages through bat from the tools section below, so options and headings get colors.
- `GREP_COLORS`: bold cyan for matches. Older guides use `GREP_COLOR='1;36'`, but recent grep versions print a warning about it on every search.
- `BROWSER` (WSL only): part 1 added it so `gh auth login` and `az login` open your Windows browser. The empty file dropped it, so it goes back here.
- `GPG_TTY`: tells GPG which terminal to ask for your passphrase in. Without it, signing a commit fails with an unhelpful error. More on that in the Git section.

### ALIASES

```bash
alias grep='grep --color=auto'
alias ls='lsd'
alias ll='lsd -la'
alias cat='batcat --paging=never'
alias pbcopy='xclip -selection clipboard'
alias pbpaste='xclip -selection clipboard -o'
```

grep only uses `GREP_COLORS` when you ask for color, which is what the first alias does. `ls` and `cat` point to the replacements from the tools section below. bat adds line numbers and a border when it prints to the screen, which you'd also copy if you select the output with the mouse. Add `--style=plain` to the alias if that bothers you. In a pipe it prints plain text anyway.

`pbcopy` and `pbpaste` (WSL only), named after their macOS versions, connect the shell to the Windows clipboard. `cat ~/.ssh/id_ed25519.pub | pbcopy` puts your public key ready to paste in a browser, and `pbpaste > notes.txt` saves whatever you copied in Windows. They need `xclip` from the tools section, and they work because WSLg, the GUI support from part 1, connects the Linux clipboard to the Windows one.

### A PROMPT THAT SHOWS GIT STATUS

The default prompt shows `user@host:path`. In WSL the user and host are always the same, so I drop them and show the current branch and the number of changed files instead:

```bash
parse_git_branch() {
  local branch
  branch=$(git symbolic-ref --short -q HEAD 2>/dev/null ||
           git rev-parse --short HEAD 2>/dev/null) || return
  echo " ($branch)"
}

parse_git_changes() {
  local changes
  changes=$(git status --porcelain 2>/dev/null | wc -l)
  if (( changes > 0 )); then echo "$changes"; fi
}

PS1='\[\e]0;\w\a\]'
PS1+='\[\e[01;34m\]\w'
PS1+='\[\e[01;31m\]$(parse_git_branch)$(parse_git_changes)'
PS1+='\[\e[00m\]\$ '
```

In `~/repos/vcard` on `main` with three changed files, the prompt reads `~/repos/vcard (main)3$`, with the path in blue and the Git part in red. Outside a repository the Git part disappears, space included, so the prompt is just `~$`. On a checked-out commit or halfway through a rebase there's no branch name, so it shows the short commit hash, like `(ce2b4fc)`.

The first `PS1` line prints nothing. It sets the Windows Terminal tab title to the current path, which Ubuntu's default prompt did and an empty file doesn't. The `\[` and `\]` around each code tell Bash those characters take no space on screen. Leave them out and long commands wrap over themselves.

`git status` runs before every prompt, which is instant in a normal repository. In a huge one, or in a repo under `/mnt/c` where every file check crosses into Windows, you'll feel the delay. That's one more reason to keep code in `~/repos`, as part 1 explained.

## TOOLS

These replace or add to the standard command-line tools. All of them are in Ubuntu's repositories:

```bash
sudo apt update
sudo apt install lsd fzf htop bat ripgrep jq git-delta \
    xclip fd-find zoxide lazygit
```

- [lsd](https://github.com/lsd-rs/lsd): `ls` with colors, icons and a tree view (`lsd --tree`).
- [fzf](https://github.com/junegunn/fzf): a fuzzy finder. Type a few letters and it narrows down any list, from files to history.
- [htop](https://htop.dev/): an interactive process viewer, like Task Manager for the terminal.
- [bat](https://github.com/sharkdp/bat): `cat` with syntax highlighting and line numbers. Ubuntu installs it as `batcat` because another package already took the `bat` name, which is why the alias and `MANPAGER` above use that.
- [ripgrep](https://github.com/BurntSushi/ripgrep): `rg`, a much faster `grep -r` that skips files listed in `.gitignore`.
- [jq](https://jqlang.org/): filters and formats JSON, so `curl -s ... | jq '.items[].name'` pulls out just the names.
- [delta](https://github.com/dandavison/delta): a pager for Git diffs with syntax highlighting. The package is `git-delta`, the command is `delta`. The Git section wires it in.
- [fd](https://github.com/sharkdp/fd): a simpler, faster `find` that skips `.gitignore` files too. `fd config` finds every path with "config" in it. Ubuntu installs it as `fdfind`, again because of a name clash.
- [zoxide](https://github.com/ajeetdsouza/zoxide): remembers the directories you visit, so `z vcard` jumps to `~/repos/vcard` from anywhere. `zi` picks from the list with fzf.
- [lazygit](https://github.com/jesseduffield/lazygit): a terminal UI for Git. Staging single lines, reordering commits in a rebase and resolving conflicts each take a few keys.

lsd's icons need a Nerd Font, a regular programming font with extra symbols added. The font lives on the Windows side, since that's where Windows Terminal draws the text. Install one from PowerShell:

```powershell
winget install -e --id DEVCOM.JetBrainsMonoNerdFont
```

Then pick it in Windows Terminal under Settings -> Ubuntu profile -> Appearance -> Font face, as "JetBrainsMono Nerd Font". If you'd rather not, `lsd --icon never` turns the icons off.

fzf and zoxide both hook into the shell. Add them at the end of `~/.bashrc`, after bash-completion, because fzf wraps the completions that are already loaded:

```bash
export FZF_DEFAULT_COMMAND='fdfind --type f --hidden --exclude .git'
export FZF_CTRL_T_COMMAND="$FZF_DEFAULT_COMMAND"
export FZF_ALT_C_COMMAND='fdfind --type d --hidden --exclude .git'
alias fd='fdfind'

eval "$(fzf --bash)"
eval "$(zoxide init bash)"
```

fzf gives you three key bindings. Ctrl+R searches your command history, Ctrl+T inserts a file path from the current directory, and Alt+C jumps into a subdirectory. Ctrl+R alone is worth the install. The `FZF_` variables make Ctrl+T and Alt+C list files with fd, so they skip what `.gitignore` excludes and include hidden files like `.env`, without wading through `.git`. zoxide adds `z` and `zi` and leaves `cd` alone. If you'd rather have `cd` itself jump, use `zoxide init bash --cmd cd`.

## THE WHOLE FILE

Here's every piece from above in one `~/.bashrc`, in the order that works:

```bash
# If not running interactively, don't do anything
[[ -n $PS1 ]] || return

# History
HISTCONTROL='ignoreboth'
HISTIGNORE='ls:ll:pwd:clear:exit:history'
HISTSIZE=20000
HISTFILESIZE=20000
HISTTIMEFORMAT='%F %T '
shopt -s histappend
PROMPT_COMMAND="history -a${PROMPT_COMMAND:+; $PROMPT_COMMAND}"

# Shell options
shopt -s autocd
shopt -s cdspell
shopt -s dirspell
shopt -s extglob

# Tab completion
if [ -f /usr/share/bash-completion/bash_completion ]; then
    source /usr/share/bash-completion/bash_completion
fi

# Environment
export EDITOR='vim'
export VISUAL='vim'
export PAGER='less'
export MANPAGER="sh -c 'col -bx | batcat -l man -p'"
export GREP_COLORS='mt=1;36'
export BROWSER='explorer.exe'
export GPG_TTY=$(tty)

# Aliases
alias grep='grep --color=auto'
alias ls='lsd'
alias ll='lsd -la'
alias cat='batcat --paging=never'
alias pbcopy='xclip -selection clipboard'
alias pbpaste='xclip -selection clipboard -o'

# Prompt with Git branch and changed files
parse_git_branch() {
  local branch
  branch=$(git symbolic-ref --short -q HEAD 2>/dev/null ||
           git rev-parse --short HEAD 2>/dev/null) || return
  echo " ($branch)"
}

parse_git_changes() {
  local changes
  changes=$(git status --porcelain 2>/dev/null | wc -l)
  if (( changes > 0 )); then echo "$changes"; fi
}

PS1='\[\e]0;\w\a\]'
PS1+='\[\e[01;34m\]\w'
PS1+='\[\e[01;31m\]$(parse_git_branch)$(parse_git_changes)'
PS1+='\[\e[00m\]\$ '

# fzf and zoxide, keep last
export FZF_DEFAULT_COMMAND='fdfind --type f --hidden --exclude .git'
export FZF_CTRL_T_COMMAND="$FZF_DEFAULT_COMMAND"
export FZF_ALT_C_COMMAND='fdfind --type d --hidden --exclude .git'
alias fd='fdfind'

eval "$(fzf --bash)"
eval "$(zoxide init bash)"
```

## GIT

Git keeps global settings in `~/.gitconfig`. Open it with `git config --global --edit` and paste this, with your own name and email:

```ini
[user]
    name = Your Name
    email = you@example.com
    signingkey = <key-id>
[init]
    defaultBranch = main
[commit]
    gpgSign = true
[tag]
    gpgSign = true
    sort = version:refname  # v1.10.0 after v1.9.0
[push]
    autoSetupRemote = true  # first push creates the branch
[pull]
    rebase = true  # no merge commit on every pull
[rebase]
    autoStash = true  # pull works with uncommitted changes
    autoSquash = true  # fixup commits go where they belong
[fetch]
    prune = true  # drop branches deleted on the server
[diff]
    algorithm = histogram  # diffs that follow what you changed
    colorMoved = default  # moved code gets its own color
[merge]
    conflictStyle = zdiff3  # show the original in conflicts
[rerere]
    enabled = true  # reuse conflict resolutions
[branch]
    sort = -committerdate  # recent branches first
[core]
    autocrlf = input  # CRLF -> LF on commit
    pager = delta
[interactive]
    diffFilter = delta --color-only
[delta]
    navigate = true  # n and N jump between files
    line-numbers = true
[alias]
    lg = log --oneline --graph -n 20
[includeIf "gitdir:~/repos/work/"]
    path = ~/.gitconfig-work
```

A few lines need more than a comment:

- `init.defaultBranch`: without it, `git init` still creates `master` and prints a hint about it every time.
- `pull.rebase` and `rebase.autoStash`: `git pull` puts your commits on top of the new ones, with no merge commit. On its own, that refuses to run while you have uncommitted changes, so `autoStash` stashes them first and puts them back after.
- `rebase.autoSquash`: `git commit --fixup <commit>` records a small fix for an older commit, and the next `git rebase -i` moves it under that commit already marked to merge in.
- `core.autocrlf input`: turns Windows line endings (CRLF) into Linux ones (LF) when you commit. Without it, a file saved by a Windows editor shows every line as changed. For a shared repo, a `.gitattributes` file with `* text=auto eol=lf` does the same for everyone who clones it.
- `delta`: `git diff`, `git log -p`, `git show` and `git add -p` go through delta, with syntax highlighting and line numbers.
- `includeIf`: repos under `~/repos/work/` also read `~/.gitconfig-work`, so they can use a different email. Create it with `git config --file ~/.gitconfig-work user.email "you@company.com"`, and skip the block if you don't split work and personal repos.

`git config --list --show-origin` shows every setting and the file it came from.

For repos you clone over HTTPS, Linux Git has nowhere safe to keep your login. In WSL, if Git for Windows is installed, borrow its credential manager, which stores the login in Windows:

```bash
git config --global credential.helper \
    "/mnt/c/Program\ Files/Git/mingw64/bin/git-credential-manager.exe"
```

The backslash before the space is needed, because Git runs the helper through a shell.

### SIGNED COMMITS

Anyone can put your name and email in a commit. A signature proves it came from you, and GitHub marks signed commits as Verified. The config above already turns signing on for commits and tags, so until there is a key, every commit fails. Generate one with GPG:

```bash
gpg --quick-generate-key "Your Name <you@example.com>" ed25519 sign 2y
gpg --list-secret-keys --keyid-format=long
```

The key ID is the part after `ed25519/` on the `sec` line, and it goes into `signingkey` in `~/.gitconfig`. Copy the public key and add it on GitHub under Settings -> SSH and GPG keys -> New GPG key:

```bash
gpg --armor --export <key-id> | pbcopy
```

The email in the key has to match a verified email on your GitHub account, or commits show as Unverified. GPG asks for the key's passphrase when you sign, and gpg-agent, the background process that holds unlocked keys, remembers it for 10 minutes, 2 hours at most. VS Code's Commit button has no terminal to ask in, so its commits fail once the agent forgets. Make it last a workday in `~/.gnupg/gpg-agent.conf`, then run `gpgconf --kill gpg-agent`:

```text
default-cache-ttl 28800
max-cache-ttl 28800
```

After that, unlock the key once in the morning with any signed commit, or `echo test | gpg --clearsign > /dev/null`. If signing fails with `Inappropriate ioctl for device`, `GPG_TTY` is missing from `~/.bashrc`. If no prompt shows up at all, GPG may be trying to open a graphical one. Pinentry is the small program that asks for the passphrase, and adding `pinentry-program /usr/bin/pinentry-curses` to the same `gpg-agent.conf` makes it ask in the terminal. Before the key expires in two years, extend it with `gpg --quick-set-expire <fingerprint> 2y` and upload it to GitHub again.

If that's more setup than you want, Git 2.34 and newer can sign with your SSH key, with no passphrase cache and no expiry. Replace the `signingkey` line and add one more:

```ini
[user]
    signingkey = ~/.ssh/id_ed25519.pub
[gpg]
    format = ssh
```

Then add the same public key on GitHub again as a New SSH key with key type Signing Key. A key added for logging in doesn't count. Checking signatures locally with `git log --show-signature` needs a trusted keys file in `gpg.ssh.allowedSignersFile`. GitHub doesn't need it.

## WRAPPING UP

Part 1 gave Windows a real Linux next to it, with code on the right file system and VS Code and Windows Terminal wired in. This part made that Linux feel like home: a shell that remembers, a prompt that knows where you are and Git that signs and diffs the way you want. From here on it's your machine, and it should feel like one.
