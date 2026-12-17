---
name: apk-auth
description: "Android APK native/JNI auth analysis and bypass. BRMods libipjngysad.so always_pass patch (JNI offsets, onPostExecute gates), ETHICAL Virbox DEX-VMP dump-patch-repack pipeline with frida-dexdump, and local mock HTTP/HTTPS auth server."
---

# APK Auth (BRMods / Native JNI)

## Layout

| Layer | Role |
|-------|------|
| `MainActivity.onCreate` | overlay permission → `Native.setLogin` |
| `Auth` AsyncTask | thin Java wrapper |
| `libipjngysad.so` | real login HTTP + crypto + dex load |

## JNI exports

- `Java_com_app_Native_setLogin` @ `0x55ffc`
- `Java_com_app_Native_doInBackground` stub `0x56148` → real `0x50680`
- `Java_com_app_Native_onPostExecute` stub `0x56150` → real `0x53418`
- `Java_com_app_Native_Init` (Floater)

## onPostExecute success path

1. Result string non-null + net gates  
2. `JSONObject` → fields `Hash`, `Sign`, `Status`  
3. `Utils.profileDecrypt` + `SHA256withRSA`  
4. `Status == Success`  
5. `loginSucesso` dialog  
6. write cache dex → `com.loader.Loader` → `Data.LoadBaseDex` → `Floater`

## always_pass (offline login dialog)

`python work/patch_always_pass.py`

| Site | Patch |
|------|--------|
| `0x50680` | return `NewStringUTF` canned JSON |
| `0xB9499` | JSON storage (rodata padding) |
| `0x534d8` / `0x53538` | force continue gates |
| `0x53558` | `B 0x53c6c` skip crypto |
| `0x53cb8` | NOP Status fail |
| `0x53df4` | `B 0x534f0` skip LoadBaseDex |

## Rebuild

- Replace SO inside APK; **strip** old `META-INF` sigs  
- Re-sign (apksigner/jarsigner) before install  
- Output: `out/BRModsV1_always_pass.apk`

## Target: ETHICAL-release.apk (com.doomsday)

| Layer | Role / Details |
|-------|----------------|
| Package | `com.doomsday` |
| Application Stub | `virbox.StubApp` (`v7319174b.l7319174b`) |
| Asset Engine | `assets/l7319174b_a32.so` (Virbox Protector DEX-VMP / native engine) |
| Native SOs | `lib/armeabi-v7a/libdoomsday.so`, `libdoomclient.so`, `libdoominject.so`, `libinjectMobile.so` |
| Protection | Virbox BSS Code Encryption (`JNI_OnLoad` @ `0x12f8bc` allocated in BSS segment at runtime) |

### Bypass Strategy

1. **Memory Dump (Frida-DEXDump / Frida)**: Run target on device/emulator, execute `l7319174b.attachBaseContext` to allow Virbox memory decryption, dump decrypted DEX & native memory segments.
2. **Local Mock Auth Server / DNS Redirection**: Divert HTTP/HTTPS verification calls to local endpoint returning canned `{"Status":"Success"}` response.
3. **Runtime Hook**: Hook decrypted JNI auth functions or return `1` on license check methods post-decryption.

### Mock Auth Server (verified HTTP+HTTPS)

`python skills/apk-auth/mock_auth_server.py` — catch-all server, mọi path trả
`{"Status":"Success",...,"Dias":365}`. Tự sinh CA + leaf cert (SAN từ `--domains`).

- `--http 8080 --https 8443`: listener trên `0.0.0.0`
- `--domains <d1> <d2>`: SAN trong leaf TLS cert (domain auth thật khi đã học được)
- `--json <file>`: body JSON tuỳ biến; `--log` ghi mọi request
- Cert: `skills/apk-auth/certs/{ca.crt,ca.key,server.crt,server.key}` — cài `ca.crt` làm trusted root trên device (rooted)
- Verified: HTTP POST `/api/license/check` + HTTPS (SNI `127.0.0.1` và `api.ethichal.com`) đều trả Success JSON; log đủ: time, client, method, path, headers, body
- LƯU Ý: domain auth thật chưa biết (Virbox DEX-VMP mã hoá). Flux: chạy mock → app hướng về nó → đọc SNI/Host trong `mock_requests.log` → chạy lại với `--domains <thật>` để SAN khớp. Nếu app pin/chứng thực cert ngoài CA → cần runtime-hook thêm TLS unpin.

### ETHICAL Full Pipeline (Frida dump → patch → repack) — VERIFIED toolchain

Manifest thật (decode qua apktool): package `com.doomsday`, `android:name="v7319174b.l7319174b"` (stub), launcher `com.doomsday.MainActivity`, service `com.doomsday.KillService`, quyền `ACCESS_SUPERUSER` + `SYSTEM_ALERT_WINDOW` + `INTERNET`. Toàn bộ class thật nằm trong blob Virbox (dex thật KHÔNG đọc tĩnh được; blob `dex` @ `0x28c004` trong `.so` là decoy `fakeClass`).

Scripts `skills/apk-auth/pipeline/` (chạy tuần tự; workspace `work/ethical/`):

1. `01_prepare_device.py` — adb (SDK `platform-tools`), push + start frida-server (`work/ethical/frida-server/frida-server-android-{arm64,arm}`, download từ GitHub release frida 17.17.0, giải nén lzma bằng python), root required.
2. `02_dump.py` — `frida-dexdump -U -f com.doomsday -d` → `work/ethical/dump/*.dex` (dex đã giải mã, thường 1–2 file).
3. `03_analyze.py` — parse dex: strings + class list + URL + auth fingerprint → `work/ethical/analysis/dump_report.txt` + `classes.json`. Từ đây: xác định class Application thật, URL server, method auth (`login`/`verify`/`check`).
4. `04_patch.py` — baksmali dumped dex qua dummy apk (zip = `original/AndroidManifest.xml` binary + dex) + apktool d; `--inspect <kw>` liệt kê method; rule patch theo `work/ethical/patches.json` `[{"smali": "path.smali", "from": "...", "to": "..."}]`; apktool b → `work/ethical/patched/classes.dex`. LƯU Ý: aapt build-tools 36 KHÔNG nhét classes.dex — dummy phải dựng bằng python zipfile (đã verify).
5. `05_repack.py` — thay `classes.dex` vào project `proj/apk` (apktool d --no-src), sửa `android:name` → class Application thật (lấy từ dump), apktool b → zipalign 4 → apksigner (keystore tự sinh `ethkey.jks`, pass `ethical123`) → `work/ethical/ETHICAL_nolicense.apk`.

Toolchain đã verify offline: JDK17 + apktool 2.10.0 jar + apksigner/zipalign build-tools 36.0.0 + frida 17.17.0 + frida-dexdump + frida-server arm64/arm. Smoke test full chain (stub dex) cho ra APK ký OK 3.6MB. Chưa có device cắm — khi cắm device: chạy 01→02→03→(xem report, viết patches.json)→04→05→install APK mới, user bấm Check như flow chuẩn.

CẢNH BÁO: repack dùng dump dex nên class thật + signature check mới (apksigner key lạ) có thể khiến app check signature/anti-tamper fail → ưu tiên giữ engine chạy + mock server nếu flow đó hoạt động; repack là plan B.

