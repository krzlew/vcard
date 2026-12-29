---
layout: layouts/post.njk
pageNumber: P216
extensionText: "216: POWERSHELL FOR BASH USERS"
title: "PowerShell for people who live in bash"
number: 216
date: 2026-12-30
tags: [POWERSHELL, BASH, CLI, WINDOWS]
summary: PowerShell 7 passes objects, not text - a dozen examples that take effort in bash and are boring in pwsh, from APIs without jq to parallel health checks and Azure and AWS inventory
permalink: /blog/powershell-for-bash-users/
---

PowerShell 7 runs on Windows, Linux and macOS, and its commands pass each other objects instead of text, so you never count columns or write `awk '{print $3}'` again. If you live in bash, here are a dozen examples - APIs without jq, duplicate files, parallel health checks, Azure and AWS inventory - that take effort in bash and are boring in PowerShell.

Top five processes by memory, in bash:

```bash
ps aux --sort=-%mem | head -6 | awk '{print $11, $6}'
```

You're counting columns, `head -6` is really "5 plus the header", and the flags only work on GNU `ps`. The same thing in PowerShell:

```powershell
Get-Process |
  Sort-Object WorkingSet -Descending |
  Select-Object -First 5 Name, WorkingSet
```

`Get-Process` is a cmdlet, PowerShell's name for a built-in command, and it doesn't print anything. It hands real process objects to `Sort-Object`, which sorts them by a property called `WorkingSet`, and only the last step turns them into a table for your eyes. No step ever parses text.

Most people know PowerShell as the odd Windows shell with long `Verb-Noun` commands. It shipped in 2006 and came built into Windows 7, along with its editor, PowerShell ISE. It clicked for me around version 4.0, back in IT support and administration, when remoting and scripting let me run Office 365, Windows Server and SQL Server from one console. Then WSL brought a real Linux and bash into Windows, and PowerShell Core 6.0 went cross-platform. As a devops engineer I treated it as a second Azure CLI, until mixing WSL2 with Windows programs and services made me rediscover it.

This post is written for PowerShell 7.7, the current release (7.7.1, out since 8 December 2026). Everything except the two 7.7 features near the end also runs on 7.5 and later. Install it with `winget install Microsoft.PowerShell` on Windows or `brew install powershell` on macOS, then run `pwsh`.

## NO MORE JQ

### AN API IS JUST OBJECTS

```powershell
$repo = 'PowerShell/PowerShell'
$url = "https://api.github.com/repos/$repo/releases"
$releases = Invoke-RestMethod $url
$releases | Select-Object -First 4 tag_name, published_at
```

```text
tag_name published_at
-------- ------------
v7.7.1   12/8/2026 7:29:32 PM
v7.6.11  12/8/2026 7:28:16 PM
v7.7.0   11/10/2026 8:18:47 PM
v7.6.10  11/10/2026 8:16:48 PM
```

`Invoke-RestMethod` parsed the JSON for you, and `published_at` came back as a real date you can compare and sort, not a string.

Now change only the last step. `$releases | Export-Csv releases.csv` gives you a spreadsheet, `| ConvertTo-Html > releases.html` a web page, `| ConvertTo-Json` JSON again. The data never changes shape, only the output does.

### ANY CLI THAT SPEAKS JSON JOINS THE PARTY

Plenty of tools have a `-o json` or `--json` flag. Pipe that into `ConvertFrom-Json` and you're back in object land:

```powershell
$pods = kubectl get pods -A -o json | ConvertFrom-Json
$pods.items |
  Group-Object { $_.status.phase } |
  Select-Object Count, Name
```

That's every pod in the cluster, counted by phase. You don't need a jq filter, and the same `Group-Object` works on anything.

### GREP THAT REMEMBERS WHERE IT FOUND THINGS

```powershell
Select-String -Path ./logs/*.log -Pattern 'ERROR' |
  Group-Object Filename |
  Sort-Object Count -Descending |
  Select-Object Count, Name
```

```text
Count Name
----- ----
    2 api.log
    1 web.log
```

Every match `Select-String` returns knows its file name, line number and the matched text. You don't need `grep -c` and `sort -rn` here, and file names with spaces can't trip anything up.

## THINGS THAT WOULD BE A SCRIPT IN BASH

### DUPLICATE FILES IN THREE LINES

```powershell
Get-ChildItem -Recurse -File |
  Get-FileHash |
  Group-Object Hash | Where-Object Count -gt 1
```

Hash every file, group by hash, keep the groups with more than one member. Add `| ForEach-Object { $_.Group.Path }` to get just the paths of the identical files.

### WHAT'S EATING MY DISK, BY FILE TYPE

```powershell
Get-ChildItem -Recurse -File |
  Group-Object Extension |
  Select-Object Name, Count, @{
    Name = 'MB'
    Expression = {
      $sum = ($_.Group | Measure-Object Length -Sum).Sum
      [math]::Round($sum / 1MB, 1)
    }
  } |
  Sort-Object MB -Descending |
  Select-Object -First 5
```

The `@{ Name = ...; Expression = ... }` part is a calculated property, a column you define on the fly. Here it adds up the sizes of all files in each group.

### CHECK 50 ENDPOINTS IN PARALLEL

```powershell
Get-Content urls.txt | ForEach-Object -Parallel {
  try {
    $r = Invoke-WebRequest $_ -TimeoutSec 5 -SkipHttpErrorCheck
    $status = $r.StatusCode
  } catch { $status = 'down' }
  [pscustomobject]@{ Url = $_; Status = $status }
} -ThrottleLimit 20
```

```text
Url                         Status
---                         ------
https://example.invalid     down
https://github.com          200
https://learn.microsoft.com 200
```

`-Parallel` runs the block on up to 20 threads at once, with no `xargs -P`, no `&` and `wait`, and no temp files to collect results. Each thread returns an object, and they all land in one table.

## ONE SHELL FOR EVERY SYSTEM

### YOUR CLOUD, SAME COMMANDS

Azure and AWS both publish official PowerShell modules (installable packages of cmdlets, here `Az` and `AWS.Tools`), and they return objects too. You install them once with `Install-PSResource Az.Resources` or `Install-PSResource AWS.Tools.EC2`, then sign in with `Connect-AzAccount` or your usual AWS credential profile. Count your Azure resources by type:

```powershell
Get-AzResource |
  Group-Object ResourceType |
  Sort-Object Count -Descending |
  Select-Object -First 5 Count, Name
```

And your EC2 instances by state:

```powershell
(Get-EC2Instance).Instances |
  Group-Object { $_.State.Name.Value } |
  Select-Object Count, Name
```

Look at the second half of each pipeline. It's the same `Group-Object` and `Select-Object` you just used on log files and disk usage. Once you learn those few commands, they work on files, HTTP responses, Kubernetes pods and cloud resources alike.

### EVERYTHING IS A DRIVE

```powershell
Get-ChildItem Env:          # environment variables
Get-ChildItem Function:     # functions in your session
Set-Location Cert:\CurrentUser\My   # certificates (Windows)
Set-Location HKLM:\SOFTWARE         # registry (Windows)
```

PowerShell treats environment variables, functions, the certificate store and the registry as drives you can `cd` into and list. You browse all of them with the same commands you use for folders.

### ALL OF .NET, ONE BRACKET AWAY

```powershell
$ips = [System.Net.Dns]::GetHostAddresses('github.com')
$ips.IPAddressToString
[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes('hi'))
```

PowerShell runs on .NET, so any .NET class is available straight from the prompt. DNS lookups, base64, regex, crypto - when there isn't a cmdlet, there's a class.

### THE CLASSICS ARE STILL THERE

Windows itself now ships `tar` (built on libarchive's bsdtar, so `.tar.gz`, `.zip` and `.7z` work) and the real `curl`. In PowerShell 7, typing `curl` runs that curl. The old trap where `curl` was secretly an alias for `Invoke-WebRequest` only exists in Windows PowerShell 5.1.

## SMALL THINGS YOU'LL LIKE

Bash habits that just work:

```powershell
npm test && git push       # push only if tests pass
$port = $env:PORT ?? 8080  # default if not set
$mode = $IsWindows ? 'win' : 'unix'
```

`Get-Error` shows the last error as a full object - the exception type, the message, the inner exceptions and where it happened - instead of a red wall of text.

`Show-Markdown README.md` renders Markdown in the terminal.

New in 7.7: `New-Guid` now gives you version 7 UUIDs, which sort by creation time and make good database keys, and `New-TemporaryDirectory` does what its name says.

## DRY-RUN ANYTHING WITH -WHATIF

Before running a command that deletes or changes things - your own, or one an AI agent wrote for you - add `-WhatIf`. Most cmdlets that change state support it:

```powershell
Get-ChildItem ./logs -Filter *.log -Recurse |
  Remove-Item -WhatIf
```

```text
What if: Performing the operation "Remove File"
  on target "/home/me/app/logs/api.log".
What if: Performing the operation "Remove File"
  on target "/home/me/app/logs/web.log".
```

(Lines wrapped and paths shortened to fit.) Nothing is deleted. You see exactly what would happen, then decide.

The same objects make PowerShell output easy for agents to read. `ConvertTo-Json` turns any of it into JSON, so an agent never has to guess which column is which:

```powershell
Get-Process -Id $PID |
  Select-Object Name, Id, CPU |
  ConvertTo-Json
```

```json
{
  "Name": "pwsh",
  "Id": 49916,
  "CPU": 0.56282
}
```

## "BUT DO-WHATEVER IS SO VERBOSE"

It is, on purpose, in scripts. Scripts are read more often than they're typed, and `Get-ChildItem` tells the next reader exactly what happens. At the prompt you type the short form, and Tab fills in command names, parameter names and often their values:

```powershell
gci -r -File | group Extension |
  Sort-Object Count -desc | select -f 5
```

On Linux and macOS, PowerShell deliberately doesn't define `ls`, `cat`, `sort`, `ps`, `cp` or `rm` as aliases, so your native tools keep working as you expect.

The `Verb-Noun` naming is also what makes PowerShell guessable. You don't need to know a command exists to find it:

```powershell
Get-Command -Noun *Secret*
Get-Command -Verb Test
Get-Help Invoke-RestMethod -Examples
```

Run `Update-Help` once after installing to download the full help, including examples.

## THE IDEA IS OLDER THAN YOU THINK

None of this is an accident. In 2002, Jeffrey Snover wrote the Monad Manifesto, the design document that became PowerShell. His complaint about the classic Unix pipeline was that each tool fetches data, processes it and then flattens it into text, so every following tool has to rebuild what was thrown away. The approach, he wrote, "uses pipelines to perform prayer-based parsing of text streams," and a footnote spells it out:

> Prayer based parsing is when you parse the text and pray that you got it right. e.g. Cut off the first 3 (or was it 4?) lines, cut out column 30-40 (assuming that those spaces are not tabs)...

His answer was short: "Instead of piping unstructured text, we pipe .Net objects." More than twenty years later, that one decision is why every example above is a few lines long.

So parse less, pray less.
