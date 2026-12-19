CW DECODER CONTEST 2.0.0 for Mac (Apple Silicon) - IU6CWS
==========================================================

Install
1. Unzip CW-DECODER-CONTEST-2.0.0-mac-arm64.zip and drag
   "CW DECODER CONTEST.app" into the Applications folder.
2. Open the app. It is signed ad hoc (no Apple certificate), so on first
   launch macOS says it cannot verify the developer. Close the warning,
   then System Settings > Privacy & Security > "Open Anyway". Only once.
   If macOS says the app is "damaged", in Terminal:
     xattr -cr "/Applications/CW DECODER CONTEST.app"
3. Allow microphone access (needed to read the radio's USB audio input).
4. On first use allow CW DECODER CONTEST to control MacLoggerDX.

Coming from CW DECODER 1.x: settings, logs, radio profiles and contest
data are kept (same data folder). Logs stay in Documents/CW DECODER.

First steps
- Settings > Radio: radio model, CAT port and speed, audio input.
- Settings > Station: your callsign and locator; turn on ESM for contests.
- Settings > Keyer: keyer port and line (IC-7300: same port as the CAT,
  USB Keying (CW) = DTR).
- Settings > Contest: pick the contest, fill in your exchange data, the
  Cabrillo header and the DX cluster nodes.
- Settings > Station > QRZ.com and LoTW: QRZ user/password and logbook API
  key; TQSL Station Location for LoTW.

Contest keys
- RUN: Enter on the call sends call + exchange, Enter on the exchange
  sends TU and logs. S&P: Enter on the call sends your call, Enter on the
  exchange sends the exchange and logs.
- F1-F6 contest messages (editable in Settings > Keyer), Esc stops.
- Click a DX cluster spot: the radio tunes there and the call is filled in.

Support: https://ko-fi.com/iu6cws  -  73 de IU6CWS
