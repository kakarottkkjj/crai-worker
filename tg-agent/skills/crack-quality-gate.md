---
name: crack-quality-gate
description: Practical minimum Definition of Done for cracked/modded APKs and hooks. Core rule - app installs & launches without crash AND at least ONE real core function works = deliverable is acceptable as cracked. Still report honestly what else was NOT tested.
---

# Crack Quality Gate (practical minimum)
"Done" = (1) rebuilt APK installs, launches, stays alive >10s with no FATAL/crash in logcat; (2) at least ONE core mod function demonstrably works (money/gold change, VIP unlocked, menu toggle has real effect in UI or game state); (3) signed correctly (apktool b -> zipalign -> apksigner verify).
That's enough to deliver. Then report honestly: feature tested / PASS; other features NOT tested; known limitations (server-authoritative etc).
Recommended when time allows (NOT a blocker): test remaining menu items, persistence/relaunch/reboot, offline/cache for remote payloads, before/after screenshots, logcat excerpt.
Do NOT trap yourself trying to prove "100% complete". If one real function works and no crash -> deliver APK + patch scripts/offsets + short report. If app crashes or no function works -> fix and retest, don't call it done.
