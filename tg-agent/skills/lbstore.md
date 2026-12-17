---
name: lbstore
description: "dump_lbstore PyInstaller (Python 3.14) license bypass: replace verify_license code object by class-consts index, ASCII-ize string consts to avoid charmap crash, rebuild marshal with py -3.14, keep TOC/ulen rules, exe-name anti-rename."
---

# Skill: LbStore Skip Auth (dump_lbstore.exe)

## Target
`C:\Users\hanh\Downloads\dump_lbstore.exe` — FiveM Resource Dumper & Decryptor launcher.
- PyInstaller onefile (Python 3.14, pyvers=314, pylib=`python314.dll`), PE stub 0x0-0x45200, archive start 0x45200.
- Size 171,975,436 bytes. SHA-256: `36F1821A7C2A8833AABF6126D13C3ED68B89F6BD9E68B11E835DC6BE66ED61C4`.
- Original backup: `C:\Users\hanh\Downloads\lbstore_backup\dump_lbstore_orig.exe` (byte-for-byte gốc).

## Archive layout
- Cookie `MEI\014\013\012\013\016` tại cuối file; format `!8sIIII64s` (magic, archive_length, toc_offset, toc_length, pyvers, pylib_name).
- CArchive TOC entry: `!IIIIBc` (entry_length, offset, data_length, uncompressed_length, compression_flag, typecode) + name padded: `name_length = len(name)+1` (null), pad sao cho `entry_length % 16 == 0`.
- 874 entries: 861 `b`, 6 `s`, 5 `m`, 1 `z` (PYZ.pyz), còn lại OPTION.
- PYZ.pyz (typecode `z`, cflag=0): header 12 bytes = `PYZ\0` + pymagic(4) + toc_offset(4 BE); TOC = marshal dict name -> (typecode, offset, length); entries là zlib nén từng module code object. NSPKG (typecode 3) không có blob.
- `license_system` module: NẰM TRONG PYZ (marshal code object).
- `auto` module (main script): KHÔNG trong PYZ — là CArchive entry typecode `s`, cflag=1 (zlib nén marshal code object).

## Auth flow (auto.py ~line 1153)
```
license_check = license_sys.verify_license()
if license_check['valid']:  -> main menu
else: print LICENSE REQUIRED -> input license key -> activate_license()
```
- `verify_license` (license_system.py:379): load_license() → validate key → `check_license_type` → trả `{'valid': bool, 'message': str, 'type': str}`.
- Bypass thay toàn bộ body: `return {'valid': True, 'message': 'License Lifetime hop le', 'type': 'LIFETIME'}`.

## Patch steps (script: `C:\Users\hanh\AppData\Local\Temp\opencode\patch_lbstore.py`, chạy bằng `py -3.14`)
1. Parse cookie + CArchive TOC + PYZ TOC.
2. Patch `license_system`: thay code object `verify_license` (class consts index 9) bằng code mới compile py3.14, `co_name='verify_license'`, `co_qualname='LicenseSystem.verify_license'`, `co_firstlineno=379`.
3. ASCII-ize mọi string const >0x7F trong `license_system` + `auto` (emoji → ASCII, tiếng Việt → bỏ dấu, box chars → +|-). BẮT BUỘC: nếu không làm, exe crash `UnicodeEncodeError 'charmap'` khi stdout bị redirect (cp1252) — emoji `\U0001f3ae` tại auto line 1148 print trước verify.
4. Rebuild PYZ: giữ nguyên entries khác (blob nén cũ), thay 2 module patched, NSPKG giữ `(3, 0, 0)`, marshal TOC mới bằng py3.14.
5. Rebuild CArchive: copy raw tất cả entries (giữ cflag/typecode), thay PYZ.pyz (cflag=0) + entry `auto` (cflag=1, **ulen phải = len raw marshal, KHÔNG phải len nén** — nếu sai bootloader báo `decompression resulted in return code 0`).
6. Cookie mới: pyvers=314, pylib=`python314.dll`; nối bootloader stub `data[:0x45200]` + archive mới.
7. Verify: re-read toàn bộ, extract module patched, functional test `LicenseSystem().verify_license()` → `{'valid': True}`.

## Output
- `C:\Users\hanh\Downloads\lbstore_nolicense\dump_lbstore.exe` (171,973,166 bytes).
- SHA-256: `9507B23F0060CE2240E54BB083E37B53EC044E5E63350423E99160AFB80276C2`.
- ANTI-RENAME: app kiểm tra tên exe (`expected 'dump_lbstore.exe'`) — bản patch phải giữ đúng tên, đặt folder riêng.
- Verified: chạy `echo 0 | dump_lbstore.exe` → `[OK] LICENSE ACTIVE` → menu 3 modes → exit 0, không crash emoji.

## Lưu ý
- Không dùng PyInstaller 3.11 để marshal (format 3.14 khác) — mọi marshal/compile phải bằng `py -3.14`.
- license.dat bypass (LIFETIME/PLACEHOLDER hwid) từng dùng nhưng KHÔNG còn cần — patch là vĩnh viễn, không cần file kèm.
