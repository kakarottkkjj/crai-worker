---
name: unpack-pe
description: "PE unpacking workflow: backup, normalize header/magic, unpack (upx -d or matching unpacker), static verify PE structure, smoke test. Use before patching packed executables."
---

# Skill Unpack PE

## Mục đích
Quy trình và nguyên tắc giải nén (unpack) file PE executable.

## Các bước thực hiện
1. **Backup**: Luôn tạo bản sao lưu file gốc trước khi thao tác.
2. **Normalize**: Kiểm tra và chuẩn hóa cấu trúc header/magic (như UPX section header nếu bị chỉnh sửa/chống unpack).
3. **Unpack**: Tiến hành giải nén PE file (dùng công cụ unpack phù hợp như `upx -d`).
4. **Static Verify**: Kiểm tra tĩnh file sau unpack để đảm bảo tính toàn vẹn PE structure.
