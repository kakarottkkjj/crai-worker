---
name: cheat-loader-android
description: "Build a self-contained Android game-cheat package in the VT-PUBGM loader style: one self-extracting .sh that drops tools, loads a KernelPatch KPM kernel module, and runs an interactive memory-scan menu against the game process. Prioritizes DRIVER-FIRST REALTIME DUMP (read the live process, dump the resident metadata image or scan the il2cpp class/field structure graph) over static file RE. Covers the loader format (gzip payload, tail -c byte-skip), the KPM ioctl menu tool, kpctl load chain, offset hunting (value scan / refine / pointer chain / AOB), and device deploy. Triggers on cheat loader, self-extracting cheat .sh, VT-PUBGM style, KPM cheat menu, KernelPatch game hack, android cheat package, driver cheat menu, rt_hook menu, realtime dump, memory dump via driver, il2cpp structure dump, value scan cheat, memory scan menu."
x-alice-class: game
---

# cheat-loader-android — VT-style self-extracting cheat package

Ship a game cheat the way the paid ones ship: **one file**, self-extracting, loads a kernel
module, opens a menu. This skill is the reproducible pipeline. Every number here was proven
on a real device (Redmi Note 7 / lavender, kernel 4.19, KernelPatch KPM, target Unity IL2CPP
game) — see `references/loader-pattern.md` for the verified transcript.

## The shape (what "VT-PUBGM style" means)

A single `.sh`:

```
#!/system/bin/sh
... trap cleanup ...
SKIP=<byte length of this header>
tail -c +$((SKIP + 1)) "$0" | gzip -dc > "$RUN_PATH"   # extract
chmod 700 "$RUN_PATH"; sh "$RUN_PATH" "$@"             # run
exit $?
#---BIN_DATA---#
<gzip of the payload script (binary here)>
```

Payload (runs as root) drops embedded tools, loads the KPM, execs the menu:

```
kpctl <superkey> kpm-load <module>.kpm    # load kernel module
exec ./menu                              # interactive cheat menu
```

The menu reads/writes the game process through the **KPM ioctl ABI** (kernel does the memory
access); region map from `/proc/<pid>/maps`.

## Files to produce (the deliverable set)

| file | role |
|---|---|
| `menu.c` | native arm64 interactive menu: base / regions / read / val / refine / ptr / dump / write |
| `build_menu.sh` | NDK aarch64 clang build → `build/menu` |
| `pack.py` | embed `{menu, module.kpm, kpctl}` as base64 into the payload, gzip, prepend header → `X.sh` |
| `X.sh` | the shipped single-file loader |
| `README.md` | recon + usage + verified results |

Templates for all of these live in `assets/` — copy, fill the ABI constants, build, test.

## Steps (end to end)

1. **Recon the target.** `ps -A | grep <pkg>` → pid; `/proc/<pid>/maps` → engine libs. Determine
   engine: `libunity.so`+`libil2cpp.so` = Unity IL2CPP; `libUE4.so` = Unreal; `libmono.so` =
   Unity Mono; Lua libs = Lua. This sets where field offsets come from (see step 6).
2. **Confirm the KPM read primitive.** Load the module, do one cross-process read at a known VA
   (`menu base` maps-vs-ABI cross-check). If both agree and ELF magic reads back, the access
   layer is live.
3. **Write the menu** (`assets/menu.c`). It opens any valid fd (`/dev/null`) — the KPM hooks the
   ioctl syscall globally, so the fd is just a handle. Commands: base, regions, read, val,
   refine, ptr, dump, write. See `assets/menu.c` for the working skeleton.
4. **Build** with NDK: `clang --target=aarch64-linux-android33 -O2 -I<kpm_header_dir> menu.c -o menu -lm`.
5. **Pack** with `assets/pack.py`: embeds menu + `.kpm` + `kpctl` as base64, builds the payload
   script, gzips it, prepends the header with the computed `SKIP`. Output = one `.sh`.
6. **Ship the offsets as derivation, not constants — and go realtime first.**
   With a driver you read the live process, so **prefer dumping from RAM over static file RE**:
   - **Realtime dump (first move).** Search all readable maps for a known anchor string (a
     literal you can read in the decoded asset). If a contiguous image is resident (base has
     the format magic) → dump that region through the driver and run the dumper on the **RAM
     image** (no decryptor needed). If strings are scattered and no magic exists → the engine
     decoded metadata into **runtime structures**; scan the class/field graph instead
     (IL2CPP `Il2CppClass`→`FieldInfo.offset`). Full method: `references/realtime-dump.md`.
   - **Static file RE (fallback).** Only when RAM holds nothing useful. `Il2CppDumper` on
     `global-metadata.dat`, etc. Encrypted/obfuscated files are a last resort.
   - **Number cheats** need neither: `val` → change in-game → `refine` → `ptr` to a
     `module+RVA` anchor; proves the chain on the live game.
7. **Test on device** (root, game running): `adb push X.sh /data/local/tmp/` then
   `adb shell su -c 'sh /data/local/tmp/X.sh'`. Feed menu commands via `printf '...\n' | sh X.sh`
   to drive it non-interactively. Verify: extraction, KPM load, one regions dump, one value scan
   with a known count, one pointer resolve.

## Gotchas that cost hours (all verified)

- **`tail -c +$((SKIP+1))`, not `sed '1,/^#---BIN_DATA---#$/'`.** toybox `sed` on Android rejects
  the `$`-anchored strip regex (`bad pattern … $`). `tail -c` with a byte offset is binary-safe
  and shell-portable. The packer computes `SKIP` = exact header byte length and pads the number
  to a fixed width so the header length never shifts.
- **`SKIP` is 1-based for `tail -c +N`.** Header occupies bytes `1..SKIP`; first payload byte is
  `SKIP+1`. `tail -c +$((SKIP+1)) "$0"` starts exactly at the gzip magic.
- **`kpctl kpm-load` needs root and the superkey.** Idempotent-ish: re-load may error "already",
  so `|| true`. Module unload is by name (`kpm-unload <name>`).
- **Push drops the exec bit.** `chmod 755` after any `adb push` (the loader does this for its own
  extracted tools; your manual pushes need it too).
- **`adb push` intermittently writes 0 bytes.** Verify `wc -c` / `md5sum` on device for any
  payload you pushed manually.
- **Obfuscated IL2CPP metadata is not a block cipher** (corrected — it's often just XOR'd
  tables + plaintext data): entropy stays 4–6 bits/byte, string-literal DATA reads plaintext,
  header/offset tables are `^0x66`. But the real point is **don't fight the file — dump
  realtime**: search all readable maps for an anchor string via the driver, then either dump the
  resident image (if the magic/sane header is at base) or scan the class/field structure graph
  (if strings are scattered, no magic). Method: `references/realtime-dump.md`. Value-scan cheats
  need none of this.
- **Search ALL readable maps, not only `rw`** — file-backed `r--` and anon regions hold the
  metadata; an rw-only scan silently misses it. Re-check `pidof` each step: a dead game makes
  `find` look like "not found".
- **VT's own binary is packed** (VT-Protector, 8.00-entropy tail, fake ELF layout, entry → zeros,
  online license server). Don't try to lift its internals — copy the *loader architecture* only.

## Verify checklist (before calling it done)

- [ ] `X.sh` extracts to a runnable payload on the target device (toybox) — no `sed`, uses `tail -c`
- [ ] KPM loads via `kpctl` through the payload, not a pre-existing session
- [ ] `menu base` shows maps base == KPM ABI base for at least one module
- [ ] `menu regions` lists rw maps with sane sizes
- [ ] `menu val <type> <known> <budget>` returns a hit count and writes `hits.txt`
- [ ] `menu refine` narrows correctly after the value changes
- [ ] `menu ptr <addr>` resolves at least one holder, `[static] module+RVA` when it can
- [ ] single-file `.sh` ships; running it from a clean state reproduces every result above

## Output shape

Ship the full file set (menu.c, build script, pack.py, X.sh, README) — tagged with target
package, engine, kernel, KPM version. Offsets ship as derivation steps (`val→refine→ptr`,
signature scan, chain), never bare constants. State exactly which cheats are live (number scan)
vs blocked (structured, needs metadata decrypt) on the target build.

See `references/loader-pattern.md` for the VT analysis + verified device transcript,
`references/realtime-dump.md` for the driver-first realtime dump method (preferred over static
RE), and `assets/` for copy-ready templates.
