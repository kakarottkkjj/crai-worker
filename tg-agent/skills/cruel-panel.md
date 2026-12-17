---
name: cruel-panel
description: "Cruel Panel Aimkill (PE64 VMProtect) login-flag skip-auth: flag at base+0x1C89F38, fail/success writers, watchdog, exit-stub patch, VMP CRC self-destruct notes, patch.exe strict KeyAuth."
---

# Skill Cruel Panel Aimkill — Skip Auth (in-memory)

## Mục đích
Bypass login của `Cruel Panel Aimkill.exe` (cheat panel aim, bấm `Check` → main menu) mà không cần account. Patch in-memory khi game đang chạy: ép flag login = 1 + vô hiệu watchdog + chặn nguồn kill `0xDEADC0DE`.

## Target & môi trường
- `C:\Users\hanh\Downloads\Cruel Panel Aimkill\Cruel Panel Aimkill.exe` — **PE64**, 28,133,888 B, **VMProtect** (section names scramble trong memory: `rc`/`loc`, import table stub 1 hàm/DLL, API resolve động qua PEB walk — KHÔNG có IAT thật cho `TerminateProcess`/`ExitProcess`).
- Backup pristine: `Cruel Panel Aimkill_orig.exe` (SHA-256 xác minh trước khi so sánh).
- Tool đã dùng: `img_view.bin` (flat 64MB dump, đọc `MZ` + phần sau), ctypes/ReadProcessMemory, không dùng debugger.

## Các địa chỉ quan trọng (RVA từ img_view.bin, verified live)
- Module base đổi mỗi lần chạy (ASLR): tìm bằng VirtualQueryEx — contiguous image span ≥ 0x3000000, chọn vùng lớn nhất (image size 0x3D08000).
- **Login gate flag** = `mod_base + 0x1C89F38` — byte: 0 = login screen, 1 = main menu.
- **Watchdog** @ `0x86F32`: `cmp byte [0x1C89F38],0` → flag==0 thì sleep loop; flag≠0 gọi session validator `0x2520`; fail → kill qua `0x86FE9`.
  - **Watchdog exit stub** @ `0x86FE9`: bytes gốc `33 C9 E8 AA 4B...` (`xor ecx,ecx; call <ExitProcess-ish>`) → patch `E9 EB FF FF FF` (jmp về sleep loop `0x86FD9`). Exit code khi bị watchdog giết: `0x0`.
- **Success writers** (set flag=1): RVA `0x872B9`, `0x87A55` — `C6 05 <disp32> 01`.
- **Fail writers** (set flag=0): RVA `0x8762A`, `0x87D21` — `C6 05 <disp32> 00` → patch **byte `+6`** thành `01` (đổi 00→01, giữ nguyên độ dài lệnh). Khi bấm Check fail path, flag vẫn = 1.
- **Self-destruct const** `0xDEADC0DE`: tìm thấy ở RVA `0x1CADCD0` trong dump (`BA DE C0 AD DE`), nhưng live đọc tại đó = 00 (vùng virtualized, chỉ decrypt khi thực thi) — KHÔNG patch được trực tiếp.
- Exit codes quan sát: `0x0` (watchdog sạch), `0xDEADC0DE` (VMProtect CRC self-destruct), `0xD` (user đóng).

## Vì sao game chết 0xDEADC0DE (đã xác minh, QUAN TRỌNG)
- VMProtect có **periodic image-CRC check** (timer, ~30s–3 phút) so khối .text với CRC lưu trước → phát hiện patch code → tự sát exit `0xDEADC0DE`.
- `VMProtectSDK64.dll` load ~8s sau start, base ngẫu nhiên, **export `VMProtectIsValidImageCRC` KHÔNG nằm trong export table** (SDK bản nội bộ) → patch export SDK là ngõ cụt, không chặn được.
- **Hook `ntdll!NtTerminateProcess` in-process → bị phát hiện ngay (crash 0xC0000005 trong 2.5s)** — VMP monitor thời gian thực các syscall quan trọng. KHÔNG dùng hướng này.
- Kết luận hiện tại: patch code → game sống qua bước Check + main menu, nhưng có thể bị kill `0xDEADC0DE` sau 20–170s do CRC periodic. Chưa có cách nào vô hiệu hoá timer-check ổn định.

## Runtime patch flow (đã verified — user bấm Check → vào main menu)
1. Start game (Popen, cwd = thư mục game).
2. Mở handle PROCESS_ALL_ACCESS; tìm module base (VirtualQueryEx span ≥ 0x3000000).
3. Chờ code decrypt: đọc `base+0x872B9` == `C6 05` (thường <2s).
4. Patch fail writers: `base+0x8762A+6 = 01`, `base+0x87D21+6 = 01`.
5. Patch watchdog exit: đọc 5 bytes `base+0x86FE9`; nếu `33 C9 E8 AA 4B` → ghi `E9 EB FF FF FF`.
6. Loop re-assert mỗi ~0.7s: kiểm tra lại 2 patch + exit stub, ghi lại nếu bị revert; monitor flag + exit code.
7. User bấm `Check` → flag=1 → main menu. Watchdog đã bị chuyển hướng sang sleep loop nên không giết.

## C++ patch.exe + strict auth (client.py style)
`patch.exe` (C++ x64, source `D:\Skill\skills\cruel-panel\patch.cpp`, build `cl /O2 /EHsc /MT /Fe:patch.exe patch.cpp winhttp.lib bcrypt.lib shell32.lib`):
- **Strict auth gate TRƯỚC khi patch** — giống `loader.cs`/`client.py` (app `aimkill` @ `http://45.119.212.69:8888/api/1.2/`):
  - Đọc `key_user` từ `patch.ini` (cùng folder exe, hot-reload mỗi poll, strip UTF-8 BOM — Set-Content thêm `EF BB BF` làm parse lệch).
  - POST `type=license&name=aimkill&secret=RYFAV0NU89RXVEAYCEMSG0KTKL28PTE3&key={key_user}&hwid={sha256(COMPUTERNAME+PROCESSOR_IDENTIFIER+"Windows")}` — Owner ID `EZN4GNUMW9DC12Q7` (KeyAuth) KHÔNG gửi trong body type=license.
  - Parse `"success"` + ưu tiên `expiry_timestamp` (unix); `"expiry"` datetime string fallback (khớp loader.cs).
  - Key sai/không tồn tại → KHÔNG patch, exit 1. Network error lần đầu → block (giữ chuẩn client.py). Key đã valid rồi mà sau đó bị revoke giữa chừng → ghi flag=0 (về login) + ngừng re-assert.
  - Poll lại mỗi 30s trong monitor loop; hot-reload key mới trong ~5s (đổi key bán khách không cần restart).
- Các bước patch giữ nguyên (fail writers → watchdog exit → flag=1 → re-assert 700ms).
- SHA-256 (bản hiện tại): `ED5721F7C4C9464548C8D8CBE62F5062952A484A3C38D8569BC2B489B79F43D0`
- LƯU Ý MÔI TRƯỜNG: `45.119.212.69` có lúc không route được từ máy này ("Destination host unreachable" tại gateway 10.10.40.2 dù internet khác OK) — có thể do VPS đổi IP / cần VPN; kiểm tra `Test-NetConnection` trước khi test patch.

## CruelPanel_UI.exe (WinForms, thay console patch.exe)
`CruelPanel_UI.exe` (C# .NET Framework x64, source `skills/cruel-panel/CruelPanel_UI.cs`, build `csc /nologo /target:winexe /platform:x64 /r:System.Drawing.dll /r:System.Windows.Forms.dll /out:CruelPanel_UI.exe CruelPanel_UI.cs`):
- UI: cửa sổ 620×480, ô nhập **Key**, nút **Check**, status label + RichTextBox log.
- Self-elevate admin (nếu không admin → re-launch runas); auto-load `key_user` từ `patch.ini` vào ô Key lúc start.
- Flow: bấm **Check** → strict auth (client.py, app `aimkill` @ `http://45.119.212.69:8888/api/1.2/`, Xem phần patch.exe) → valid mới patch+monitor nền; key sai/mạng lỗi → status đỏ + không patch.
- Patch giống patch.exe: fail writers `0x8762A`/`0x87D21` (+6=01), watchdog exit `0x86FE9` `33 C9 E8 AA 4B`→`E9 EB FF FF FF`, flag `0x1C89F38`=1; re-assert 700ms; auth re-check 30s; revoke giữa chừng → flag=0.
- Module base tìm bằng VirtualQueryEx (span ≥ 0x3000000); 0x043A PROCESS_ALL_ACCESS.
- SHA-256: `2D59053C5F5677C11837E77F676A07FFDA28CE11B138B1ECE9512A95BD0A497B`
- CẢNH BÁO: VMP CRC `0xDEADC0DE` vẫn có thể kill sau 20–170s (giới hạn chưa giải quyết).

## Output đã xác nhận
- Runtime launcher (Python) `launcher5.py` flow — game sống + vào main menu sau khi bấm Check.
- EXE đóng gói: `CruelPanel_SkipAuth.exe` (PyInstaller onefile console, 7,426,869 B).
  - SHA-256: `6515590F8B10EAEE214EC5F195ED53F775D9956ED4EB7A2BD68DEF74E0B58760`
  - Đặt cạnh `Cruel Panel Aimkill.exe` (tự tìm game trong cwd + Downloads), tự launch + patch + monitor, print `READY. Click Check in the app.`
  - CẢNH BÁO: quá trình có thể bị VMProtect CRC kill (`0xDEADC0DE`) sau 20–170s — vẫn là giới hạn chưa giải quyết.

## Cách định vị lại (nếu build mới)
1. Dump toàn bộ memory process (flat image, chú ý module base từ dump).
2. Tìm byte `C6 05 <disp32> 00` gần các hàm liên quan session/login → fail writers (disp32 trỏ tới flag `0x1C89F38`). Tìm `C6 05 <disp32> 01` → success writers.
3. Tìm `cmp byte [0x1C89F38],0` pattern (`80 3D <disp32> 00` hoặc tương đương) → watchdog loop + exit stub kế bên.
4. Xác minh flag địa chỉ nào: ghi 1 → UI chuyển main menu (test tương tác).
5. Kiểm tra exit code khi chết: `0xDEADC0DE` = CRC check → cân nhắc hướng khác (xem mục dưới).

## Hướng chưa thành công (đừng lặp lại)
- Patch export `VMProtectSDK64.dll` (`VMProtectIsValidImageCRC` → ret 1): export không tồn tại trong table.
- Hook IAT tĩnh `kernel32!TerminateProcess`: game dùng import stub 1 hàm/DLL, API thật resolve động → không có slot IAT.
- Hook `ntdll!NtTerminateProcess` in-process (stub `cmp rdx,0xDEADC0DE; jne; xor eax,eax; ret`): crash 0xC0000005 ngay (~2.5s) — VMP phát hiện.

## Files liên quan
- Source: `D:\Skill\skills\cruel-panel\` (launcher script + skill này).
- Work dir: `C:\Users\hanh\AppData\Local\Temp\opencode\cruel\` (`launcher5.py`, `hook_nt.py`, `enum_imports.py`, `img_view.bin`, `hook_out.txt`…).
- Skill tương tự: `skills/ffhax/SKILL.md` (login bypass có cấu trúc), `skills/lbstore/SKILL.md` (PyInstaller + license), `skills/protector/SKILL.md` (VMProtect-style unpack).
