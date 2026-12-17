---
name: protector
description: "Loader_prot multilayer protector: importless PIC .prot stub (PEB resolve, anti-debug, LCG64 XOR decrypt .text, CRC32-IEEE verify, restore protection, jump original EP). Config table and traps (CRC32C vs IEEE, streq reg clobber, VP arg order)."
---

# Skill Loader_prot (Multilayer Protector Importless)

## Mục đích
Đóng gói `Loader.exe` thành `Loader_prot.exe`: thêm section `.prot` chứa stub assembly importless (PIC, tự resolve API runtime) làm entry point. Stub: chống debug (PEB/timing) → giải mã `.text` (LCG64 rolling XOR) → verify CRC32 → restore protection → nhảy EP gốc. Code + dữ liệu nằm tại `skills/protector/` (stub.asm, protect.py, Loader_prot.exe).

## Build
```
ml64 /c /Fo"D:\Skill\protector\stub.obj" stub.asm
python protect.py "C:\Users\hanh\Downloads\hanh\loader\Loader.exe" "D:\Skill\protector\stub.obj" "D:\Skill\protector\Loader_prot.exe"
```
- ml64 (BuildTools KHÔNG tồn tại): `C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Tools\MSVC\14.44.35207\bin\Hostx64\x64\ml64.exe`
- Output: `Loader_prot.exe` ~400,896 bytes. Tham số input là bản gốc chưa protect.

## Kiến trúc PE output
- ImageBase `0x140000000`, EP gốc `0x4799C`, `.text` rva `0x1000` / size `0x496AF` (enc region = min(vsize,rsize)).
- `.text` rva 0x1000 ↔ raw offset 0x400. `.prot` rva `0x66000` ↔ raw offset `0x61800`.
- `DllCharacteristics 0x8160 → 0x8120` (DynamicBase cleared) ⇒ loader delta = 0, reloc no-op ⇒ CRC in-memory = CRC file.
- `.prot` characteristics: `0x60000020` (CODE|EXECUTE|READ). `0xE0000020` (WRITE) CHỈ dùng khi debug breadcrumb — nhớ revert.

## Stub flow (stub.asm)
1. **L0**: module base qua PEB (`gs:[60h]` → +0x10 ImageBaseAddress → r13).
2. **L5 importless**: PEB→Ldr→InLoadOrderModuleList tìm `kernel32.dll` (so sánh tên wide-case-insensitive) → r14 = base → `getexport` resolve `ExitProcess` (stash [rsp+58h]), `GetProcAddress` (r12), rồi qua GetProcAddress lấy `VirtualProtect` (rbx), `FlushInstructionCache` (rbp).
3. **L1 anti-debug PEB**: BeingDebugged (+02h), NtGlobalFlag (+0BCh & 0x70), Heap Flags (+70h) / ForceFlags (+74h) & 0x70.
4. **L2 timing**: rdtsc delta loop, threshold `0x40000000` → debugger.
5. **L3 decrypt**: VP .text→WRX(0x40) → loop xor `key0 & 0xFF` từng byte, update `key = (key*key1 + C) & mask` — **xor TRƯỚC update key** (khớp `lcg_bytes`).
6. **L4 CRC**: `crc32mem` bitwise IEEE poly `0xEDB88320` so với cfg `+28`.
7. **restore**: VP lại .text→`0x20` (PAGE_EXECUTE_READ) → FlushInstructionCache(-1, .text, size) → pop hết reg + `jmp rax` tới EP gốc (`r13 + cfg[+08]`).
8. **selfdestruct**: fail bất kỳ → ghi fail code (ecx) vào `fail_slot` → ExitProcess(fail code) hoặc hang nếu ExitProcess chưa resolve.

## Config table (cfg, protect.py patch theo magic)
@ magic `0xE6F5D4C3B2C1F47A` (+40 end magic `0xE7119A3CE04E4445`):

| Off | Size | Field |
|---|---|---|
| +08 | Q | orig_ep_rva |
| +10 | I | text_rva |
| +14 | I | text_size |
| +18 | Q | key0 (odd) |
| +20 | Q | key1 = A (odd) |
| +28 | I | crc_expected |
| +2C | I | str_rva (unused) |
| +30 | I | str_size (unused) |
| +34 | I | str_key (unused) |
| +38 | Q | mask = 0xFFFFFFFFFFFFFFFF |

LCG constant C = `0x14057B7EF767814F` (cả stub lẫn protect.py). key0/key1 random `|1` mỗi build, key1 gọi là "A" (nhân).

## Debug runtime (process) — readslot.py / peek.py / poller.py
- OpenProcess 0x10 (VM_READ) → ReadProcessMemory .prot `0x140066000` 0x600 bytes → `find(magic)` → đọc slots/cfg.
- **Slots đọc ĐÚNG**: `fail_slot` @ **cfg-56** (`an_ExitProcess` 12B + fail_slot = 68B → ALIGN 8). Dữ liệu trước cfg: `...an_FlushICache | an_ExitProcess (12B) | fail_slot (8B) | [debug slots] | cfg`. Sai offset 8B → đọc nhầm "Process" (đuôi ExitProcess) — đừng kết luận nhầm.
- Fail codes (ecx): 1 PEB base, 2 Ldr, 3 module list, 4 DllBase, 5 kernel32, 6 ExitProcess, 7 GetProcAddress, 8 FlushICache, 9-13 anti-debug, 14 timing, 15 cfg, 16 VP fail, 17 CRC fail.
- VirtualQueryEx (0x410 handle): `.text` phải `0x20` sau restore, `0x40` trong lúc decrypt.
- Verify file-side decrypt (không cần chạy): đọc cfg từ raw `[0x61800:]` với `'<QIIQQI'` từ `m+8` + mask `'<Q'` `m+0x38` → decrypt raw `[0x400:0x400+size]` → so `zlib.crc32` với crc_expected.

## Các bẫy ĐÃ học (rất quan trọng)
1. **`crc32` instruction = CRC32C (Castagnoli, poly 0x11EDC6F41) — KHÁC zlib CRC32 IEEE (0xEDB88320)**. Stub phải tự tính bitwise/bảng; dùng hardware instruction → fail 17 ngay cả khi decrypt đúng 100% (verify: memory .text crc match nhưng stub trả `0x1D2C4CE5` ≠ `0xCD6FA32D`).
2. **streq KHÔNG được dùng r8b/r9b làm scratch** — r9 = functions table base trong getexport (`lea r9,[r13+r11]`); clobber r9b làm `[r9+idx*4]` đọc lệch → resolve ra hàm khác (vd GetMaximumProcessorGroupCount rva 0x22B00 thay vì GetProcAddress 0x1B200 → rbx=1 → AV). Dùng **r10b/r11b**.
3. **Restore VP phải gọi với `rcx=rdi(addr)/rdx=rsi(size)` như lần đầu** — build cũ hoán args (`rcx=size, rdx=addr`) → VirtualProtect(lpAddress=0x496AF, dwSize=0x140001000,...) → **487 ERROR_INVALID_ADDRESS** (GetLastError 0x1E7). Triệu chứng: VP lần 1 (0x40) pass, lần 2 (restore) fail — ngoài ra VirtualProtectEx từ ngoài với cùng args vẫn pass (gây nhiễu).
4. **`mov ecx,15` fail-code clobber rcx** — load `esi = text_size` TRƯỚC khi set ecx (stub line 185-188).
5. **DynamicBase phải clear** (protect.py làm sẵn) — giữ delta=0 để CRC in-memory = CRC file.
6. **Debug breadcrumb cần `.prot` WRITE** (0xE0000020) — fail_slot writable mới ghi được; xong nhớ revert.
7. **Process liveness KHÔNG đủ** — sd_hang (`jmp $`) cũng "ALIVE"; phân biệt bằng CPU time (hang = busy loop 100%) hoặc `.text` protection đã restore.

## Test flow
- Build → Start-Process → 800ms: ALIVE → dump slots/fail_slot → VirtualQueryEx `.text` = 0x20 → process sống 13s+ mem ~26MB (Loader chạy EP gốc) → PASS.
- Đã verified đầy đủ (2026-08-03): resolve ✓, VP ✓, decrypt ✓ (memory .text 300,719 bytes khớp orig 100%), CRC ✓, restore ✓, EP jump ✓.

## Verified output
- `D:\Skill\protector\Loader_prot.exe` — full flow PASS (process sống, .text = 0x20 sau restore).
- Bản build cuối cùng luôn là bản clean (không breadcrumb, .prot = 0x60000020).
