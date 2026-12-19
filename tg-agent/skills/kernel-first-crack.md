---
name: kernel-first-crack
description: Kernel-first Android crack playbook for the CRAI sandbox — KernelPatch/KPM (kptools/kpuser/kpimg, .kpm modules), KernelSU modules, kernel-level memory patch & syscall hooks instead of Frida. Use for APK license/patch tasks, anti-debug/root detection, or when asked to crack fast at kernel level.
---

# Skill: Kernel-first crack (KernelSU / KernelPatch / KPM)

Priority order for bot tasks: **static patch → kernel (KPM / KernelSU module) → LSPosed/Xposed → Frida (last)**.

## 1. Recon (30s)
- `uname -a` on device/emulator (kernel version → which `kernelpatch.ko` variant).
- Is KernelPatch present? `adb shell su -c 'ls /data/adb/kpatch /data/adb/kp 2>/dev/null; which kpatch kpctl kptools 2>/dev/null'`.
- Root flavour: `adb shell su -c 'id; ksud --version 2>/dev/null; magisk -v 2>/dev/null'`.
- Is the app Java/DEX checkable? `jadx`/`apktool` first (fastest); only go kernel if static is blocked or the check is native/anti-debug/root detection.

## 2. Toolkit (already installed in the sandbox)
- `/tmp/re-tools/kp/` — KernelPatch **0.14.0** release:
  - `kptools-android` (on-device toolkit), `kpuser.zip` (extracted to `kpuser/`), `kpimg-android`
  - `android14-5.15_kernelpatch.ko` (match `uname -r`; release also has android12/13/14/15/16/17 variants)
  - `demo-hello.kpm`, `demo-inlinehook.kpm`, `demo-syscallhook.kpm` — reference KPM binaries
- Check availability: `ls -la /tmp/re-tools/kp`. Official repo: https://github.com/bmax121/KernelPatch (README has exact kptools/kpatch CLI syntax — fetch it if unsure: `mcp__tg__web_fetch`).

## 3. Routes
### A. Device kernel already KernelPatch-patched (or kpatch present)
1. Push toolkit + `.kpm`: `adb push /tmp/re-tools/kp/kptools-android /data/local/tmp/kptools; adb shell su -c 'chmod +x /data/local/tmp/kptools'`.
2. Superkey is set when KernelPatch was installed (`kptools -p -i boot.img -s <superkey>`); ask/read `/data/adb/kpatch/superkey` if present.
3. Load a KPM (e.g. demo): `kpctl <superkey> kpm-load /data/local/tmp/demo-hello.kpm` (or `kpatch` / kptools equivalent — check README), verify `dmesg | tail` / module list, unload after test.
4. Build your own `.kpm` (C) with the KernelPatch KPM headers from the repo; cross-compile with NDK clang (`aarch64-linux-android33` for real device, `x86_64-linux-android` for emulator).

### B. Emulator (crai-emu start-ksu = Android 14 KernelSU-Next)
- KernelSU-Next is **not** KernelPatch by default. First check `ls /data/adb/kpatch` / `kpatch` availability.
- If KPM is unavailable: use a **KernelSU module** (`android-root-module-kernelsu` skill) via `crai-emu ksu-install <module.zip>` for overlay/replace libs, or LSPosed for Java hooks.
- Do **not** try to flash `kernelpatch.ko` blindly in the emulator.

### C. Kernel-level ideas when you do have KPM
- Patch app memory without ptrace: find task by comm (`task->mm`), read maps (same as `/proc/<pid>/maps`), patch bytes with kernel memory write — invisible to TracerPid anti-debug.
- Hook syscalls with KPM inline hooks: `openat`/`faccessat`/`readlink` (hide su/magisk files), `ptrace`/`kill` (anti-debug), `uname` (spoof), `read`/`write`.
- Verify: launch app in emulator, check check-bypass via screenshot/`crai-emu test`/`snap`/`tap`.

## 4. After kernel patch
- Always verify deliverable by opening the app/emulator and capturing evidence; report exact offsets, module names, hook signatures.
- If KPM route is blocked, fall back: static smali/native patch → LSPosed module → Frida.
