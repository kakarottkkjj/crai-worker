---
name: mod-menu-native-imgui
description: Build a working native mod menu overlay for Android arm64 games and wire every button to a real hook/toggle (LSPosed Java overlay or native ImGui injection), avoiding "menu visible but buttons do nothing".
---
# Native mod menu (working, not decorative)
A) Fast route (Java overlay via LSPosed module):
- Module class implements IXposedHookLoadPackage; hook Activity.onCreate / onResume, add a floating WindowManager view (TYPE_APPLICATION_OVERLAY) with buttons/toggles.
- Each toggle sets a static volatile boolean / int in your module; hook target method (hookAllMethods / hookMethod) checks the flag and modifies args/return/fields.
- Enable scope for app package in LSPosed; log to logcat `ModMenu` and verify with adb.
B) Native route (ImGui, arm64):
- Build imgui + imgui_impl_opengl3 or use existing template; hook eglSwapBuffers / glDrawArrays or use a Canvas native overlay.
- Inject via Zygisk module (zygisk_next) or LSPosed module loading your .so (System.load); or KernelPatch KPM hook (see kernel-hook-recipes-kpm).
- Input: hook MotionEvent dispatch in native (or use ImGui backend with touch); menu toggle via volume key or floating button.
- Wire each ImGui checkbox to a global atomic bool read by the KPM/hook; write value/force function.
Checklist: toggling each item changes visible game state; no crash after 10s; disable = effect gone; verify via ui-automation-verify.
