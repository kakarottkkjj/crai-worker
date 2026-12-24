---
name: ui-automation-verify
description: Automated adb/uiautomator verification harness for modded apps/menus: launch app, check crash/logcat, tap every menu item via UI tree, screenshot, assert effect. Use before claiming a crack works.
---
# UI automation verification (adb, no Frida)
Tools in VM: adb (emulator-5554), python; optional uiautomator2 (`pip install uiautomator2`).
1. `adb shell am force-stop pkg; adb logcat -c; adb shell monkey -p pkg -c android.intent.category.LAUNCHER 1`
2. Wait 10-15s; `adb shell pidof pkg` must exist; `adb logcat -d -v time *:E | grep -E 'FATAL EXCEPTION|UnsatisfiedLinkError|ClassNotFoundException|AndroidRuntime'` -> fail if present.
3. Dump UI: `adb shell uiautomator dump /sdcard/ui.xml; adb pull /sdcard/ui.xml`; parse bounds by text/content-desc (or uiautomator2 `d(resourceId=...).click()`).
4. For each mod menu item: click toggle -> screenshot (`adb exec-out screencap -p > before/after.png`) -> `adb shell dumpsys` or logcat marker confirms hook fired -> assert visible change (text/value/coins).
5. Persistence: `adb shell am force-stop pkg` -> relaunch -> check toggle state; reboot emulator (`adb reboot`; wait boot) -> repeat.
6. Offline test for remote payload: `adb shell svc wifi disable; svc data disable` -> relaunch -> feature still works from cache.
7. Output: markdown table PASS/FAIL per feature + screenshot files + logcat excerpt. Any FAIL blocks delivery per crack-quality-gate.
