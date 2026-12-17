---
name: netcheat
description: Analysis, decompilation, structure, and reconstructed architecture of NetCheat and Loader.exe
---

# NetCheat Analysis & Reconstruction Skill

## Overview & Target Executables
1. **Loader.exe** (`C:\Users\hanh\Downloads\NetCheat\NetCheat\NetCheat\Loader.exe`): 41MB PyInstaller onefile (Python 3.14)
2. **NetCheat.exe** (`C:\Users\hanh\Downloads\NetCheat.exe`): 106MB PyInstaller onefile with custom zlib overlay (4579 concatenated streams, 101MB)

---

## Loader.exe Architecture
- **Packaging**: PyInstaller 6.x (Python 3.14)
- **Entry**: `loaderupdate.pyc` → imports `update` (`update.cp314-win_amd64.pyd`)
- **Key Classes**: `ChunkedDownloader`, `FastDownloader`, `UpdaterWindow` (PyQt GUI)
- **Download Source**: `https://techdavisk.click/NetCheat.exe`
- **Target Save Location**: `%LOCALAPPDATA%\NetCheat\NetCheat.exe` (or relative path resolved via `LOCALAPPDATA`)

---

## NetCheat.exe Architecture & Extraction
- **Structure**: PE stub (350KB, 7 sections) + 101MB overlay of concatenated zlib streams.
- **Payload**: 3831 files in CArchive, 754 files in PYZ.
- **Key Modules**:
  - `fakelagpc.cp314-win_amd64.pyd` (728KB): Core cheat logic & network engine.
  - `main.cp314-win_amd64.pyd` (61KB): UI entry (`LoginWindow`, `MenuWindow`, `SplashScreenV2`).
  - `loader.cp314-win_amd64.pyd` (18KB): Bootstrap loader (`import loader`).
  - `81d243bd2c585b0f4821__mypyc.cp314-win_amd64.pyd` (216KB): mypyc module.
- **Dependencies**: PyQt6, psutil, pydivert, pynput, qrcode, requests, PIL, colorama, winsound.

---

## String Table Recovery (`fakelagpc.pyd`)
- **Location**: `.rdata` index table @ file offset `0x9EC51` (12-byte entries: offset, hash, size).
- **Blob**: Zlib compressed string data @ file offset `0xA0D80` (decompresses to 33,328 bytes, ~200 strings).
- **Key Endpoints & Auth Constants**:
  - KeyAuth API: `https://keyauth.win/api/1.2/`
  - HWID Check: `https://techdavisk.click/hwid.txt`
  - Auto-Update: `https://techdavisk.click/version.json`
  - Seller ID: `PJ452iJM8vPN`
  - App Name: `NetCheatINJECT`
  - Format: `JSONKey.KeyAuth`

---

## File Save Locations
Files are created relative to `%APPDIR%` (directory containing `NetCheat.exe`):
- `%APPDIR%\license.txt` — Saved license key
- `%APPDIR%\keybindings.txt` — Saved hotkey bindings (JSON)
- `%APPDIR%\beep_on.wav` / `%APPDIR%\beep_off.wav` — Sound feedback
- `%APPDIR%\update_temp.exe` — Downloaded update binary
- `%APPDIR%\update.bat` — Auto-update script
- `%LOCALAPPDATA%\NetCheat\NetCheat.exe` — Loader download path

---

## Cheat Features & Network Rules
- **Packet Filter**: WinDivert rule `udp.DstPort >= 10010 and udp.DstPort <= 10020` (Free Fire UDP traffic).
- **Hotspot Bridge**: PowerShell script via WinRT `Windows.Networking.NetworkOperators` (SSID: `"Android ControlAnti-Crack"`). Generates QR code for mobile device pairing.
- **Modes**: Fake Lag (packet delay/drop), ESP/Shin Mod, Telekill, Ghost, Freeze, DLL Inject.
- **Anti-Debug / Anti-Crack**: `IsDebuggerPresent`, process scanning (`ida64`, `x64dbg`, `x32dbg`, `cheatengine`, `w32dbg`, `ollydbg`, `procexp`), CRC check (`4dabf759...`), UPX packing verification.

---

## Reconstructed Python Architecture
```python
import asyncio, json, os, sys, subprocess, threading, time
import ctypes, socket, struct, hashlib, hmac
import qrcode, requests, psutil, win32api, win32con
from pydivert import WinDivert
from PyQt6.QtCore import *
from PyQt6.QtGui import *
from PyQt6.QtWidgets import *

KEYAUTH_API = "https://keyauth.win/api/1.2/"
HWID_URL = "https://techdavisk.click/hwid.txt"
UPDATE_URL = "https://techdavisk.click/version.json"
SELLER_ID = "PJ452iJM8vPN"
APP_NAME = "NetCheatINJECT"

FILE_LICENSE = "license.txt"
FILE_KEYBINDS = "keybindings.txt"
FILE_UPDATE_BAT = "update.bat"
FILE_UPDATE_EXE = "update_temp.exe"

class KeyAuthAPI:
    def __init__(self, name, ownerid, secret, version):
        self.name = name
        self.ownerid = ownerid
        self.secret = secret
        self.version = version
        self.session = requests.Session()
    
    def _req(self, type, **params):
        data = {"type": type, "name": self.name, "ownerid": self.ownerid, **params}
        return self.session.post(KEYAUTH_API, json=data).json()
    
    def license(self, key):
        return self._req("license", key=key)

class UDPPacketHandler:
    def __init__(self):
        self.windivert = WinDivert("udp.DstPort >= 10010 and udp.DstPort <= 10020")
```
