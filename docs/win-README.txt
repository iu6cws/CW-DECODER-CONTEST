CW DECODER CONTEST for Windows (64-bit) - version 1.7.0
IU6CWS - based on DeepCW + HamNoise
===============================================

Install
1. Extract the whole "CW DECODER CONTEST-win32-x64" folder wherever you like
   (for example Documents). Nothing needs installing.
2. Run "CW DECODER CONTEST.exe". The app has no digital signature, so on first
   launch Windows SmartScreen may show "Windows protected your PC": click
   "More info", then "Run anyway". If Windows Firewall asks, allow
   "Private networks": it is needed to talk to your logger over UDP.
3. If no audio input shows up, check Settings > Privacy & security >
   Microphone and turn on "Let desktop apps access your microphone".
Settings from earlier "DeepCW" versions are kept.

What's new in 1.7.0
- Above the text: speed (WPM) and signal (S/N in dB) of the station you
  are locked on. In Pile-up, WPM and dB next to every station.
- Uncertain characters dimmed: where the decoder is not sure the letter
  is shown fainter. Turn it off in Settings > Station and contest.
- "Replay 30 s" plays back the last 30 seconds through the decoder
  filter; "Re-decode 30 s" reads them again with the current model, the
  other model and a 50 Hz filter, one under the other.
- Callsigns: dashed red when not in Super Check Partial (with one-letter
  suggestions), struck through when already worked in this contest on the
  same band. "Update SCP" downloads the latest MASTER.SCP. "New contest"
  clears the dupes.
- Under the callsign: DXCC country, continent, CQ zone, bearing and
  distance from your locator. "Turn" points the rotator, "Long" the long
  path. Rotator over the rotctld protocol (Hamlib rotctld, port 4533).
- Auto fill: callsign, RST rcvd and Nr rcvd taken from the decoded text
  (empty fields only). New "Nr rcvd" field: the received serial goes to
  the log; the sent serial only increases when you log the QSO.
- ESM (Settings > Station and contest): Enter in an empty callsign sends
  F1 (CQ), with a callsign F3 (report), in the Nr rcvd field F4 (TU) and
  logs the QSO.
- "Auto CQ" repeats F1 with the pause you choose, until someone answers
  or you press Esc.
- "AUTO" next to WPM: the keyer sends at the speed of the station you hear.
- Zero beat: double-click a signal in the waterfall (Pile-up too) or press
  "Zero beat": the radio moves onto the station through Log4OM (Remote control, Log4OM only). Set your
  radio's CW pitch (600 Hz by default).
- Pile-up: on the left of the waterfall a box for every station, at its
  height, with the last words it sent (about 15-20), WPM and dB. Click a
  callsign to put it in the Callsign field.
- A note at the top when a new version is out on GitHub.

Use
- Press Start, then in Settings pick your radio's USB audio interface
  under "Input" and your headphones/speakers under "Monitor output".
- Noise reduction (HamNoise): Off / Monitor only / Monitor + decoder.
- Decoder model: Original DeepCW or Contest (retrained by IU6CWS).
- Click the waterfall to move the passband, scroll to fine-tune. AFC
  locks on and follows the signal. Pile-up decodes several signals.
- CW keyer: radio serial port (FTDX101MP: "Standard" USB port, menu
  PC KEYING = DTR, BK-IN on). F1-F6 messages, Enter sends, Esc stops.
- Language: Italiano or English, in Settings > Appearance or the Language menu.

Logging program (Settings > Logging program)
All over UDP, on the same PC (127.0.0.1) or on the local network.
- Frequency at the top: the app listens for N1MM-style "RadioInfo" packets
  (port 12060) from N1MM Logger+, DXLab Commander, Logger32 and others.
  With Log4OM it asks the "Remote control" directly.
- Typing a valid callsign sends it to Log4OM's entry window and shows
  whether the station is already in the log.
- "Log QSO" (or Ctrl+L) sends the QSO as ADIF with UTC date/time,
  frequency, band, CW, sent/received reports, notes and your callsign.

Log4OM 2
  Settings > Program Configuration > Software integration > Connections:
  - UDP inbound: add an ADIF_MESSAGE connection on port 2234
  - Remote control: enable it on port 2241
  (if you already use other ports, enter the same ones in the app)
HRD Logbook
  Tools > Configure > QSO Forwarding > UDP Receive: port 2333, pick the
  target log.
N1MM Logger+
  ADIF QSOs on port 2333. Frequency: Config > Configure Ports >
  Broadcast Data > Radio, address 127.0.0.1:12060.
Other (UDP)
  ADIF over UDP or WSJT-X "Logged ADIF" format on any port: for Wavelog,
  GridTracker, UcxLog and programs that read WSJT-X messages.
"Test connection" checks that Log4OM answers and that a frequency arrives.

If decoding does not start
- Read the message at the top next to Start/Stop: it now says why
  (microphone blocked by Windows, audio interface busy, no input found).
- Windows: Settings > Privacy & security > Microphone: turn on
  "Microphone access" and "Let desktop apps access your microphone".
- Sound control panel > Recording > radio USB interface > Properties >
  Advanced: untick "Allow applications to take exclusive control" if
  another program is holding it.
- Errors are written to %APPDATA%\DeepCW\cw-decoder.log

Everything runs locally; the network is used only for the logger.

Credits
DeepCW   https://github.com/e04/web-deep-cw-decoder  (MIT, (c) 2026 e04)
HamNoise https://github.com/e04/HamNoise             (MIT, (c) 2026 e04)
