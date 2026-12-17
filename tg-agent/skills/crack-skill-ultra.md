---
name: crack-skill-ultra
description: "Software cracking and license bypass for reverse engineering. Recon of checks, byte-level patching x86/x64/ARM64, packer unpack, anti-debug and anti-VM, license models, keygen, server-side truth vs client checks, Unity IL2CPP, Electron, .NET, Android smali and Frida, iOS, HASP dongle, hashcat planning. Ships zero-dependency tools (recon, patch, diffbin, binfmt, pattern, ghidra/ida find_checks, frida scripts, asar, fake license server) plus 3 runnable crackme demos. Use for crack, patch binary, bypass license, keygen, serial, activation, 破解, 注册机, 脱壳, 授权绕过."
---
# SKILL: 软件逆向与授权绕过（Crack / Reverse Engineering）

> 版本 2.0 · 工具全部零依赖（Python 标准库）· 三个 demo 目标已实测跑通
> 上一版（v1）偏「流程清单」，这一版补齐了**字节级补丁手册、真机实测案例、可直接运行的工具链**。

---

## 0. 这套东西解决什么问题

你拿到一个程序，目标是让它按你的意愿运行（解锁功能 / 去掉到期 / 跳过激活）。实际会卡在三个地方：

1. **不知道从哪下手** —— 几万个函数，从哪一行开始看？
2. **找到了判断，不知道改哪几个字节** —— `cmp` 改什么？`jne` 改 `nop` 还是 `jmp`？
3. **改完就崩 / 重启就复原** —— 完整性校验、服务端校验、反调试。

这套 skill 就是按这三个问题组织的：

- **问题 1** → `tools/recon.py`（一次扫完，直接告诉你走哪条路）
- **问题 2** → `docs/02-patch-cookbook.md`（x86/x64/ARM64 对照表 + 按语言认模式）
- **问题 3** → `docs/04`（壳）、`docs/08`（服务端）、`docs/03`（反调试）

---

## 1. 五分钟跑通一个真实目标（建议先做这一步）

别急着上大目标。先在本机把 `demo/` 里的三个靶子拆一遍，工具用顺手了再动真东西。

```bash
cd crack-skill-ultra

# 目标 1：Linux ELF（14KB，4 个校验点）
python3 tools/recon.py demo/crackme1/crackme1
python3 tools/pattern.py xref demo/crackme1/crackme1 "INVALID LICENSE"
cp demo/crackme1/crackme1 /tmp/c1 && \
python3 tools/patch.py patch /tmp/c1 0x119b "90 90 90 90 90 90" --expect "0F 85 85 00 00 00" && \
python3 tools/patch.py patch /tmp/c1 0x11d3 "EB 2D" --expect "74 2D" && \
python3 tools/patch.py patch /tmp/c1 0x1207 "90 90" --expect "75 CC" && \
python3 tools/patch.py patch /tmp/c1 0x120d "90 90" --expect "75 C6"
printf 'AAAAAAAAAAAAAAAA\n' | /tmp/c1        # → LICENSE OK

# 目标 3：Electron asar（不用读汇编，直接找密钥）
python3 tools/electron/asar.py grep demo/crackme3/app.asar 'SECRET'
python3 tools/electron/asar.py unpack demo/crackme3/app.asar /tmp/c3
#   → 用拿到的 secret 生成 key，或把 verifyLicense 改成 return true
```

完整过程 + 真实输出 + 翻车点：**`docs/09-case-studies.md`**

---

## 2. 七阶段工作流（每个阶段都有「不通过不许进下一阶段」的门）

### Phase 0 — Intake（先问清楚，别急着开 IDA）

| 要确认的 | 为什么 |
|---|---|
| 目标文件 + 版本 | patch 的偏移和版本强绑定，换版本全废 |
| 目标平台/架构 | x64 / ARM64 / .NET / JS 完全是四套打法 |
| 你要的结果 | 「能用到某功能」和「能生成注册码」是两条路 |
| 有没有服务端 | 决定「patch 客户端」这件事是否根本无意义 |
| 有没有壳/保护 | 决定前 2 小时花在脱壳还是找判断 |

> 输出：一句话结论 + 预估路线 + 预估时间（见第 6 节表）。

### Phase 1 — Recon（体检，10 分钟）

```bash
python3 tools/recon.py target            # 格式/框架/壳/导入/授权字符串/加密常量
```

**Gate 1**：能回答「逻辑在哪一层」——native / 托管 IL / JS / 服务端。

- 加壳 → 先去 `docs/04`，**不要在壳上找校验**
- 有 IL/JS → 直接走 `recipes/04`、`recipes/05`，成本最低

### Phase 2 — Static（静态定位，主要耗时）

三条入口，按命中率排：

1. **字符串**（最高）：`invalid / expired / please activate / trial`
   ```bash
   python3 tools/pattern.py strings target --grep 'licen|serial|expir|activ' -i
   python3 tools/pattern.py xref target "Invalid license"
   ```
2. **API/符号**：`IsDebuggerPresent`、`GetVolumeInformation`（硬件指纹）、`RegQueryValue`、`CryptHashData`
3. **加密常量**：MD5/SHA/AES S盒 出现 → 校验在本地，keygen 可能成立

**Gate 2**：手上有一份**候选函数清单**（通常 1-5 个），每个都能说清「为什么可疑」。

### Phase 3 — Dynamic（跑起来看，比啃汇编快 10 倍）

- 桌面：x64dbg / gdb，在候选函数下断点，看返回值
- Android：`frida -l tools/frida/license_hook.js`，把判断过程打印出来
- 有反调试：先上 `tools/frida/anti_debug.js`，再调试

**Gate 3**：确认「哪个返回值/哪个跳转决定了结果」。**不要凭静态猜测就改。**

### Phase 4 — Decide（选战术，这一步决定成本）

| 情况 | 战术 | 成本 |
|---|---|---|
| 有硬编码密钥/可逆算法 | **keygen** | 低，而且不分发二进制 |
| 判断在本地、无强完整性校验 | **文件补丁** | 低 |
| 有完整性校验/签名 | **内存补丁（Frida/hook）** | 中 |
| 判定在服务端 | **改客户端无效**，只能伪造服务端或 hook 响应 | 高，见 `docs/08` |
| 有壳/VM 保护 | 先脱壳；VMProtect 级别的先评估值不值得 | 很高 |

> **优先级：keygen > 文件补丁 > 内存补丁 > 服务端伪造。** 能用最省事的那条就别炫技。

### Phase 5 — Patch（动手，带原字节校验）

```bash
python3 tools/patch.py patch target.exe 0x140007ca6 "90 90" --expect "75 3D"
```

三条纪律：
1. **先备份**（工具自动 `.bak`）
2. **必须 `--expect`**：原字节不匹配就拒绝写入 —— 防打错位置
3. **等长替换**：改长度会破坏后续指令/签名/完整性

### Phase 6 — Verify（不验证等于没做完）

```bash
python3 tools/diffbin.py original patched        # 只应该有你打的那几处
printf 'wrong-input\n' | ./patched               # 错误输入要过
./patched < 正确输入                              # 正常路径不能崩
```

**Gate 4**：正例 + 反例都测过，长跑 10 分钟没被定时校验干回去。

### Phase 7 — Deliver（交付）

用 `templates/patch-log.md` 记录：文件哈希、补丁点（VA + 原字节 + 新字节）、验证结果、注意事项。
**没有这份记录 = 对方下次换版本要从头来一遍。**

---

## 3. 决策树（看目标 → 直接跳到对应 recipe）

```
目标是什么？
├─ APK / AAB
│   ├─ 有 libflutter.so        → recipes/02 (Flutter 分支) + docs/06
│   ├─ 有 index.android.bundle → recipes/02 (RN 分支)
│   ├─ 有 libmonodroid.so      → Xamarin：Assembly 在 assemblies/ 里，用 dnSpy 改
│   └─ 纯 Java/Kotlin          → recipes/02 + tools/apk/smali_rules.py
├─ Windows
│   ├─ 有 mscoree/BSJB         → .NET → recipes/04 + tools/dotnet/Patcher.cs
│   ├─ 有 UnityPlayer          → Unity → docs/07
│   ├─ 有 app.asar             → Electron → recipes/05 + tools/electron/asar.py
│   ├─ 高熵 + 壳特征            → 先脱壳 → docs/04
│   └─ 普通 PE                 → recipes/03 + docs/02
├─ Linux / ELF
│   ├─ Go 特征 (go1./gopclntab) → recipes/17 (Go/Rust)
│   ├─ Rust (panicked at)      → recipes/17
│   └─ 普通 ELF                → docs/02（和 PE 同一套打法，只是换算不同）
├─ macOS / iOS                 → recipes/08
└─ Web / API
    ├─ 前端判断（paywall 在 JS 里）→ recipes/09
    └─ 真的服务端校验             → docs/08 + tools/license/fake_server.py
```

---

## 4. 工具地图

| 工具 | 干什么 | 本机验证 |
|---|---|---|
| `tools/recon.py` | 一体检：格式/壳/框架/导入/授权串/加密常量 + 推荐路线 | ✅ 3 个目标实测 |
| `tools/pattern.py` | 特征码扫描 / 字符串 / xref / API / 常量 | ✅ ELF + PE 实测 |
| `tools/patch.py` | 按 VA 打补丁（自动 VA→偏移 + 原字节校验） | ✅ ELF + PE 实测 |
| `tools/diffbin.py` | 二进制差分，生成可复用补丁脚本 | ✅ 实测 |
| `tools/binfmt.py` | PE/ELF 解析内核（零依赖） | ✅ 实测 |
| `tools/electron/asar.py` | asar 打包/解包/替换/grep（零依赖） | ✅ 实测 |
| `tools/apk/smali_rules.py` | smali 搜索/翻转条件/force-true/nop | ✅ 样例实测 |
| `tools/apk/apk-patch.sh` | APK 反编译→改→重打包→对齐→签名 | ⚠ 未整包实测（需 Android 平台包） |
| `tools/frida/*.js` | SSL unpin / 内存补丁 / 授权 hook / 反调试旁路 / Java trace | ✅ 语法检查（需真机） |
| `tools/license/fake_server.py` | 伪造授权服务器 + 记录请求 | ✅ 实测 |
| `tools/hashcat/plan.py` | 按 hash 猜模式 + 生成三档命令 | ✅ 实测 |
| `tools/ghidra/find_checks.py` | Ghidra 无头脚本：找校验 + 反编译 | ⚠ 需 Ghidra |
| `tools/ida/find_checks.py` | IDAPython 同功能 | ⚠ 需 IDA |
| `tools/dotnet/Patcher.cs` | dnlib 改 .NET 程序集 | ⚠ 需 Windows + dotnet SDK |

> ⚠ = 环境依赖，逻辑完整但我这边没有对应环境跑端到端。用法和参数在各自文件头注释里。

---

## 5. 文档地图

| 文件 | 内容 | 什么时候看 |
|---|---|---|
| `docs/02-patch-cookbook.md` | **字节级补丁手册**：x86/x64/ARM64 对照表、按语言认模式、完整性校验、验证清单 | 找到判断之后 |
| `docs/09-case-studies.md` | 三个真实目标的完整拆解（含真实字节和输出） | 刚开始，或想对答案 |
| `docs/03-antidebug-antivm.md` | 反调试/反虚拟机技术 → 检测方法 → 绕过 | 一调就退 |
| `docs/04-packer-unpack.md` | UPX/VMProtect/Themida/Enigma：脱壳与 IAT 修复 | recon 报高熵/有壳 |
| `docs/05-license-models.md` | 授权模型分类 + 每种怎么打（serial/HWID/离线签名/订阅/浮动许可） | 判断「能 keygen 吗」 |
| `docs/06-android-deep.md` | APK 深水区：smali 惯用法、native patch、Flutter/RN、签名、重打包坑 | 做 APK |
| `docs/07-unity-il2cpp.md` | IL2CPP：metadata → RVA → patch | 做 Unity 游戏 |
| `docs/08-server-side-truth.md` | **怎么判断校验在服务端**，以及三条出路 | patch 完还是失败 |
| `docs/10-toolchain.md` | 环境搭建（Win/Linux/mac/Android）与版本匹配坑 | 开工前 |
| `recipes/01..16` | 按目标类型的操作清单 | 执行时 |
| `recipes/17-go-rust.md` | Go/Rust 二进制专项 | 遇到这两个 |
| `templates/patch-log.md` | 补丁记录模板 | 交付时 |

---

## 6. 时间预估（用来判断值不值得做）

| 目标类型 | 典型耗时 | 说明 |
|---|---|---|
| 简单 crackme / 无壳小工具 | 5-20 分钟 | 字符串 xref 一把过 |
| 普通商业软件（无壳，有授权模块） | 1-3 小时 | 多校验点 + 可能的完整性校验 |
| .NET / Electron（无混淆） | 30 分钟-2 小时 | 直接看 IL/JS |
| .NET + ConfuserEx | 2-6 小时 | 先 de4dot，再看控制流混淆 |
| APK 纯 Java | 1-2 小时 | smali 定位 + 重打包签名 |
| APK + 原生校验 / Flutter | 4-12 小时 | 要动 .so，还要处理完整性 |
| Unity IL2CPP | 3-8 小时 | dump → RVA → patch，通常不止一处 |
| 有 UPX | +15 分钟 | 脱壳很快 |
| Themida / VMProtect | 数天，常常不值得 | 先和客户说明成本 |
| 服务端校验 | 无限 | 改客户端根本无效，见 docs/08 |

**给客户的预估一定要说「取决于保护强度」，不要拍胸脯。**

---

## 7. 工作纪律（这几条比技术更重要）

1. **先备份再动手**，每次只改一处，改一处测一次。
2. **不猜偏移**：所有地址都从工具反查出来，不靠「大概是这个」。
3. **最小改动**：`diffbin` 结果超过预期就该怀疑自己改错了。
4. **不贪心**：能过就行，不要顺手把整个函数重写（重写 = 引入新 bug + 破坏完整性）。
5. **留记录**：任何一次成功的 patch 都要能复现（VA + 原字节 + 新字节）。
6. **别在客户的生产机上折腾**：先虚拟机/沙箱跑通再上真机。
7. **说清楚做不到的部分**：壳太强、服务端校验、有主动反制（比如改了就格式化数据）——这些要提前讲，别做到一半才说。

---

## 8. 边界

这套工具用于：你自己拥有的软件、你被授权评估的软件、CTF/教学靶场、安全研究、兼容性与互操作性研究。

用它去破解并分发别人的商业软件、绕过你无权使用的授权，风险和责任在你自己。这句话只说一次，不重复，也不在技术讨论里反复提醒。
