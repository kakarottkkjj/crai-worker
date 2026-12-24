---
name: memory-only-dex-dump
description: Dump DEX/JAR/native payload that only exists decrypted in RAM at runtime (no Frida). Process: su /proc/<pid>/mem, gcore, KPM module dumps, carve dex magic, rebuild APK.
---

# Memory-only DEX / native dump (no Frida)
App decrypts dex/so in memory (packers: pairip, nmmp/dex2c, custom loaders).
- Root: crai-emu start-ksu -> su -c id uid 0.
- Dump: (1) su -c 'cat /proc/<pid>/maps' find rw/x regions; (2) gcore/gdb -p or su -c 'dd if=/proc/<pid>/mem skip=... count=... | ...'; (3) KernelPatch KPM hook on mmap/read to copy plaintext to /data/local/tmp; (4) ev-dex-dumper tooling.
- Carve: python scan for dex\\n035/dex\\n037..magic, align header, dump .dex; for ELF scan \\x7fELF.
- Rebuild: pktool d base apk; copy dex/so; add libs path in AndroidManifest; rebuild+sign pksigner; verify classes via jadx; check checksum/signature checks.
- Verify: install patched APK; app boot without loader; compare method code. Deliver dex/zip + patched APK + report.
