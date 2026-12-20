CW DECODER CONTEST (DeepCW + HamNoise) for Mac (Apple Silicon)
===================================================

Install
1. Drag CW DECODER CONTEST.app into the Applications folder.
2. Open the app. It is signed ad hoc (no Apple certificate), so on first
   launch macOS says it cannot verify the developer. Close the warning,
   then System Settings > Privacy & Security > "Open Anyway". Only once.
   With an older zip, if macOS says the app is "damaged", in Terminal:
     xattr -cr "/Applications/CW DECODER.app"
3. On first launch allow microphone access (needed to read the USB audio
   input).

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
  path. Rotator over the rotctld protocol (Radio Station Control:
  127.0.0.1 port 4533).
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
  "Zero beat": the radio moves onto the station through MacLoggerDX. Set your
  radio's CW pitch (600 Hz by default).
- Pile-up: on the left of the waterfall a box for every station, at its
  height, with the last words it sent (about 15-20), WPM and dB. Click a
  callsign to put it in the Callsign field.
- A note at the top when a new version is out on GitHub.

Use
- Press Start, then open Settings and pick your radio's USB audio
  interface under "Input".
- "Monitor output": where to hear the audio (headphones/speakers).
- Noise reduction (HamNoise):
    Off                no noise reduction
    Monitor only       cleans only the audio you hear (default)
    Monitor + decoder  also feeds the cleaned audio to waterfall and decoder
- Language: Italiano or English, in Settings > Appearance or in the
  Language menu. On first launch it follows the system language.
- A- / A+ change the text size, "Copy text" puts it on the clipboard,
  "Clear" empties it. Callsigns are highlighted in amber.
- The Settings button hides the side panel.
- Automatic tuning (AFC, on by default): finds the CW signal, narrows the
  passband onto it (150 Hz) and follows it. Turn it off in Settings >
  Decoder.
- Click the waterfall to switch to another station, scroll to fine-tune.
- Decoder model (Settings > Decoder): Original DeepCW or Contest
  (retrained by IU6CWS on simulated contest CW: pile-ups, flutter, QSB,
  chirp). Try both on the air and keep the one that copies better.
- Bandwidth: 50 and 75 Hz are also available, useful in pile-ups.
- Pileup mode decodes several signals at once. Engine: WASM or WebGPU.
  In Pile-up the Window menu sets the waterfall speed (8-24 s).
- Decoded text: size and colour (9 colours) in Settings > Appearance,
  separate for Normal and Pile-up.

CW keyer (e.g. Yaesu FTDX101MP)
- In the radio: PC KEYING = DTR and BK-IN on.
- Settings > CW keyer: USB "Standard" port (the "Enhanced" one stays with
  MacLoggerDX), line DTR, Connect.
- F1-F6 messages with {MYCALL} {CALL} {RST} {NR}; type and Enter to send,
  Esc stops. Click a callsign = {CALL} field.

MacLoggerDX
- In MacLoggerDX: Preferences > Station > UDP Broadcast (port 9932).
- On first use allow CW DECODER CONTEST to control MacLoggerDX.
- Frequency in the top bar; the callsign opens in MacLoggerDX by itself;
  "Log QSO" (or Cmd+L) logs the contact with RST and note.

Everything runs locally, with no network.

Credits
DeepCW   https://github.com/e04/web-deep-cw-decoder  (MIT, (c) 2026 e04)
HamNoise https://github.com/e04/HamNoise             (MIT, (c) 2026 e04)
