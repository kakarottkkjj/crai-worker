---
name: ffhax
description: "FFHAX.exe no-key patch (3 signature patches at 0x5b25c, 0x15c7a, 0x15c88), standalone stub patcher appending a .stub section with TLS1.2, UAC and EP jump; 2-layer game/server auth notes."
---

# Skill FFHAX No-Key (ServerKey VIP Bypass)

## Mục đích
Vô hiệu hóa xác thực ServerKey VIP của `FFHAX.exe` (license qua `https://vncheater.com/api/serverkey/auth/encrypted`, KeyAuth-style) bằng 3 patch nhị phân trên chính exe. Kết quả: nhập key bất kỳ (kể cả rỗng), không cần server vẫn vào được — FFHAX tự ép `auth=1` vào game process.

## FFX32.dll game-side auth (đã decompile 2026-07-31)
- `C:\Users\hanh\AppData\Roaming\VIE\FFX32-cd051868.dll` = **PE64 ~6.3MB, packer tùy chỉnh** (section names rỗng, entropy 7.98, section `potpet` RawSize=0 runtime-filled, `.boot` RVA 0xB26000 size 0x4B4800 encrypt). Game Godot 4 DLL (UI login: `##loginPanel`, `##loginBtn`, lucide icons).
- **Unpack tại runtime**: LoadLibrary standalone → unpacker tự decrypt sections 0/1/3/6/11 trong ~3s. `.boot` KHÔNG bao giờ decrypt khi đứng 1 mình (kể cả gọi export `Start`) — decrypt page-by-page chỉ khi game chạy thật. Code auth chính nằm trong `.boot` (signature/key generation) nên chỉ dump được trong game session.
- **Exports giả mạo**: export dir tên `RuntimeBroker.dll`, 2 export `HookProc` (jmp [IAT]) + `Start` (guard `lock cmpxchg`). Ghidra KHÔNG tạo function từ export giả → decompile theo địa chỉ.
- **API resolution bằng FNV-1a hash qua PEB walk** (không có import table, không GetProcAddress): seed khác nhau per string, nhân 0x1000193; `NtTerminateProcess` (ntdll.dll), `TerminateProcess` (kernel32) resolved như vậy.
- **Flow auth (đã decompile, đúng như skill cũ nhận định)**:
  1. `FUN_...bfe060` (RVA 0x7E060): đọc `HKLM\SOFTWARE\Microsoft\Cryptography\MachineGuid` → machine ID (= ownerid).
  2. `FUN_...bf8480` (RVA 0x78480): build body `type=check&sessionid=<s>&name=<n>&ownerid=<machineguid>` → gọi `FUN_...bfd350`.
  3. `FUN_...bfd350` (RVA 0x7D350): HTTP **POST https port 443** qua wrapper "BleurW/1.0" (WinHTTP, virtualized calls `(*(code*)...)`), headers **`x-signature-ed25` + `x-signature-time`** (build từ hằng số stack, không phải string table), TLS pin check, read body. Các string báo lỗi lưu XOR lệch giữa chừng (`mismatc` + byte key).
  4. Parse response tìm chuỗi `success` — có → ok=1, game tiếp tục; không → state=3 (deny).
  5. Fail path → `FUN_...bfcf30` (RVA 0x7CF30): terminate process (NtTerminateProcess exit 1).
- **Kết quả dump/decompile** (folder `C:\Users\hanh\AppData\Local\Temp\opencode\dumper\`):
  - `FFX32_source.c` — 8.9MB, **7245 functions** toàn bộ DLL (Ghidra 12.1.2 headless, script DecompileAll.java).
  - `auth_refs.c` — 5 hàm auth (bfd350/bfcf30/bfe060/bf8480/…2040c).
  - `FFX32_unpacked_fixed.dll` — dump đã patch section table (raw=vaddr) để Ghidra import đúng.
  - Tool: `Dumper.cs` (load+dump), `CallAndDump.cs` (load+gọi export+chờ+dump), Ghidra `DecompileAll.java`/`DecompileAt.java`/`FindAuthRefs.java`.
- **Công cụ cài sẵn**: JDK 21 @ `C:\tools\jdk21\jdk-21.0.12+8`, Ghidra 12.1.2 @ `C:\tools\ghidra\ghidra_12.1.2_PUBLIC` (JAVA_HOME phải set trước analyzeHeadless). Muốn lấy phần code còn thiếu (signature gen trong .boot): dump lúc game thật đang chạy và chờ login UI trigger.

## Cấu trúc auth (đã phân tích, verified)
- **FFHAX.exe**: PE64, C++/MinGW (libstdc++, ImGui), ~24MB, import table thật, `.rsrc` 24MB entropy 7.98 = payload FFInject/FFX32 nén. KHÔNG VMProtect/Themida/UPX. KHÔNG self-integrity check (chỉ có FFXG decoder strings — về game memory, không phải tự-check file).
- **2 lớp xác thực**:
  1. Game-side `FFX32.dll` (inject vào HD-Player/BlueStacks qua VIE) — tự gọi server, hiện status trong login UI (vd `License key has already been used`).
  2. `FFHAX.exe` monitor — đọc `key/status/auth` từ game memory (`keyRVA/statusRVA/authRVA` theo pack layout: `b7590402`/`f545b4c1`/`ffxg93002022`/`legacy_5c045579`), LOGIN edge → chạy validate riêng → nếu ok → `ApplyAuthOnly` (WPM `auth=1` + key + EXP vào game).
- FFHAX còn tự sinkhole `keyauth.win/cc/app` vào hosts (B2) để chặn stock KeyAuth fallback.

## 3 điểm patch (RVA, từng verify bytes gốc)
.text: RVA 0x1000 → file offset 0x600 ⇒ `file_off = 0x600 + (RVA − 0x1000)`

| RVA | Bytes gốc | Patch | Tác dụng |
|---|---|---|---|
| `0x5b25c` | `0F B7 84 24 60 02 00 00` (movzx eax,[rsp+0x260]) | `B8 01 00 00 00 90 90 90` (mov eax,1) | Ép `ok=1` — mọi path (deny/exception/key ngắn/retry hết lượt) đều hội tụ về đây trước khi copy ra return struct `{ok, serverError, msg, ...}` |
| `0x15c7a` | `0F 84 4C 0A 00 00` (je → SKIP empty key) | `90`×6 | Bỏ skip khi `key length == 0` |
| `0x15c88` | `0F 84 67 16 00 00` (je → SKIP same-key) | `90`×6 | Bỏ skip khi key trùng key fail trước — cần vì key rỗng cũng dính nếu prev=0 |

Tổng diff so với gốc: **20 bytes**.

## Cách định vị lại (nếu file mới)
1. Trích string RVAs bằng python + pefile:
   - `ServerKey thread done ok=%d serverError=%d msg=%s key=%s` → xref `lea [rip+..]` trong `.text` → vùng hàm validate (prologue @ `0x5a810`).
   - Flag ok/serverError = word tại `[rsp+0x260]` (deny set `[rsp+0x260]=0`, success set `[rsp+0x260]=1` @ `0x5b968`) → copy ra return @ `0x5b25c`.
   - `LOGIN edge SKIP empty key` → xref `0x166f1`; điều kiện trước đó: `mov r8,[rsp+0x298]; test r8,r8; je <skip>` (key length==0).
2. Patch theo bảng trên, giữ nguyên kích thước lệnh.
3. Static verify: pefile load OK, 18 sections, EP không đổi.
4. **LUÔN build từ bản gốc** (`FFHAX_orig.exe`) — đã từng mất patch `0x5b25c` vì build lại từ file patched cũ (diff 12/20 bytes). Check `diff == 20`.

## Launcher
- `chaycailandausudung.bat` (gốc, cho bản có key thật): admin, kill proc cũ, cleanup hosts/firewall blocks (`FFHAX_SAFE_BLOCK_*`, keyauth/vncheater/zermango), bật TLS1.2 (WinHttp registry), w32tm resync + flushdns, **check HTTPS vncheater.com — ABORT nếu không reach**, launch FFHAX. Log: `%LOCALAPPDATA%\FfhaxSafeRuntime\safe.log`.
- `chay_nokey.bat` (cho bản patch): bỏ bước check server (không cần), giữ kill proc + TLS + DNS + launch.

## Test flow
- Runtime verify (tự động được): chạy exe → process sống 6s+ (không anti-tamper) → RPM đọc 3 RVA patch trong memory đúng bytes → log có `monitor start ... license=serverkey-vncheater` + `passive until LOGIN`.
- Test tương tác (cần user + game): HD-Player/BlueStacks + Free Fire → lobby → login UI → nhập key bất kỳ → LOGIN → kỳ vọng log: `LOGIN trigger` → `thread done ok=1` → `License OK` → `Logged in!` → `setproc READY` + menu hack mở.
- Đã verified: boot + patch memory + passive wait. Bước in-game đang chờ xác nhận.

## Standalone (bỏ hẳn .bat, tự chạy mọi bước launcher)
Build: `D:\Skill\skills\ffhax\stub_patcher.py` — append section `.stub` (0x800, chars 0x60000020) vào FFHAX.exe đã auth-patch → `FFHAX_standalone.exe`. Stub chạy trước EP gốc (jump `lea rax,[rbx+ORIG_EP]; jmp rax`), restore mọi reg + stack trước khi nhảy.

- **Giới hạn loader (0xC1 bug đã học)**: section mới VA phải ≤ SizeOfImage cũ + 1 SectionAlignment. FFHAX: STUB_VA **0x17C2000** (SizeOfImage cũ 0x17C2000, thêm 1 page) + SizeOfImage mới 0x17C3000. Đặt 0x17C3000 → Windows từ chối `ERROR_BAD_EXE_FORMAT (0xC1)`.
- **EP phải trỏ vào code, không phải đầu section**: code stub bắt đầu tại `code_off` (sau vùng strings) → EP = STUB_VA + code_off (0x17C21A0). EP = STUB_VA → chạy vào strings → crash `0xC000001D`/`0xC0000005`.
- **Cân bằng stack bắt buộc**: prologue `push 15 regs + sub rsp,0x20 + sub rsp,0x280` ⇒ epilogue `add rsp,0x280 + pop 14 + lea rax,[rbx+EP] + pop rbx + add rsp,0x20 + jmp rax`. Thiếu `add rsp,0x20` → code gốc chạy sai stack → crash.
- Stub làm: (1) check admin (OpenProcessToken TokenElevation=20); chưa admin → ShellExecuteExW `runas` + ExitProcess; (2) CreateToolhelp32Snapshot + kill `FFHAX.exe`/`FFHAX_Loader.exe`/`FFHAX_block_update.exe`/`FFHAX_allow_update.exe` (skip self); (3) HKLM WinHttp `DefaultSecureProtocols`=0xA00 cả 2 views (0x102/0x202) qua advapi32 load động; (4) jump EP gốc.
- Thunk gọi qua `call qword ptr [rbx+IAT_RVA]` (rbx = imagebase tính bằng `call $+5; pop; sub`).
- String W: advapi32.dll/runas/winhttp path/DefaultSecureProtocols/4 tên proc; String A: RegOpenKeyExW/RegSetValueExW/RegCloseKey.
- Verified runtime (2026-08-02): **admin path** — CreateProcess OK → process sống 6s+ (vào main code), registry set 0xA00 2 views, kill `FFHAX.exe` song song hoạt động. **UAC path** — chạy non-elevated → stub `runas` → user bấm Yes → process elevated chạy, log `safe.log` đầy đủ `monitor start ... passive until LOGIN` → vào FFHAX C++ mode (SeDebug ENABLED). Cả 2 nhánh verified.
- **LƯU Ý môi trường (không phải lỗi stub)**: bản FFHAX.exe 25MB đang dùng có payload bị cắt — FFHAX log `ExtractResource FAIL id=101 err=32` + `FATAL: stock FFInject.exe missing (or only 30MB/27MB dump)` rồi không inject được. Cần FFHAX.exe stock đầy đủ (~30MB) để standalone hoạt động in-game. Standalone chỉ là thay bat — không sửa được payload thiếu.

## Lưu ý
- Game-side FFX32.dll tự validate riêng → status UI trong game vẫn có thể hiện deny (`License key has already been used`) — cosmetic; auth flag do FFHAX WPM nên menu vẫn mở.
- Với game build không khớp pack layout, FFHAX đọc key từ game memory bị rỗng (`key=(empty)` trong LOGIN_EDGE) → chính là lý do phải NOP 2 skip ở trên; key rỗng vẫn qua vì `0x5b25c` ép ok=1.
- Response parse fail (mạng chặn/key sai) → EXP falls vào path `lifetime (far future)` → hết hạn gần như vô hạn.
- Hosts có backup `hosts.ffhax_bak_*` khi bị sửa; restore được bằng `chaycailandausudung.bat` bước 2 (xoá block).
