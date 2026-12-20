# CW DECODER CONTEST for macOS (Apple Silicon)

▶️ **Video:** [CW DECODER CONTEST on YouTube](https://www.youtube.com/watch?v=hDAAOa9f4e8)

<img src="docs/icon.png" width="128" align="right" alt="CW DECODER CONTEST icon">

**CW DECODER CONTEST** is a desktop app for Mac computers with Apple Silicon (M1–M4) that decodes Morse code (CW) in real time from your radio's USB audio interface, and adds everything you need to work a **CW contest**: a radio panel with CAT control, a contest log with dupe and multiplier check, a DX cluster band map, ESM and AutoSend, Cabrillo and ADIF export, QRZ.com and LoTW.

It grows out of [CW DECODER](https://github.com/iu6cws/CW-DECODER-mac-arm64-windows) (which stays available) and, like it, combines two open-source projects by e04:

- **DeepCW** – a neural-network CW decoder
- **HamNoise** – a neural-network noise reduction filter for amateur radio audio

Everything runs locally and offline in an Electron shell. The network is used only for the DX cluster, QRZ.com, LoTW, update checks and the Super Check Partial file.

Built by **IU6CWS** (Damian), JN72ib. ☕ [Buy me a Coffee](https://ko-fi.com/iu6cws)

![Main window: radio panel with S-meter, VFO A/B, band and mode keys and rotator map; contest window with log and DX cluster; settings](docs/main-window.jpg)

## Download

Get the latest version from [Releases](https://github.com/iu6cws/CW-DECODER-CONTEST/releases):

- **macOS Apple Silicon:** `CW-DECODER-CONTEST-2.0.1-mac-arm64.zip`. Unzip and drag **CW DECODER CONTEST.app** into Applications. See [mac-README.txt](mac-README.txt) / [mac-LEGGIMI.txt](mac-LEGGIMI.txt).
- **Windows 64-bit:** `CW-DECODER-CONTEST-2.0.1-win-x64.zip`. Unzip anywhere and run **CW DECODER CONTEST.exe**.

The app tells you when a newer release is out (a notification and a bar at the top, with Download / Later / Skip this version).

Settings, logs and profiles from CW DECODER 1.x are kept: the app uses the same data folder.

## What's new in 2.0.1

### QSO log and DX cluster in normal QSO mode
- The log / DX cluster window is now available in normal QSO mode too, not only during a contest.
- Callsign check with country and zones, bands already worked, **WORKED** on the current band and **NEW COUNTRY** for a DXCC entity you have never worked.
- Log of your normal QSOs (UTC, band, frequency, callsign, RST sent and received) that you can search, correct and delete from; the note shows on the row.
- DX cluster activity with new countries highlighted; one click tunes the radio and fills in the call.
- **Log/DX** button in the top bar, ⌘D / Ctrl+D and the command palette to show or hide the window.
- QSOs still go to your logging program, the ADIF file and UDP as before. Contest mode is unchanged.

## What's new in 2.0.0

### Faster decoding
- The decoded text follows the signal much more closely (shorter segments, the not-yet-confirmed tail stays on screen).
- WPM is always shown, measured on the last letters across segments.

### Radio panel (CAT)
- A radio front panel at the top in the style of the connected radio (Yaesu FTDX101, Kenwood TS-890, Icom IC-7300): brand, model and your callsign, analog S-meter with the radio's own scale and power output in TX, RX/TX lamp.
- **VFO A** large on the left, **VFO B** smaller and in another colour, tuning knob for A or B, band keys, modes, A/B, A=B, **SPLIT** with UP 1/2/5, filter, power and antenna.
- 37 radio models to pick from (Yaesu, Icom CI-V, Kenwood/Elecraft) plus Hamlib rigctld.
- **Three radio buttons**: each remembers its CAT, audio interfaces and keyer.
- The keyer can share the CAT port (IC-7300: CI-V on data, CW keying on DTR).
- **Rotator map**: azimuthal map centred on your locator with the antenna beam, the direction of the station you are working and **BEAM / LP** buttons; click on the map to turn the antenna (Hamlib rotctld).

### CW contest
- 15 contests with their exchange: CQ WW, CQ WPX, ARRL DX, IARU HF, WAE, ARI DX, CQ 160, All Asian, RDXC, EU HF Championship, CWops CWT, SAC, UBA DX, OK/OM DX and a generic serial contest.
- **Contest window** (resizable): callsign check with dupe per band, new multipliers, country and zones, worked bands, partials and **N+1**; QSO and multiplier summary per band; visible log you can search, correct and delete from; rate.
- **DX cluster**: list of nodes (RBN skimmer, DX Spider…) with automatic failover; band activity with dupes, new multipliers and needed stations; one click tunes the radio and fills in the call.
- **RUN / S&P** with ESM, **AutoSend** (N1MM style), call correction after the exchange, expected exchange from earlier QSOs or the country, cut numbers.
- Editable F1–F6 contest messages for RUN and S&P with `{CQ}` and `{EXCH}`.
- **Pile-up** mode with bandwidth, decoder model and AFC, plus zero beat on each station.
- Contest log saved as **ADIF** after every QSO and as **Cabrillo** (header with name, address, categories and soapbox), in a folder you choose.

### Logging
- Local ADIF log plus UDP (WSJT-X or ADIF) next to MacLoggerDX, with a button to connect or disconnect MacLoggerDX.
- **QRZ.com**: callsign lookup (XML) and every QSO sent to your QRZ logbook (API key).
- **LoTW**: QSOs signed and uploaded with TQSL, one by one or the whole contest log.

### Interface
- Settings pages in the top bar; Settings on/off; resizable settings panel.

## Requirements
- Mac with Apple Silicon (M1–M4).
- A radio with a USB audio interface (or any CW audio input).
- Optional: CAT cable, MacLoggerDX, Hamlib rotctld for the rotator, TQSL for LoTW, a QRZ subscription for full lookups and the logbook API.

## Build from source

The full source code is in this repository: `web/` (React + TypeScript decoder UI, based on DeepCW), `app/` (Electron shell: CAT, keyer, DX cluster, log, rotator), `training/` (Python tools used to fine-tune and measure the contest model).

```bash
bash build-mac.sh     # macOS Apple Silicon -> out/CW-DECODER-CONTEST-<version>-mac-arm64.zip
bash build-win.sh     # Windows x64 (built on the Mac)
```

Requires Node.js and npm. Details and change history: [BUILD.md](BUILD.md) (Italian: [BUILD.it.md](BUILD.it.md)).

## Credits
- DeepCW and HamNoise © 2026 e04 (MIT).
- CW DECODER CONTEST by IU6CWS. Made with AI Claude.

## Author

Damian, **IU6CWS** – Cupello (JN72ib), Italy. 73!

- 🌐 QRZ.com: [qrz.com/db/IU6CWS](https://www.qrz.com/db/IU6CWS)
- ▶️ YouTube: [Radio Station IU6CWS](https://www.youtube.com/@RadioStationIU6CWS)
- 💻 GitHub: [github.com/iu6cws](https://github.com/iu6cws)
- ☕ Ko-fi: [ko-fi.com/iu6cws](https://ko-fi.com/iu6cws)

## License
PolyForm Noncommercial 1.0.0 – free for personal, amateur radio and other non-commercial use; commercial use only with the author's written permission. See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md).

73 de IU6CWS
## Support
If you find this software useful, you can support its development with a voluntary tip (no goods or services are provided in exchange):

[![Support IU6CWS on Ko-fi](https://img.shields.io/badge/Ko--fi-Support%20IU6CWS-FF5E5B?logo=ko-fi&logoColor=white)](https://ko-fi.com/iu6cws)

