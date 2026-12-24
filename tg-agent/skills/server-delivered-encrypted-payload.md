---
name: server-delivered-encrypted-payload
description: App/game fetches encrypted config or payload from a server and decrypts it in RAM. Workflow: capture traffic (eBPF/KPM SSL hook), locate decrypt routine in .so/DEX, dump plaintext from memory (no Frida), emulate with Unicorn, build fake server.
---

# Server-delivered encrypted payload -> decrypt in RAM

1. Recon: jadx/apktool; grep strings for http(s)/base64/xor/aes; list .so via eadelf -d; run app and logcat (db logcat).
2. Capture: kernel-first — KPM inline hook on SSL_read/SSL_write or eBPF uprobe (see kernel-hook-recipes-kpm). Fallback: mitmproxy + LSPosed module for pinning bypass. Save request/response bodies.
3. Identify cipher: entropy of body; key/iv in DEX/.so or derived from device/response header; look for AES/GCM/ChaCha/XOR constants; trace JNI methods.
4. Decrypt in RAM: /proc/<pid>/mem via su (process_vm_readv), gcore, or KPM module copying buffers at hook point; NEVER rely on Frida (disabled). Dump candidate keys nearby.
5. Emulate: rev-unicorn-debug with ARM64 .so, map memory, call decrypt fn with captured args (or reimplement in Python if small).
6. Verify: db shell su -c '...' compare plaintext; then fake server (nbc-auth-v2-fake-server) returning your payload or patched client reading local plaintext.
7. Deliver patched APK (apksigner) + script + report.
