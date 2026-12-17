---
name: fake-server-auth
description: "Kill remote auth via hosts/DNS redirect: strip auth domains from hosts, force public DNS, flush cache, reset proxy, verify the server is dead so the app falls back offline. For online-auth loaders such as GAY.exe BrMods."
---

# Skill Fake Server Auth (Hosts/DNS Redirect)

## Mục đích
Kỹ thuật vô hiệu hóa xác thực từ xa (online auth) của app/loader bằng cách chặn/loại bỏ các domain auth thật (real server) khỏi hosts + ép DNS public + reset proxy, buộc app fallback về local/offline. Trích từ loader `GAY.exe` (BrMods) — script `.bat` nhúng kèm regex cleanup hosts.

## Các bước thực hiện
1. **Trích script nhúng**:
   - Quét chuỗi trong PE (`api-ms-win-crt` + `unzip 1.01` zlib = self-extract loader; tìm `.bat`, `@echo off`, `realhostx`, `hosts`, `netsh winhttp`).
2. **Chuỗi domain auth** (ví dụ từ GAY.exe):
   - `realhostx.com`, `realcloudx.com`, `realauthx.com` (+ `www.` mỗi domain, kèm regex cho subdomain).
3. **Cleanup hosts** (yêu cầu Admin):
   - `net session` → không admin thì exit 1.
   - `attrib -R -S -H` hosts; backup sang `%HOSTS%.backup_before_<tên>_cleanup`.
   - PowerShell: đọc từng dòng, xóa mọi dòng khớp `(?i)(^|\s)([a-z0-9-]+\.)*(<domain>)(\s|$)`, ghi lại UTF-8 không BOM (`[System.Text.Encoding]::UTF8Encoding($false)`); kiểm tra lại, còn sót thì exit 2.
   - Verify: `findstr /I` các domain → còn khớp thì exit 3.
4. **Flush cache**:
   - `ipconfig /flushdns`, `nbtstat -R`, `netsh winhttp reset proxy`.
5. **Ép DNS public** (tránh DNS của ISP chặn/redirect về server thật):
   - `Set-DnsClientServerAddress -InterfaceIndex <ifIndex> -ServerAddresses @('1.1.1.1','1.0.0.1','2606:4700:4700::1111','2606:4700:4700::1001')` trên tất cả adapter `Status -eq 'Up'`, trừ Loopback.
6. **Post-check server thật đã chết**:
   - `Resolve-DnsName <domain> -Type A -DnsOnly` → không trả lời = OK (domain không resolve nữa).
   - `Invoke-WebRequest https://<domain>/ -MaximumRedirection 5 -TimeoutSec 20` → lỗi/không kết nối = OK; redirect 3xx cũng OK; có domain nào vẫn sống thì exit 5.
7. **Chạy loader**: sau khi real server chết, app fallback về chế độ local/fake (kiểm tra thêm chuỗi `nocache`, `BrMods.zip`, `BrMods.exe` để biết payload).

## Lưu ý
- Domain auth cụ thể thay đổi theo từng app — luôn trích từ chính file trước khi patch.
- Backup hosts trước khi sửa; ghi UTF-8 không BOM để không hỏng file hosts.
- Luôn có verify 2 tầng: hosts sạch (findstr) + DNS/HTTPS không reach (post-check).
- Nếu loader tự đọc URL (`?nocache=`), cần patch luôn chuỗi URL để trỏ về local.
