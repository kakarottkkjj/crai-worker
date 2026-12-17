---
name: auth-swap
description: "Swap an app auth for a KeyAuth-compatible client.py license API (api/1.2). Edit smali LicenseAuth/Auth, rebuild with apktool, re-sign. Use to replace license verification with remote KeyAuth."
---

# Auth-Swap — License server (client.py)

## Mode: `license_api` (current)

Thay auth gốc BRMods bằng API giống `client.py`:

| Field | Value |
|-------|--------|
| API | `http://45.119.212.69:8888/api/1.2/` |
| name | `adr` |
| ownerid | `C324U45U8FF4IAZD` |
| secret | `E2FY70KC2203BF4M6P329NUM1KC02EX6` |

### Flow

1. `Auth.doInBackground` → `LicenseAuth.verify(ctx, key)`
2. `init` then `license` (POST form)
3. Success JSON → `loginSucesso` dialog (`Cliente`=key, `Dias`=timeleft/expiry)

### Key input

- Ô **password** (hoặc user nếu chỉ 1 field) = **license key**
- Native `Auth.execute([user, pass])` → Java lấy `strings[1]` (pass)

### Build

```
apktool d → edit smali_classes3/com/app/{Auth,LicenseAuth}.smali
apktool b → uber-apk-signer → out/BRModsV1_INSTALL.apk
```

### Files

- `work/apk_decode/smali_classes3/com/app/LicenseAuth.smali`
- `work/client_auth_ref.py` (bản client.py tham chiếu)
- Install: `out/BRModsV1_INSTALL.apk`

### Note

- Cleartext HTTP bật (`usesCleartextTraffic`)
- **Chưa** load Floater/mod menu (cần DEX payload gốc)
- Đổi secret/API: sửa constants trong `LicenseAuth.smali` rồi rebuild

## TRẠNG THÁI VERIFIED (test tương tác)

- **`out/BRModsV1_KEYAUTH_STABLE.apk`** (1,905,802 bytes) — KeyAuth OK, dialog hiện time chính xác, **hết crash** ✅
- Bản cũ `BRModsV1.apk`/`BUILD` (MD5 `5fd86e9da7`): dialog OK nhưng **crash + không menu** — do `Auth.enterMain` còn start `Floater`/`Loader`/launch FF → native `Init` (0x560A4) gọi `Data.Init` với dex null → SIGSEGV
- Fix: `Auth.enterMain` → `return-void` (bỏ LoadBaseDex + startService Floater + launch FF + moveTaskToBack)
- **Bong bóng menu CHƯA có**: `com.loader.Loader` là DEX payload server gốc (không trong APK tĩnh). Muốn menu: tự cung cấp DEX loader hoặc dùng payload server gốc
- Rebuild sau fix: `work/apk_build/BRModsV1_auth2.apk` → sign `out/signed2/` → copy `out/BRModsV1_KEYAUTH_STABLE.apk`
