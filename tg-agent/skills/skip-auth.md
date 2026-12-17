---
name: skip-auth
description: "Reverse-engineer and skip/bypass auth, login, or license checks in PE executables/DLLs: locate comparison and branch guards (CMP/TEST/JZ/JNZ) and patch to always-pass. Baseline for license-skip work."
---

# Skill Skip Auth / License Bypass

## Mục đích
Quy trình chuẩn hóa để vô hiệu hóa (skip/bypass) cơ chế xác thực, đăng nhập hoặc kiểm tra bản quyền (license check) trên file PE (executable hoặc DLL).

## Các bước thực hiện
1. **Backup**: Sao lưu file gốc trước khi thao tác.
2. **Phân tích (Analysis)**:
   - Dùng Static Analysis (Ghidra, IDA, Python pefile) để xác định các hàm/chuỗi liên quan đến auth, license, token, login.
   - Xác định trạng thái bảo vệ (Packed/Protected/Anti-Tamper nếu có).
3. **Định vị điểm rẽ nhánh (Guard/Check Point)**:
   - Tìm các câu lệnh so sánh (`CMP`, `TEST`) và nhảy điều kiện quyết định kết quả xác thực (`JZ`, `JNZ`, `JE`, `JNE`).
4. **Thực hiện Patch (Skip Auth)**:
   - Đảo hướng nhảy (Invert conditional jump) hoặc ép trả về giá trị thành công (`MOV AL, 1` / `XOR EAX, EAX` tùy ngữ cảnh).
5. **Static Verify & Interactive Test**:
   - Kiểm tra tính toàn vẹn PE sau khi patch.
   - Chạy thử nghiệm tương tác để xác nhận tính năng auth đã bị bypass thành công.
