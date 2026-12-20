---
name: lsposed-hook-module
description: Build and deploy a minimal LSPosed/Xposed module APK to hook a target Android app in the crai-emu KernelSU emulator (ZygiskNext + LSPosed, no Frida). Verified recipe: module ON vs OFF comparison, logcat/lsposed-log evidence.
---

# Skill: LSPosed hook module (verified on crai-emu)

Use when a Java/Kotlin-level hook is enough (license check, boolean return, string, method args/return) and you want a fast, persistent hook without Frida.

## 1. Bring up KernelSU emulator with LSPosed
```
crai-emu start-ksu          # Android 14 x86_64 + KernelSU-Next; wait for boot
adb shell su -c id          # must print uid=0
crai-emu setup-lsposed      # downloads ZygiskNext + LSPosed -> ksu-install
```
If `su` is missing: run `avd-ksu.py ksud --variant kernelsu-next` (KernelSU manager) and retry.

## 2. Minimal module layout
```
module/
  AndroidManifest.xml   # <uses-permission android:name="android.permission..."/>
                        # <application android:label="..">
                        #   <meta-data android:name="xposedmodule" android:value="true"/>
                        #   <meta-data android:name="xposeddescription" android:value=".."/>
                        #   <meta-data android:name="xposedminversion" android:value="93"/>
                        # </application>
  assets/xposed_init    # one line: com.crai.hookmod.HookMain
  src/com/crai/hookmod/HookMain.java
```
`HookMain implements de.robv.android.xposed.IXposedHookLoadPackage`:
```java
public void handleLoadPackage(LoadPackageParam lpparam) {
  if (!lpparam.packageName.equals("com.crai.samplehost")) return;
  XposedHelpers.findAndHookMethod("com.crai.samplehost.Secret", lpparam.classLoader,
      "get", new XC_MethodReplacement() {
        protected Object replaceHookedMethod(MethodHookParam p) { return "HACKED_VALUE"; }
      });
  XposedBridge.log("crai-hook: hook installed in " + lpparam.packageName);
}
```
Build APK with javac + d8 + aapt2 (android.jar from SDK), sign with `uber-apk-signer` / `apksigner`.

## 3. Enable + verify
```
crai-emu lsposed-enable <module.apk> <target.package>
adb shell am force-stop <target.package>; adb shell monkey -p <target.package> 1
crai-emu lsposed-log        # or: adb logcat -d | grep -iE 'LSPosed|crai-hook'
crai-emu snap               # screenshot evidence
```
**Always do an ON/OFF comparison**: same APK, module enabled → hooked value; disable module (or `lsposed-enable` off / remove) → original value. Deliver: module APK, sample target APK (if you built it), logs, screenshots, report.

## 4. Notes
- LSPosed hooks only Java/Kotlin. For native `.so` checks use static patch, or Frida (last resort).
- ZygiskNext + LSPosed installation is slow the first time (~downloads from GitHub); cache in `/tmp/crai-avd-ksu-cache`.
