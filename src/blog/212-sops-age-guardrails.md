---
layout: layouts/post.njk
pageNumber: P212
extensionText: "212: SOPS GUARDRAILS"
title: "SOPS and age: guardrails, part 2"
number: 212
date: 2026-12-03
tags: [SOPS, AGE, TERRAFORM, MAKE]
summary: Making sure secrets files really are encrypted, feeding them to Terraform without a plugin, and putting it all behind one make command
permalink: /blog/sops-age-guardrails/
---
If you already keep encrypted secrets next to your Ansible or shell code with SOPS and age, this post is about the next step: making sure a plain-text file can never slip through, and using the same secrets from Terraform. You will get a verification script that catches both unencrypted files and wrong recipients (the public keys allowed to decrypt a file), a pre-commit and CI setup around it, a small wrapper that hands secrets to Terraform as environment variables, and a Makefile that puts everything behind one entrypoint. It assumes you have SOPS working already, which [part 1](/blog/secrets-sops-age/) walks through.

## RULES THAT TRAVEL WITH THE FILE

The first guardrail is in `.sops.yaml`. Match files by name, not by folder:

```yaml
creation_rules:
  - path_regex: \.sops\.(ya?ml|json|env)$
    age: age1firstpersonpublickey
```

A rule like `path_regex: secrets/.*` works until someone runs `git mv secrets/db.yaml config/db.yaml`. The file now matches no rule. An already-encrypted file still opens, because it carries its own recipients, but a plain one you move before encrypting fails with `no matching creation rules found` and stays in plain text. With a name-based rule the file keeps its rule wherever it goes.

The `age:` list is flat on purpose: any one of the listed keys can decrypt. SOPS also has `key_groups`, which splits the key so that several people must agree before a file decrypts. That is wrong for a small team where anyone should be able to work alone.

## A CHECK THAT KNOWS WHAT ENCRYPTED MEANS

The hook in part 1 only checks that a file looks encrypted. There is a second way to get it wrong: you add a teammate to `.sops.yaml` and forget to run `sops updatekeys`. The files are encrypted, but not for the person you just added, and they find out when decryption fails. A better check compares the recipients inside each file with the ones in `.sops.yaml`:

```sh
#!/usr/bin/env bash
# Fail if a *.sops.* file is plaintext or has the wrong recipients.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

recipients() { grep -oE 'age1[0-9a-z]{20,}' "$1" | sort -u | paste -sd, -; }

expected=$(recipients .sops.yaml)
status=0

while IFS= read -r f; do
  if ! grep -Eq '^sops:|"sops":|^sops_mac=' "$f"; then
    echo "PLAINTEXT: $f"; status=1; continue
  fi
  if [ "$(recipients "$f")" != "$expected" ]; then
    echo "DRIFT: $f (run: make secrets-rekey)"; status=1
  else
    echo "ok: $f"
  fi
done < <(git ls-files '*.sops.*' | grep -vx '.sops.yaml')
exit $status
```

It reads tracked files, so it works the same in a hook and in CI. The `grep -vx '.sops.yaml'` matters: the pattern `*.sops.*` also matches `.sops.yaml` itself, because the star can match nothing. Without that line the check fails on your own config on every run.

I tried it in a scratch repo. A plain `*.sops.yaml` prints `PLAINTEXT` and exits 1. After I added a second key to `.sops.yaml` without re-encrypting, the file printed `DRIFT`. After `sops updatekeys -y` it went back to `ok`. The check compares the recipient lists inside each file, which are not secret, so it never decrypts anything and needs no private key. That is why it runs in CI.

## WIRING IT UP

You can call the script from a plain git hook as in part 1, but pre-commit, a tool that runs a list of checks before each commit, makes it easier to share and combine with other checks:

```yaml
repos:
  - repo: local
    hooks:
      - id: sops-encrypted
        name: secrets files are encrypted
        entry: scripts/verify-sops-encrypted.sh
        language: script
        pass_filenames: false
        always_run: true
  - repo: https://github.com/gitleaks/gitleaks
    rev: v8.30.0
    hooks:
      - id: gitleaks
  - repo: https://github.com/pre-commit/pre-commit-hooks
    rev: v6.0.0
    hooks:
      - id: detect-private-key
```

`always_run: true` is needed because the script looks at the whole repository, not at the files you are committing, so it should run even when none of them match a pattern. gitleaks scans for secrets that are not in a SOPS file at all, and `detect-private-key` catches a pasted key.

Two small additions make leaks harder. Put `keys.txt` and `*.agekey` in `.gitignore`, so the private key cannot be added by a careless `git add -A`. And run `make secrets-verify` in CI as well, because hooks live on each machine and `--no-verify` skips them.

Keep the hook list short. A pre-commit config that fails on a fresh clone, or takes a minute, teaches everyone to skip it, and then it protects nothing.

## TERRAFORM

Terraform has a third-party SOPS provider, but I do not use it. Its data source reads the decrypted values into Terraform itself, so every secret passes through Terraform's own data layer, and you add another plugin to the path your credentials travel. Terraform reads provider credentials and variables from the environment, so passing them in as environment variables is enough.

The obvious tool for that is `sops exec-env`, but it only accepts flat key-value files. Point it at a nested file like this one:

```yaml
db:
  password: ENC[...]
  user: ENC[...]
```

and it stops with `cannot use complex value in environment; offending key db`. Nested files are the useful ones, because the Ansible vars plugin turns `db:` into a neat dictionary. So I flatten them myself, in a small wrapper that decrypts, exports `DB_PASSWORD` and `DB_USER`, and runs the command you give it:

```sh
#!/usr/bin/env bash
# usage: sops-env.sh secrets.sops.yaml command [args...]
set -euo pipefail
file=$1; shift

while IFS= read -r line; do
  key=${line%%=*}
  export "$key=$(printf %s "${line#*=}" | base64 -d)"
done < <(
  sops decrypt --output-type json "$file" | python3 -c '
import sys, json, base64
def walk(node, prefix=""):
    if isinstance(node, dict):
        for k, v in node.items():
            yield from walk(v, prefix + k + "_")
    else:
        yield prefix[:-1].upper().replace("-", "_"), str(node)
for k, v in walk(json.load(sys.stdin)):
    print(k + "=" + base64.b64encode(v.encode()).decode())
'
)
exec "$@"
```

The secrets exist only in the environment of the child process. They are never on a command line, where `ps` would show them to every user on the machine, and never in a temporary file. Each value is base64-encoded between Python and bash, so a value with a newline in it, like a PEM key, comes through intact. I checked that with a two-line value and one that contains `=` and a space.

The loop splits `KEY=value` with parameter expansion on purpose. The obvious way, `IFS='=' read -r key value`, silently strips a single `=` from the end of the last field, and that is exactly what base64 padding looks like: `ab` encodes to `YWI=`, and `read` hands you `YWI`. I reproduced it in bash 3.2, and a decoder that insists on padding rejects the result. Roughly a third of values end in a single `=`, so a wrapper can work for weeks and then break on one particular password. `${line%%=*}` and `${line#*=}` split on the first `=` and touch nothing else.

To call Terraform, map the flattened names to the `TF_VAR_` prefix it reads:

```sh
./sops-env.sh vars/db.sops.yaml bash -c '
  export TF_VAR_db_password="$DB_PASSWORD"
  exec terraform "$@"' _ plan
```

One limit applies to any approach. If a resource argument uses a secret, Terraform writes that value into its state file in plain text. Put `*.tfstate*` in `.gitignore`, mark the variables `sensitive = true` so they stay out of plan output, and if you use remote state, make sure the storage is encrypted and tightly restricted.

## ONE ENTRYPOINT: MAKE

By now there are four ways to run things: `sops`, a verify script, a wrapper for Terraform and the Ansible commands. Nobody remembers the exact invocation of all of them, so I put them behind a Makefile:

```make
SHELL := /bin/bash
.DEFAULT_GOAL := help
SECRETS := vars/db.sops.yaml

help: ## Show this help
	@grep -hE '^[a-zA-Z0-9_-]+:.*## ' $(MAKEFILE_LIST) \
	  | awk 'BEGIN{FS=":.*## "}{printf "  %-16s %s\n", $$1, $$2}'

secrets-edit: ## Edit the encrypted secrets file
	sops $(SECRETS)

secrets-rekey: ## Re-encrypt every secrets file for the current recipients
	git ls-files '*.sops.*' | grep -vx '.sops.yaml' | xargs -n1 sops updatekeys -y

secrets-verify: ## Fail if a secrets file is plaintext or has wrong recipients
	scripts/verify-sops-encrypted.sh

tf-plan: secrets-verify ## terraform plan with secrets injected
	cd terraform && ../scripts/sops-env.sh ../$(SECRETS) terraform plan
```

Ansible gets a target the same way, running `ansible-playbook` from the folder that holds your `ansible.cfg`. The vars plugin then decrypts what it needs, and the target does not have to handle secrets at all.

Three things make this worth the trouble. `make help` lists every command, generated from the `##` comments so it cannot drift from the file. `tf-plan` depends on `secrets-verify`, so Terraform will not even start while a secrets file is in the wrong state. And your hook and CI call the same targets that people type, so a check that passes locally means the same thing in CI.

## WRAPPING UP

Encryption protects a file at rest. What happens after decryption, in a log, a state file or a command line, is up to you, and the safest setup is the one where the careful route is also the shortest one to type.
