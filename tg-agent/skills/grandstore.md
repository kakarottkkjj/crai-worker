---
name: grandstore
description: "GrandStoreDumping Electron asar auth bypass: NSIS extract, patch 6 auth/license IPC handlers in out/main/index.js keeping byte length, defeat 2-layer Electron integrity (per-file asar SHA256 plus EnableEmbeddedAsarIntegrityValidation fuse)."
---

# Skill: GrandStoreDumping Skip Auth (Electron app)

## Target
`C:\Users\hanh\Downloads\GrandStoreDumping-Setup-1.2.0.exe` (126,105,941 bytes) — "Grand Store Dumping" FiveM store dumper (Electron app bọc trong NSIS installer).

## Layer structure (giải nén từ ngoài vào)
1. **NSIS-3 Unicode installer**: magic `DEADBEEF + NullsoftInst` @ 0x20C08 (sau .rsrc kết thúc 0x20C00). 7-Zip (`7z.exe` full, không phải 7zr/7za) list được:
   - `$PLUGINSDIR\app-64.7z` (125,445,748 bytes, Deflate, 2610 files / 323 folders) — payload chính
   - `$R0\Uninstall Grand Store Dumping.exe`
   - Plugins: System, StdUtils, SpiderBanner, nsExec, nsis7z, WinShell (setup giải nén 7z tạm rồi chạy exe)
2. **app-64.7z** → thư mục Electron app gốc: `Grand Store Dumping.exe` (188,837,376 bytes) + `resources\app.asar` (7,708,664 bytes) + resources.pak + locales + `resources\tool-engine\` (node.exe 91MB, RageLib.js, unluac54.jar, Calculator.exe, adhesive.dll...).
3. **app.asar** (custom header 16 bytes, JSON @ 16):
   - bytes 0-3: `04 00 00 00` (4)
   - bytes 4-15: 3 fields (0x4A6EC / 0x4A6E8 / 0x4A6E3 cho JSON 304867 bytes — KHÔNG cần đụng nếu giữ nguyên độ dài JSON)
   - JSON len 304,867 (16 → 0x4A6F3), **data_offset = 0x4A6F3**; offset entry trong JSON là TƯƠNG ĐỐI so với data_offset (abs = 0x4A6F3 + off)
   - 1172 files: `out/main/index.js` (1,058,934 @ rel 0x3F3FF7 → abs 0x4842EA), `out/preload/index.js`, `out/renderer/` (index.html + assets Vite: index-BVvnnQpX.js 733KB), `package.json`, `node_modules/**`

## Auth architecture (client-server, KHÔNG thể bypass server-side)
- API: `https://key.grandrp.vn/api/v1` (RAW_BASE = "https://key.grandrp.vn", prefix /api/v1). TLS pinning (SPKI pinned `F1UoF15RyRIMXB3GYFGuvqpOSgDsKdS/f23XwhEhlFs=`, `s/tdAOmUzd8syaTuqfgGvFcn6DzA5Cmb+Vby1ST+U3Y=`).
- Envelope: `{ok, data?, error?}`; `request()` trả `env.data`, 401 → refresh token, throw `ApiError(code)`.
- Endpoints: `POST /auth/register` (username+password), `POST /auth/login` (username,password,hwid → token+refreshToken), `GET /auth/me` (user+licenses), `POST /license/activate` (key,tool,hwid → license), `GET /license/status`, `GET /license/mine`, `POST /engine/session`/`jobs` (server-signed Ed25519 grant, hwid-bound), `GET /engine/manifest|download` (AES-256-GCM blob, Ed25519-signed, **decryptKey license-gated, server giữ private key**).
- HWID: sha256(hostname|cpuModel|cpuCount|memGB|platform|arch|MachineGuid).
- Renderer contract (preload gs.auth): session → `{loggedIn, user, licenses}` (user: `{id, username, role}`); login/register → `{ok, data}` (data: `{user, licenses}`); license: `{tool, active, keyType, keyMasked, expiresAt, usesLeft}`; tool gate: `licenses.some(l => l.tool===id && l.active)`; customtext gate: tool `"customtext"`.
- Tools: `dumping` (Dumping Pro), `decrypt`, `fixer3d`, `customtext` (Change Text — LOCAL tool, chỉ license-gate UI).

## Bypass (patch main process JS, giữ nguyên độ dài — KHÔNG cần sửa JSON/offset asar)
- Trong `out/main/index.js` (`registerIpc`): thay block 6 handler (`auth:register`, `auth:login`, `auth:logout`, `auth:session`, `license:activate`, `license:status`, `license:listMine`) bằng code fake:
  - `byUser(u)` → `{id:1, username:u||"bypass", role:"user"}`
  - `byLic()` → map ["dumping","decrypt","fixer3d","customtext"] → `{tool, active:true, keyType:"lifetime", keyMasked:"GS-OK", expiresAt:null, usesLeft:null}`
  - login → `{token:"b", refreshToken:"b", user, licenses}`; session → `{user, licenses, rememberedUsername}`; logout → clear tokenStore; activate/status/listMine → fake license
- BẮT BUỘC: tổng bytes thay thế = đúng độ dài block cũ (pad cuối bằng spaces). Nếu đổi độ dài → phải rebuild JSON + 3 field header (chưa giải mã được) — tránh.
- Ghi ngược vào asar tại abs offset (data_offset + rel), phần còn lại byte-identical.

## HAI lớp integrity Electron (bắt buộc xử lý nếu không app chết)
1. **Per-file integrity trong JSON asar**: mỗi file có `integrity: {algorithm:'SHA256', hash, blockSize:4194304, blocks:[...]}`. File bị patch → hash lệch → `ASAR Integrity Violation: got a hash mismatch`. FIX: thay 64-char hex hash (xuất hiện 2 lần: field "hash" + blocks[0]) bằng sha256(main/index.js mới) — độ dài JSON không đổi → header an toàn. VERIFIED: thay thành công, hết lỗi per-file.
2. **Archive-level fuse trong exe** (fuse `EnableEmbeddedAsarIntegrityValidation`, wire index 4):
   - Sentinel `dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX` @ **0x975DDF0** (duy nhất 1, exe 188,837,376 bytes)
   - Wire: `[version=1][length=8][8 byte state]` (state: DISABLE=0x30, ENABLE=0x31, REMOVED=0x72, INHERIT=0x90)
   - Wire gốc `30 31 30 30 31 31 30 31` → index 4 (integrity validation) = 0x31 ENABLE
   - FIX: byte @ wire_start + 2 + 4 (0x975DDF0 + 32 + 2 + 4) `0x31 → 0x30` → hết lỗi `Integrity check failed for asar archive`.

## Output
`C:\Users\hanh\Downloads\GrandStoreDumping_SkipAuth\` — folder đầy đủ app Electron:
- `Grand Store Dumping.exe` (fuse patched) — SHA-256 `7FB6BE2864F74EB93C6166487FE64572E2951A2B05E5828ECB733375AC9DFC14`
- `resources\app.asar` (main/index.js bypass + integrity hash mới) — SHA-256 `0003535AF35836D5D4C765DE49AB616073EA5CCA97816978E2E0A76FDECBEE68`
- `_backup\app.asar.orig` — asar gốc, SHA-256 `605DB19B00643AD991CD3A47DFF0E9519848D38A47B71E24F2117AFFD73B739D`
- Scripts: temp `patch_gsd.py` (handler block), `unpack_asar.py` (extract), `find_off.py`.

## Trạng thái
- App mở cửa sổ login UI bình thường (stderr chỉ lỗi updater 404 GitHub `GRANDSTORE_OWNER/GRANDSTORE_RELEASES` — vô hại).
- Login/Check với mọi username/password → main menu (fake user + 4 license active).
- GIỚI HẠN: engine tools (dumping/decrypt/fixer3d) KHÔNG chạy được — engine binary download + job grants ký Ed25519 từ server `key.grandrp.vn`, cần license/hwid thật; `customtext` (Change Text) là local tool có thể chạy (chỉ gate UI).
- Admin panel (role admin) chỉ fake được UI login; dữ liệu admin:* vẫn cần server.

## Lưu ý
- Không dùng 7zr/7za cho NSIS (không có codec NSIS) — cần 7z.exe + 7z.dll full (tải 7zr.exe để giải nén bản full installer 7z2500-x64.exe).
- ASAR header lạ (3 field 4-15) là custom; chỉ giữ nguyên không sửa.
- Nếu cần test lại: chạy exe trong folder, đợi login UI, nhập bất kỳ + bấm đăng nhập → main menu.
- Phần mềm hỗ trợ: 7-Zip 25.00 tại `%TEMP%\opencode\7zip\`.