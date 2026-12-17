---
name: login-ui
description: "Full login-UI patch flow (Hello.exe): backup, normalize UPX, unpack, guarded login patch, static verify, smoke rename, interactive Check into Main Menu."
---

# Skill Login UI Patching

## Mục đích
Quy trình đầy đủ để patch ứng dụng Login UI (như `Hello.exe`), đảm bảo nút Check luôn chuyển thành công sang Main Menu.

## Full Flow Steps
1. **Backup**: Sao lưu file gốc.
2. **Normalize UPX**: Chuẩn hóa header/magic UPX nếu bị mod.
3. **Unpack**: Giải nén file PE.
4. **Patch có guard**: Patch logic kiểm tra login với guard để luôn vượt qua kiểm tra và chuyển sang Main Menu.
5. **Static Verify**: Kiểm tra tĩnh cấu trúc PE và các byte patch.
6. **Smoke Rename**: Đặt tên file kiểm thử tạm thời.
7. **Interactive Test**: Khởi chạy ứng dụng và yêu cầu/chờ người dùng bấm nút `Check` để xác nhận đã chuyển sang Main Menu thành công.

## Ghi nhận Output đã xác nhận
- File đã xác nhận: `Hello_final_v2.exe` (PE64, Bấm Check → vào Main Menu).
- Chỉ ghi nhận output cuối sau khi đã qua test tương tác thành công.
