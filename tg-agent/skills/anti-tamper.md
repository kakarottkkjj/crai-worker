---
name: anti-tamper
description: "Reverse-engineer and neutralize PE anti-tamper: integrity/self-hash, CRC32/MD5/SHA256 checks, signature validation, anti-debugging. Locate guards and bypass via direct patch, hash repair, or hooking."
---

# Skill Dịch Ngược & Phá Anti-Tamper

## Mục đích
Quy trình dịch ngược và vô hiệu hóa các cơ chế Anti-Tamper (Integrity Check, Checksum Verification, Self-Hash, Signature Validation, Anti-Debugging).

## Các bước thực hiện
1. **Phân tích Tĩnh (Static Analysis)**:
   - Nhận diện cơ chế Anti-Tamper: Tìm các hàm tính Hash/CRC32/MD5/SHA256 kiểm tra file hoặc memory segment.
   - Định vị API liên quan (`CreateFile`, `ReadFile`, `VirtualProtect`, `IsDebuggerPresent`, `CheckRemoteDebuggerPresent`...).
2. **Xác định vị trí Guard / Check**:
   - Xác định các điểm rẽ nhánh (`CMP`, `TEST`, `JZ`/`JNZ`) đưa ra quyết định integrity check.
3. **Thực hiện Bypass**:
   - **Direct Patching**: Patch câu lệnh điều kiện (chuyển branching logic hoặc NOP out bước kiểm tra).
   - **Hash Repair**: Cập nhật lại hash/checksum lưu trữ trùng khớp với dữ liệu đã bị thay đổi.
   - **Hooking**: Trả về kết quả kiểm tra hợp lệ khi ứng dụng tự đọc chính nó.
4. **Kiểm tra và Xác minh**:
   - Static Verify: Kiểm tra cấu trúc PE và tính toàn vẹn byte.
   - Interactive Test: Khởi chạy và kiểm tra trực tiếp xem ứng dụng hoạt động ổn định, không bị crash hay kích hoạt anti-tamper response.
