---
name: crack-pitfalls-handbook
description: Field handbook of typical half-baked crack failures and how to beat or honestly report them: signature/cert checks inside native libs after repack, server keys vs payload keys, missing native engine, ABI/native-bridge on x86_64 emulator, encrypted assets (VMProtect), server-authoritative logic. Rule - with a test key/token ALWAYS try the ORIGINAL apk on rooted device first; never declare a key useless without testing.
---
# Crack pitfalls handbook
## 1. "Repacked APK cannot load native lib" - signature/cert check inside .so
- Symptom: original runs, repack crashes/UnsatisfiedLinkError; libupx.so or similar checks cert CN/SHA256 of signing cert inside native.
- Do NOT rebuild to keep cert (no private key needed). Bypass the CHECK instead:
  a) KPM inline hook / LSPosed: hook PackageManager.getPackageInfo(GET_SIGNATURES)/getPackageArchiveInfo or the JNI/native function that compares cert -> return original signature bytes/hash.
  b) Ghidra/IDA: find cert hash string (e.g. CN=Cat Release 937BF6CF) -> xref -> patch compare branch (ARM64) -> repack with own key.
  c) Patch PackageManager signature only if app does not verify APK bytes hash.
- Also check check against installer/signature source: /proc/self/maps apk path, PackageManager, asset signature files.

## 2. Keys: server key != payload key
- A user-provided test key (TG handle etc) usually authenticates to the hack server: lets app call server, download drivers/assets. It is NOT the AES key for assets/drivers/*.sh, font_cache.bin etc (those may be VMProtect/virtualised and decrypted by native engine after server response).
- ALWAYS test the key first: run the ORIGINAL (unmodified) APK on rooted emulator/device, enter key, capture traffic (KPM SSL hook/eBPF), see what server returns. Only then judge. After server returns driver, trace how native engine decrypts it (dump RAM, hook at decrypt).
- If original APK native engine cannot run on x86_64 emulator (arm64-only lib): check ro.dalvik.vm.native.bridge; install libndk_translation / libhoudini (KernelSU module) to run arm64; if truly impossible report it explicitly with evidence and propose real arm64 device.

## 3. Native engine removed / _nonative builds
- If you stripped native libs to bypass crash, the server key becomes useless - the engine that calls server is gone. Go back: keep libs, bypass the blocking check instead.

## 4. Infeasibility - say it straight (never fake success)
State clearly 'KHONG crack duoc vi ...' with evidence when:
- logic fully server-authoritative (client patch only cosmetic; UI fake),
- decryption key never present locally (server-derived/TEE/keystore/attestation),
- response signatures / Play Integrity / mTLS cannot be forged,
- APK is only a shell/launcher (WebView/loader) that downloads real app/DEX from server (need capture what it downloads),
- missing splits/OBB/assets, or heavily VMProtect/whitebox with anti-tamper beyond available time,
- license account/device bound and server re-checks.
Distinguish: [VERIFIED working] / [client-only change, server not proven] / [INFEASIBLE: reason]. No silent half-delivery.

## 5. Loose ends checklist
- Split APK/base only -> need configs+libs; OBB/assets; ABI arm64 vs x86_64.
- Anti-debug/root/hook -> kernel-first (KPM/LKM/eBPF) per kernel-hook-recipes-kpm.
- Always rebuild: apktool b -> zipalign -> apksigner; test launch & logcat (ui-automation-verify).
- Save offsets/patch diff + backup; deliver signed APK + scripts + honest report.
