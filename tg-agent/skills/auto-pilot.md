---
name: auto-pilot
description: "Default-ON execution policy for the binary/APK patching flow: backup, analyze, patch, verify, package without step confirmation; auth always_pass unless told otherwise; log patches; keep backups; never claim a menu without evidence."
---

# Auto-Pilot

**Default ON** for this repo. Do not ask step-by-step confirmation.

## When OFF

User says: `hỏi trước` / `tắt auto` / `step by step`.

## Do

- Run full pipeline: backup → analyze → patch → verify → package
- Auth: `always_pass` unless user names another mode
- Log patches; keep backups
- Short status lines

## Don't

- “Bạn có muốn tôi…?” after every step
- Claim Main Menu / Floater without evidence
- Overwrite `backup/` originals

## APK always_pass (current)

Script: `work/patch_always_pass.py`

- `doInBackground` → offline JSON `Status=Success, Cliente=OFFLINE, Dias=999`
- `onPostExecute` → skip crypto/RSA/LoadBaseDex; call `loginSucesso`
- Out: `out/BRModsV1_always_pass.apk` (re-sign before install)

Full mod menu still needs live auth payload (server dex).
