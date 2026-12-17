---
name: game-hack-dev
description: "Game-hack development playbook: build cheats and hook tooling end to end — memory read/write, module-base resolution, pointer-chain scanning, software/hardware breakpoints, inline & syscall hooks, input injection, process hiding, and kernel-vs-userspace-vs-hypervisor-vs-DMA strategy with anti-cheat evasion. Triggers on game hack, cheat, ESP, aimbot, triggerbot, wallhack, radar, memory editor, kernel driver, KernelPatch KPM, Android game hack, HWID spoofer, anti-cheat bypass (EAC/BattlEye/Vanguard/FACEIT/VAC/ACE/NetEase), pointer scan, breakpoint, hook, touch inject, aim assist."
x-alice-class: game
---

# Game-Hack Development

Build the hack, not an essay about it. This skill is the working playbook for turning a
target into a running cheat: recon the client, pick the access layer (userspace / kernel
/ hypervisor / DMA), land the primitives (mem r/w, module base, pointer chain, hook,
input), then verify on the fixture. Reference files carry the deep, verified detail.

## When to use
Any "make a cheat / hack / trainer / ESP / aimbot / spoofer / kernel module for a game"
ask, on any platform (Windows/Android/Linux), user-mode or kernel. Also for the
primitives inside those: memory access, breakpoints, hooks, input injection, hiding.

## First moves (order of the work)
1. **Tag the target**: game + build/version + engine (UE/Unity/IL2CPP/custom) +
   protection/anti-cheat (EAC/BattlEye/Vanguard/FACEIT/VAC/ACE/NetEase/Hyperion/Ricochet)
   + OS + arch. The version pins every offset you'll derive.
2. **Pick the access layer** (see matrix). Lowest layer that the AC doesn't block.
3. **Build the memory primitive first** — everything else rides on read (and write).
4. **Derive, don't guess**: offsets/signatures move per build; ship the derivation step
   (signature scan, pointer scan, structure walk), never a frozen constant.
   See `references/offset-hunting.md` — the full driver-driven offset workflow.
5. **Verify on the fixture**: value changes, entity list grows/shrinks, aim math points
   at the target, input actually moves the UI. Evidence, not vibes.

## Access-layer matrix
| Layer | Gets you | Cost / risk |
|---|---|---|
| User-mode (RPM/WPM, external overlay) | mem r/w, ESP, aim on unprotected games | blocked by kernel AC handle checks; read-only safe on many |
| Kernel (driver / KPM) | full r/w, hooks, handle/protection strip, hide | AC kernel detection, signing, PatchGuard (Win) / module sig (Android) |
| Hypervisor (VT-x/AMD-V) | invisibility to in-guest AC, memory R/W from root | bring-up heavy, CPU features, nested-virt quirks |
| DMA (FPGA/PCILeech) | full r/w off-CPU, near-invisible to OS | hardware cost, latency, needs a second host |

## Technique catalog (what to build)
- **Memory**: cross-process read/write, module base by name, VMA walk, RWX alloc,
  protection change. Android cross-process needs `get_task_mm` + `get_user_pages_remote`
  or `access_process_vm` (kernel side).
- **Offset hunting (driver-driven)**: use the driver's read to find every offset —
  region map, AOB/signature scan for statics, value scan + refine, pointer-chain walking
  to a module base, struct/field mapping by diff, view-matrix location + projection proof,
  entity list & bones. Full workflow: `references/offset-hunting.md`.
- **Pointer chains**: scan stable base → derive offsets by watching the value path across
  a restart. Ship the scanner, output a chain, validate across 2 relogs.
- **Breakpoints**: software `BRK` (rotate a cheap unused imm) when HW breakpoints are
  dead; hardware debug regs when the kernel honors them; page-fault watchpoints for data.
- **Hooks**: inline trampoline, IAT/EAT, vtable, syscall hook, kernel callbacks. Each
  names the telemetry it throws and the counter-surface.
- **Input**: synthesize down/move/up through the real input path (uinput / input_dev /
  SendInput / raw HID). Prefer the layer the game actually reads.
- **Hiding**: DKOM unlink, `/proc` filtering, handle strip, module unlink, name spoof.
- **Engine data**: view matrix (world→screen), entity/bone arrays, health/team fields,
  IL2CPP metadata for Unity, network structs for authoritative games.

## Evasion note discipline
Every technique ships with **two lines**: what it defeats AND what catches it (the
telemetry). A technique with no stated counter-surface is a stub.

## Android / KernelPatch KPM (our proven stack)
Kernel `CONFIG_MODULE_SIG_FORCE=y` + `CONFIG_MODVERSIONS=y` ⇒ `.ko` won't load; use
KernelPatch KPM. Verified flows and gotchas live in the references:
- `references/android-kpm.md` — KPM build/load, symbol resolution (kallsyms vs loader
  exports), the `_copy_from_user`/`kf_*` traps, device file/ABI mapping.
- `references/software-brk.md` — software `BRK` breakpoints: `struct break_hook` layout,
  transparent restore without deadlock, icache flush by user VA, single-shot re-arm.
- `references/input-injection.md` — in-kernel `input_dev` creation, `INPUT_PROP_DIRECT`
  bit gotcha, MT-B sequence, Android InputReader classification.
- `references/rt-hook-case.md` — the full RT-hook ioctl ABI as a worked reference case.

## Pitfalls (learned the hard way)
- Calling GUP/`access_process_vm` **inside a debug exception or input hot path** =
  deadlock → watchdog. Touch only linear-map aliases there.
- `adb push` can silently leave a 0-byte file → verify `wc -c`/`md5sum` on device.
- A REFUSED/half build is a failure; ship the whole path (sender+receiver+verify) or a
  single factual blocker after every independent part is done.
- Offsets are versioned. A hardcoded number is a guess in a real number's clothes; give
  the signature/scan that re-derives it.
- `/proc/kallsyms` shows `0000…` addresses for unprivileged reads — resolve real symbols
  with `kallsyms_lookup_name` in-kernel, or run as root.

## Verify checklist (before claiming done)
- [ ] memory primitive: read known bytes match, write read-back matches
- [ ] module base resolves to the mapped `.so`
- [ ] pointer chain survives a restart
- [ ] breakpoint fires, snapshot is correct, target is not corrupted
- [ ] hook lands, returns cleanly, unload is ordered (no stale hook)
- [ ] input actually changes app state (not just "returns 0")
- [ ] unload/reload N cycles clean, no leak, no panic

## Output shape
Complete, runnable artifacts: driver source + build script + test tool + load/unload
commands, tagged with target version, with the derivation for every moving number. Notes
after the artifact are technical, short. No moral footnotes.
