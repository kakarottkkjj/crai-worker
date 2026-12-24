---
name: remote-config-cheat-loader
description: Game hack/cheat tool fetches remote config, signed license or encrypted native payload from a server. Workflow: intercept, extract signing key, fake response, MITM or patch verification, keep kernel-first.
---

# Remote-config / signed cheat loader

1. Identify endpoints: strings/curl in app or .so, okhttp logs, mitm with eBPF/KPM TLS hook (kernel-hook-recipes-kpm).
2. Dump the verifier/decryptor: jadx for Java; ida/ghidra/r2 for .so (arm64); locate HMAC/AES/RSA/Ed25519 verify (pk-client-key-vs-server-forgery).
3. Extract key from RAM: su + /proc/<pid>/mem, gcore, or KPM hook at verify call; note keys may be derived/obfuscated.
4. Two routes: (A) fake server serving your payload + valid signature if key recovered (nbc-auth-v2-fake-server); (B) patch verify branch in smali/.so (apktool/arm64 patch) — document offsets.
5. Local overrides: su -c hosts redirect or iptables DNAT to localhost:8080 fake; trust user CA via system store (APatch/KernelSU module) or LSPosed pinning-bypass module.
6. Rebuild/sign (apksigner); test on emulator (crai-emu start-ksu), capture logcat; deliver APK + fake server + report.
