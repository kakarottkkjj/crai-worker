---
name: kernel-hook-recipes-kpm
description: KernelPatch (KPM) kernel-level hook recipes for Android emulator/KernelSU: inline hooks, syscall hooks, hiding root/files, SSL capture without userspace agents.
---

# KPM kernel hook recipes (kernel-first, no Frida)
Tools in VM: /tmp/re-tools/kp/ (kptools, kpuser, kpimg, demo-hello.kpm, demo-inlinehook.kpm, demo-syscall.kpm). KernelPatch docs: github.com/bmax121/KernelPatch.

- Load: kpcmd load <module.kpm> or kpatch; list: kpcmd list. Root: su -c 'kpcmd list'.
- Skeleton: hook ih for inline hook of exported kernel func; p_hook_syscalln for syscall pre/post; use KPM_HOOK/KPM_UNHOOK; log via pr_info; return 0 to allow.
- Recipes:
  - SSL capture: inline hook ssl_write/ssl_read in libssl or 	ls1_enc in kernel TLS; copy buf to /data/local/tmp/kpm_ssl.log.
  - File hide: hook fs_getattr/ilp_open for path containing 'magisk','kernelsu','frida' -> return -ENOENT.
  - Root hide: hook accessat/stat on /system/bin/su, /data/adb/ksu; hide /proc/modules entries.
  - Syscall filter: hook sys_ptrace -> allow only self; log anti-debug probes.
  - Credential capture: hook sys_openat on shared_prefs/keystore paths to log.
- Build on VM: kptools -l -i <target-binary> inspect; compile module with NDK/clang; pack with kptools -p/kpimg; test boot crai-emu start-ksu; verify su -c 'dmesg | tail'. 
- Caveats: kernel 6.1.23-android14 (KMI android14-6.1); KPM must match kernel; module load via KernelSU+KernelPatch; if load fails check dmesg; never use Frida as substitute.
