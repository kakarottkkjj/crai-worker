---
name: root-stealth
description: Kiểm tra lộ root trên Android và tự ẩn, thuần adb, không cài APK. Đo từng vector mà detector kiểu Momo/DuckDetector đọc (SU path, SELinux context, property, maps, mount, attestation, timing), phân biệt cái đo được với cái không, rồi vá đúng vector đỏ. Dùng khi cần biết `untrusted_app` đang thấy gì, khi Play Integrity báo đỏ, hoặc khi cần dựng lại profile ẩn root trên máy khác.
---

# root-stealth

Vòng lặp: **PROBE → MAP → FIX NHỎ NHẤT → RE-PROBE → GATE**.

Không phải "cài module ẩn". Là đo cái app nhìn thấy, rồi bịt đúng chỗ.

## Luật gốc

1. **`ENOENT` = sạch, `EACCES` = không nhìn được, hai thứ khác nhau.** DuckDetector (`core/platform/PathStat.kt`) đọc đúng như vậy: `ENOENT`/`ENOTDIR` → `ABSENT` → card `All Clear`; mọi errno khác → `NOT_OBSERVABLE` → card `Info`. Trả `ENOENT` thì đọc ra sạch (nhưng là nói dối, có thể bị bắt bằng đường khác); trả `EACCES` thì trung thực nhưng để lại `Info` = dấu vết có gì đó bị giấu.

2. **Không bao giờ để một vector đi từ `CLEAN` sang `INFO`.** Mất coverage là một tell. Nếu một fix làm vector đang sạch thành `Info`, fix đó sai — rollback.

3. **`/data/adb` là `0700 root`, nhãn `adb_data_file`.** App không search được. `stat` ở đó trả `EACCES` là bình thường, không phải lỗi cấu hình.

4. **Property là world-readable.** Đây là bề mặt thật sự nguy hiểm: app đọc được, không cần quyền, không cần root. `/data/adb` giấu dễ; `ro.debuggable=1` thì không giấu được bằng mount.

5. **Syscall thẳng, không qua libc.** `feature/su/.../native_bridge.cpp` phát `openat/read/getdents64` bằng `syscall()`. Hook PLT trên libc không chặn được. Chỉ seccomp user-notify hoặc hook bảng syscall trong kernel mới thấy.

6. **Không cài gì lên máy.** Mọi thứ đo qua adb và `/proc`. Bốn loại scope, không được lẫn:

   | scope | nghĩa | RED nghĩa là |
   |---|---|---|
   | `direct` | root đọc `/proc/<pid>/` của app đích ra đúng byte app đọc về chính nó, hoặc giá trị toàn cục app đọc được y hệt | bằng chứng thật |
   | `app` | chạy bằng đúng uid của app đích, vì câu trả lời phụ thuộc uid | âm tính là chắc, dương tính chưa chắc |
   | `upper` | adb shell thấy nhiều hơn app (không có uid để hỏi, quét mọi process) | **không** phải bằng chứng |
   | `unmeasured` | cần code chạy trong process (attestation, atexit, so prologue) | phải khai, không được đoán |

   Path check **không** được chạy bằng root. Máy này trả lời hai câu khác nhau cho cùng một path: `uid 0` thấy `/system/bin/su` với inode của `/system/bin/sh`, `open()` trả ENOENT; `uid 1000` và mọi uid app trả ENOENT cho cả `stat`. Root chạy probe rồi báo `su.path RED direct` là báo false positive. Nên `probe.sh` hỏi bằng `su <uid-của-target> -c`.

## Công cụ

Không cài APK nào lên máy. Bốn verb.

```sh
python E:/SKILL/active/root-stealth/scripts/stealthctl.py probe
python E:/SKILL/active/root-stealth/scripts/stealthctl.py scan --target <pkg>
python E:/SKILL/active/root-stealth/scripts/stealthctl.py gate report.txt --save base.json
python E:/SKILL/active/root-stealth/scripts/stealthctl.py hide --snapshot
```

| verb | làm gì | cần root |
|---|---|---|
| `probe` | máy gì, root gì, kernel gì, **in ra fence** | không |
| `scan --target PKG` | push `probe.sh`, đo `direct/upper/unmeasured`, ghi report | có thì đọc được `/proc/<pid>` |
| `gate FILE --save B` | chấm, lưu baseline, fail nếu direct RED hoặc coverage giảm | không |
| `hide --snapshot` | lưu trạng thái rollback, in plan theo thứ tự thiệt hại | có |
| `loop` | probe → scan → gate, một lượt | có |

`--target` là package bạn quan tâm, không phải app chấm điểm. Nó chọn `/proc/<pid>/` để đọc, và uid của process đó là uid mà các check phụ thuộc uid sẽ chạy bằng.

Helper `scripts/vmprobe` (aarch64, ~11 KB, không phải APK) được `scan` đẩy kèm khi có mặt. Nó mở hai vector mà `/proc` không trả lời được bằng cách đọc thẳng memory của process đích qua `process_vm_readv`:

- `hooks` — so từng byte của mọi vùng `x` có file trên đĩa với chính file đó. Trang text `MAP_PRIVATE` chia sẻ với page cache cho tới khi có ai ghi vào; byte nào lệch là byte bị ghi sau `mmap`, tức inline hook. Không cần symbol.
- `ptrs` — quét mọi mapping writable của target tìm giá trị 8 byte trỏ vào mapping **executable không có pathname**. Đó là hình dạng một loader để lại khi giữ code trong trang anonymous rồi nối nó vào một bảng: handler atexit, callback, slot vtable. Trang JIT của ART có tên (`[anon:dalvik-jit-code-cache]`, `memfd:jit-cache`, `/dev/ashmem`) và bị loại theo tên, nên app sạch không trip. Không phụ thuộc layout: nó không đọc cấu trúc private nào của bionic, nên sống qua mọi lần đổi libc.

- `fileref` — so từng byte của mọi mapping file-backed **không executable** trong target với chính file trên đĩa. Vùng property là 69 mapping `r--s` MAP_SHARED: byte-identical với file theo định nghĩa. Nên bất kỳ khác biệt nào cũng là một private remap hoặc một lần ghi qua COW — đúng hình dạng của kỹ thuật spoof property. `scan` chạy nó với `/dev/__properties__` dưới tên `prop.area`.

`memory.atexit` **giữ `unmeasured`**, và lý do đã kiểm bằng thực nghiệm chứ không phải suy đoán: dump vùng writable của libc từ hai process cùng một fixture — một đăng ký 0 handler, một đăng ký 3 — cho thấy slot `__exit_funcs` (vaddr `0x10c110`, trỏ `0x10c2b8`) giống nhau ở cả hai, và node đó đọc ra `idx=0` dù đã có 3 handler. Bản bionic này không đặt list trong `.data` của libc. Đường struct là dead end trên build này; `ptrs` thay thế nó và đo đúng mối đe doạ tương ứng.

Positive control: `scripts/tests/hooktest.sh` chạy bốn ca — fixture sạch (`hooks` CLEAN, `ptrs` CLEAN, `fileref` CLEAN), fixture tự vá một byte text (`hooks` RED đúng offset), fixture giữ con trỏ tới trang anonymous exec (`ptrs` RED, in ra slot và địa chỉ đích), fixture map một file private rồi sửa một byte (`fileref` RED). Chạy nó trước khi tin bất kỳ check nào.

## P0 — BIND

Xác định trước khi chạy bất cứ gì:

- **Root solution**: KernelSU / KernelSU Next / APatch / SukiSU / Magisk / KernelPatch.
- **Kernel**: GKI hay custom, có SUSFS không (`probe` trả lời).
- **Target**: package sẽ đo. Mặc định là app bạn đang thử cho qua mặt.
- **Oracle**: chính `probe.sh` + gate. Không có APK, không có export, không có SAF.

## P1 — RECON

```sh
python scripts/stealthctl.py probe
```

In ra model, SDK, kernel, `manager`, `susfs_or_ksu`, `root_pkgs`, và fence.

## P2 — SCAN

```sh
python scripts/stealthctl.py scan --target com.example.app --out base1.txt
```

Ra bảng `VECTOR|STATE|DETAIL|SCOPE`. Script chỉ đọc, không sửa gì trên máy. Nó chỉ đẩy lên `/data/local/tmp/probe.sh`, không đẩy gì khác.

Toàn bộ vector, giá trị sạch, và file nào trong repo đọc nó: `references/vectors.md`.

## P3 — MAP

| STATE | nghĩa | hành động |
|---|---|---|
| `RED` + `direct` | app cũng thấy | phải vá |
| `RED` + `app` | uid app thấy, nhưng process chạy ở domain của manager | WARN; âm tính chắc, dương tính cần xác nhận bằng chính app |
| `RED` + `upper` | chỉ adb shell thấy | không phải bằng chứng, đừng vá theo |
| `INFO` + `unmeasured` | không đo được qua adb | khai trong report, không đoán |
| `CLEAN` | không có gì | không chạm |

Sắp theo **thiệt hại**: `RED` ở property nặng hơn `RED` ở path, vì property không giấu được bằng mount.

## P4 — HIDE

```sh
adb push scripts/hide.sh /data/local/tmp/
adb shell su -c 'sh /data/local/tmp/hide.sh --snapshot'   # luôn làm trước
adb shell su -c 'sh /data/local/tmp/hide.sh'              # in plan
```

`hide.sh` là **plan generator**, không phải installer. Cấu hình thật nằm trong database của root manager và trong kernel (SUSFS). Ghi mù vào đó, theo từng manager, từng version, là cách tạo ra máy báo tệ hơn lúc đầu. Nó in thứ tự vá, và `--snapshot` ghi lại toàn bộ trạng thái để rollback.

Đường vá theo solution:

- **Có SUSFS** — đường sạch nhất, vá trong kernel, không artifact userspace. `sus_path`, `sus_mount`, `sus_kstat`, `sus_map`, `sus_proc`, `spoof_props`, `spoof_cmdline`, `auto_hide`. Không mtime delta, không lỗ hổng vùng property.
- **KernelSU không SUSFS** — denylist + `umount modules by default`, `ksud` hide. Yếu hơn: mount table còn dấu.
- **Magisk** — ZygiskNext + Shamiko, denylist enforced. `resetprop` vá property nhưng chấp nhận rủi ro: để lại lỗ hổng `/dev/__properties__` và lệch mtime — đúng hai thứ `feature/systemproperties/EVIDENCE.md` bắt.
- **Attestation** — TrickyStore cần keybox thật còn hạn. Keybox revoke thì chain fail và `feature/tee` bắt được. Không có keybox hợp lệ thì đừng giả vờ: `ro.boot.verifiedbootstate` nói dối sẽ lệch với chain.

## P5 — VERIFY

```sh
python scripts/stealthctl.py scan --target com.example.app --out after1.txt
python scripts/stealthctl.py gate after1.txt --baseline base1.json
```

1. `gate` fail nếu còn `RED` ở scope `direct`.
2. `gate` fail nếu `unmeasured` tăng so với baseline — mất coverage là tell.
3. `gate` fail nếu bất kỳ vector nào xấu đi so với baseline.
4. `RED` ở scope `upper` chỉ WARN. Nó không phải bằng chứng app thấy gì.
5. `ro.boot.verifiedbootstate` và chain attestation phải khớp nhau. Lệch là đỏ.

## P6 — REPORT

Ghi ra `profile.md`: máy gì, kernel gì, solution gì, module gì, vector nào vá bằng gì, vector nào còn `unmeasured` và tại sao. Đủ để dựng lại từ đầu trên máy khác.

## P7 — RESEARCH

Kiến thức về module hết hạn nhanh. Không tư vấn từ trí nhớ.

```sh
python scripts/research.py stale --days 30
python scripts/research.py check
python scripts/research.py discover --query "susfs root hide"
```

| bước | khi nào | làm gì |
|---|---|---|
| `stale` | trước mọi lần tư vấn module | fail nghĩa là matrix cũ, `check --write` |
| `check` | mỗi task mới trên máy lạ | so version với GitHub, in drift |
| `discover` | không module nào trong matrix khớp vector đỏ | tìm repo mới, **lead không phải khuyến nghị** |
| `add` | sau khi đọc source của lead và biết nó vá vector nào | thêm với `confidence: unverified` |

Luật:

1. Vector đỏ mà matrix không có module → `discover`, đọc source, rồi mới nói. Không đoán tên module.
2. Module mới chỉ lên `verified` sau khi `scan` + `gate` chứng minh nó vá được và không bật vector khác.
3. Repo không có release (`susfs4ksu`) thì ghi "track theo commit", không bịa version.
4. Closed source (`Shamiko`, `HMA`) thì ghi "không track được". Không có nguồn thì không có khuyến nghị.
5. Số trong `data/modules.json` là cache có `checked_at`. Trích nó mà không chạy `check` là trích dữ liệu cũ.

Bảng quyết định vector → module: `references/modules.md`.

## Chống chỉ định

- Đừng thêm module khi chưa scan. Mỗi module là một bề mặt mới (maps, solist, fd).
- Đừng chặn `/proc` toàn cục để né card. `NOT_OBSERVABLE` nhiều lên là tell rõ hơn root.
- Đừng dùng `resetprop` cho `ro.*` nếu kernel vá được. `ro.*` chỉ đọc một lần lúc boot; `resetprop` ghi đè sau đó và để lại vết.
- Đừng tin `hide.sh` chạy xong là xong. Luôn P5.
- Đừng vá `RED` ở scope `upper`. Đó là chỗ adb shell thấy nhiều hơn app; vá theo nó là làm hỏng máy vì một false positive.
