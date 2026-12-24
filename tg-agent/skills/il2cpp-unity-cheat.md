---
name: il2cpp-unity-cheat
description: Unity IL2CPP game cheat workflow (Linux/Android emulator): dump metadata, resolve class/field/method offsets, hook native with KernelPatch KPM/LSPosed (no Frida), wire mod menu toggles, verify effects.
---
# Unity IL2CPP cheat (kernel-first)
1. Locate files: `lib/arm64-v8a/libil2cpp.so`, `assets/bin/Data/Managed/Metadata/global-metadata.dat` (or split config); OBB may hold them.
2. Dump: Il2CppDumper / Cpp2IL / Dumper-7 (Windows) -> dump.cs with offsets (RVA), string literals, metadata usage. Record Unity version + metadata version.
3. Base: `libil2cpp.so` load base from `/proc/<pid>/maps` or `dl_iterate_phdr`; check dump offsets = module-relative.
4. Static patch: hex-patch instructions in .so (e.g. change `MOV W0,#0` return, NOP condition) with real ARM64 encodings; keep backup.
5. Runtime hook (preferred kernel-level): KernelPatch KPM inline hook at RVA (`kptools`/KPM module; see kernel-hook-recipes-kpm) OR LSPosed native hook. Do not use Frida.
6. Find target funcs: dump.cs names like GetGold, AddMoney, CanUse, TakeDamage; check signature via Ghidra/IDA; cross-check strings/xrefs.
7. Mod menu: LSPosed Java module or native ImGui overlay (mod-menu-native-imgui); each toggle calls the hook/sets a static value; verify actual value change in UI/logcat.
8. Verify with ui-automation-verify + crack-quality-gate: launch, enable each toggle, see effect, restart app.
