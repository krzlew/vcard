---
layout: layouts/post.njk
pageNumber: P214
extensionText: "214: SSH TIPS AND TRICKS"
title: "SSH tips and tricks: client config, escape sequences and hardening"
number: 214
date: 2026-12-16
tags: [SSH, OPENSSH, UBUNTU, SECURITY]
summary: A ~/.ssh/config that saves typing, the hidden keys that rescue a frozen session, and how to lock down sshd on Ubuntu 24.04 without locking yourself out
permalink: /blog/ssh-tips-and-tricks/
---
If you type `ssh` every day but still write out users, IPs and `-i` flags by hand, this post is for you. It sets up a `~/.ssh/config` that turns long commands into `ssh prod`, shows the escape sequences that rescue a frozen session without closing the terminal, and ends with hardening the SSH server on Ubuntu 24.04 without locking yourself out. It assumes you can already log in to a Linux box over SSH, and nothing more.

## SSH CLIENT CONFIG

Everything in this part goes in `~/.ssh/config`.

### HOSTS, KEYS AND JUMP HOSTS

```text
Host prod
    HostName ec2-1-2-3-4.compute.amazonaws.com
    User ubuntu
    IdentityFile ~/.ssh/aws-prod.pem

Host bastion
    HostName bastion.company.com
    User ec2-user

Host internal
    HostName 10.0.1.10
    User ubuntu
    ProxyJump bastion

Host *.corp
    User ubuntu
    IdentityFile ~/.ssh/company.pem
```

Now `ssh prod` and `ssh internal` replace:

```bash
ssh -i ~/.ssh/aws-prod.pem ubuntu@ec2-1-2-3-4.compute.amazonaws.com
ssh -J ec2-user@bastion.company.com ubuntu@10.0.1.10
```

`ProxyJump` connects to `bastion` first and goes on to `internal` from there. The `*.corp` pattern gives `app01.corp`, `db01.corp` and every other matching host the same user and key.

### TUNNELS AND AGENT FORWARDING

```text
Host db
    HostName db.company.com
    LocalForward 15432 localhost:5432

Host build-box
    HostName build.company.com
    ForwardAgent yes
```

`ssh -N db` makes `localhost:15432` on your machine reach PostgreSQL on `db`. Port 15432 avoids a clash with a Postgres running on your laptop, `-N` skips the remote shell, and `-f` sends the tunnel to the background.

`ForwardAgent` lets you use your local keys on `build-box` without copying them there, for example to `git pull` from a private repo. While you're connected, anyone with root on `build-box` can use your agent to log in as you anywhere your keys work. Forward only to hosts you trust, and never in `Host *`. If you only need to hop through a host, `ProxyJump` is the better choice, because it doesn't expose the agent at all.

### DEFAULTS FOR EVERY HOST

```text
Host *
    ServerAliveInterval 60
    ServerAliveCountMax 3
    ControlMaster auto
    ControlPath ~/.ssh/cm-%C
    ControlPersist 10m
```

The first two lines make the client ping the server every 60 seconds, so NAT routers and firewalls don't drop the connection as idle, and a dead connection is noticed after 3 missed replies instead of hanging forever.

The other three turn on multiplexing. The first `ssh prod` opens a real connection, and every next `ssh`, `scp` or `rsync` to the same host reuses it, skipping the handshake and authentication, so it starts almost instantly. The connection stays open for 10 minutes after the last session closes. `%C` is a hash of the connection details, which keeps the socket path under the ~104 character limit for Unix sockets. If a shared connection gets stuck after a network change, `ssh -O exit prod` closes it.

This block goes at the end of the file. For each option, ssh uses the first value it finds, reading top to bottom, so a `Host *` at the top would win over every specific host below it.

### KEEPING IT TIDY

Once the file grows, split it. Put this line at the very top of `~/.ssh/config` (after a `Host` line it would only apply inside that host block):

```text
Include ~/.ssh/config.d/*
```

and move groups of hosts into files like `~/.ssh/config.d/aws` or `~/.ssh/config.d/customer-a`.

When a host doesn't behave the way you expect, `ssh -G prod` prints its final configuration after all includes, wildcards and overrides, without connecting.

## SSH ESCAPE SEQUENCES

OpenSSH has a few hidden commands you can type during a session. They start with `~` and only work right after Enter, so press Enter first, then the sequence. `~?` lists all of them.

The useful ones:
- `~.` kills the session right away, when the connection hangs, the shell stops responding or a network timeout takes forever.
- `~^Z` (tilde, then Ctrl+Z) suspends ssh and drops you back to your local shell. `fg` brings it back.
- `~#` lists the forwarded connections open right now, for when you started a few `-L`, `-R` or `-D` tunnels and lost track of them.
- `~C` opens an `ssh>` prompt where you can add a forward to a running session without reconnecting, for example `-L 8080:localhost:80`. `-R` and `-D` work too, and `-KL 8080` cancels a forward.

Since OpenSSH 9.2 that prompt is disabled by default and `~C` only prints `commandline disabled`. Turn it back on by adding this line to the `Host *` block from earlier:

```text
    EnableEscapeCommandline yes
```

The rest come up less often:
- `~&` sends ssh to the background after you log out, so open tunnels keep working until they finish instead of holding your terminal.
- `~v` and `~V` lower or raise the client's log level, like `ssh -vvv`, without reconnecting.
- `~R` makes SSH negotiate new encryption keys, handy for debugging or very long sessions.
- `~B` sends a BREAK signal, mostly for serial consoles, network gear and embedded devices.
- `~~` sends a literal `~`, for when you really need one at the start of a line.

## HARDENING SSHD ON UBUNTU 24.04

### START WITH A FRESH KEY

AI has broken all cryptography again this week, so a new key is overdue anyway. Generate one on the P-384 curve and copy it to the server:

```bash
ssh-keygen -t ecdsa -b 384 -C "me@laptop"
ssh-copy-id -i ~/.ssh/id_ecdsa.pub admin@server
```

Joke aside, P-384 is a NIST curve with a bigger security margin than the common 256-bit options, it's the curve the US government's CNSA 1.0 suite required, and every OpenSSH version from the last decade supports it. It isn't quantum-resistant, but neither is any other SSH key type. That part lives in the key exchange, and OpenSSH on Ubuntu 24.04 already defaults to a hybrid post-quantum one (`sntrup761x25519-sha512`), so leave the key exchange settings alone.

### ONE FILE WITH THE SETTINGS

Ubuntu's `/etc/ssh/sshd_config` includes `/etc/ssh/sshd_config.d/*.conf` near the top, and sshd uses the first value it finds for each setting. A file named `00-...` is read first, so it wins over anything a cloud image ships in its own snippets. Every option is described in the [sshd_config man page](https://manpages.ubuntu.com/manpages/noble/man5/sshd_config.5.html).

```sshconfig
# /etc/ssh/sshd_config.d/00-hardening.conf

# no direct root login
PermitRootLogin no

# keys only
PubkeyAuthentication yes
PasswordAuthentication no

# keyboard-interactive can still show a password prompt through PAM
KbdInteractiveAuthentication no
AuthenticationMethods publickey

# only members of this group can log in, even with a valid key;
# add admins, deploy and recovery accounts before enabling it
AllowGroups sshusers

# no forwarding by default, the Match block below allows one tunnel;
# if the host needs none at all, use "DisableForwarding yes" instead
X11Forwarding no
AllowAgentForwarding no
AllowTcpForwarding no
AllowStreamLocalForwarding no
PermitTunnel no

# drop dead clients after ~10 minutes (300s x 2 missed replies)
ClientAliveInterval 300
ClientAliveCountMax 2

# close interactive shells idle for 30 minutes
# (newer OpenSSH calls this type just "session")
ChannelTimeout session:shell=30m
```

Say operators on the management VPN need PostgreSQL on `10.30.0.15:5432`. This block goes at the very end of `/etc/ssh/sshd_config` itself, not in the snippet:

```sshconfig
# a Match block applies to every line after it,
# so keep it after all global settings

# members of ssh-tunnelers (who must also be in sshusers),
# connecting from the VPN subnet
Match Group ssh-tunnelers Address 10.20.30.0/24
    # local forwards only (-L, and -D)
    AllowTcpForwarding local
    # and only to the database
    PermitOpen 10.30.0.15:5432
```

`PermitOpen` limits where tunnels can go, but a user with a shell can run their own forwarder, so a firewall rule is the real boundary.

### WHAT TO LEAVE ALONE

Hardening guides like to lower `MaxAuthTries`, `MaxStartups` and the key exchange list. Keep the defaults. `MaxAuthTries 3` locks out clients that offer several agent keys before the right one. A `MaxStartups` value like `10:30:60` (the default is `10:30:100`) starts dropping new connections once 10 are waiting to log in, which hurts on a shared bastion where connections arrive in bursts. A custom `KexAlgorithms` list can break older clients or drop the post-quantum default. Leave `UnusedConnectionTimeout` unset too, because it can close an `ssh -N` tunnel that's waiting for its first connection.

### CHECK, RELOAD, TEST

```bash
# check the config for syntax errors
sudo sshd -t

# print the settings sshd will actually use
sudo sshd -T | grep -E '^(permitrootlogin|passwordauthentication|allowgroups) '

# alice = an existing member of ssh-tunnelers
# settings for alice from the VPN, expect "allowtcpforwarding local"
sudo sshd -T -C user=alice,addr=10.20.30.14 | grep -E '^(allowtcpforwarding|permitopen) '

# same user from outside, expect "allowtcpforwarding no"
sudo sshd -T -C user=alice,addr=198.51.100.14 | grep -E '^(allowtcpforwarding|permitopen) '

# apply the new config, open sessions stay connected
sudo systemctl reload ssh.service

# only after changing Port or ListenAddress: SSH starts through
# socket activation, so the port comes from ssh.socket
sudo systemctl daemon-reload
sudo systemctl restart ssh.socket
```

Then log in from a second terminal with `ssh -o ControlPath=none admin@server`, so the shared connection from the multiplexing section can't fake a working login, and close the old session only once that login works. If the login fails, fix the config from the old session, or from the provider's console if that's gone too.
