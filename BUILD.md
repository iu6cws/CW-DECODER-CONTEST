# Building

Italian version: [BUILD.it.md](BUILD.it.md)

    cd web && npm install && npm run build          # web app (DeepCW + HamNoise hook)
    cd ../app && rm -rf web && cp -r ../web/dist web && npm install
    npx electron .                                   # test run
    npx @electron/packager . "CW DECODER CONTEST" --platform=darwin --arch=arm64 \
        --out=../out --icon=../icon/icon.icns --app-bundle-id=it.iu6cws.deepcw --extend-info=../icon/extend-info.plist
    codesign --force --deep -s - "../out/CW DECODER-darwin-arm64/CW DECODER.app"   # on the Mac

Changes from the original DeepCW: `web/src/hooks/useDenoisedStream.ts` (new),
`web/src/Decoder.tsx` (NR controls, routing); PWA, analytics and the JA model were removed
(not included in the repository). `web/public/denoise-*` come from HamNoise.

## Changes in 1.2.2 (decoding)

- `web/src/utils/afc.ts`, `web/src/hooks/useAfc.ts` (new): automatic frequency
  control (AFC). Until it finds a signal the decoder reads the whole 400-1200 Hz band;
  once a signal is found it uses the narrow filter and follows it. A click on the
  waterfall locks onto the clicked station. Setting "Automatic lock (AFC)".
- `web/src/Decoder.tsx`: default bandwidth 150 Hz (new key
  `decoder.filterWidth.v2`, so it also applies to users who had 800 saved), AFC selector.
- `web/src/hooks/useStreamingDecode.ts`: moving or narrowing the filter no longer throws
  away the audio waiting to be decoded; decoding restarts from scratch only after a jump
  outside the previous band (change of station).
- `web/src/i18n.ts`: AFC texts in Italian and English.

## Changes in 1.3.0 (CW keyer)

- `app/keyer.js` (new): software keyer. Text → Morse with PARIS timing, queue,
  immediate stop, prosigns `<SK> <KN> <AR> <BT> <AS>`. Keys by raising DTR or RTS.
- `app/main.js`, `app/preload.js`: serial port with `serialport` (N-API binaries
  already included for macOS arm64 and Windows x64), opened with DTR/RTS low at once, key
  always released when the app closes. IPC channels `keyer:*`.
- `web/src/Keyer.tsx`, `web/src/hooks/useKeyer.ts` (new): keyer bar under the
  text (F1-F6, typing line with Enter, Esc stops, WPM, callsign) and a
  "CW keyer" section in Settings (port, line, my callsign, RST, serial number, messages).
- `web/src/StreamingTranscriptDisplay.tsx`: click on a callsign → {CALL} field.
- FTDX101MP: use the "Standard" USB port (the "Enhanced" one stays with MacLoggerDX),
  radio menu PC KEYING = DTR, BK-IN on.

## Changes in 1.3.1

- Settings in two columns (audio, noise, decoder and appearance on the left; CW keyer
  on the right). Below 1150 px of window width they go back to one column.

## Changes in 1.4.0 (MacLoggerDX)

- `app/mldx.js` (new): listens to the MacLoggerDX "UDP Broadcast" (port 9932) for
  frequency, band and mode; if nothing arrives it reads frequency and mode via AppleScript.
  Through AppleScript it does a `lookup` of the callsign and logs the QSO (`setRSTS`, `setRSTR`,
  `setNOTE`, `log`). It never starts MacLoggerDX if it is closed.
- `icon/extend-info.plist`: `NSAppleEventsUsageDescription`, needed so that macOS
  asks for permission to control MacLoggerDX. In the package: `--extend-info=../icon/extend-info.plist`.
- `web/src/Keyer.tsx`: Callsign / RST sent / RST rcvd / Notes / Log QSO row always
  visible; automatic lookup in MacLoggerDX when the callsign is valid;
  Cmd+L logs; frequency at the top (`RadioFrequency`).

## Changes in 1.4.1 (Pile-up)

- `web/src/hooks/useSpectrogramRenderer.ts`: when the window or the panel change
  size, the waterfall is resized instead of restarting black.
- `web/src/Decoder.tsx`: in Pile-up the log/keyer bar sits under the waterfall, which
  gets shorter by its height; the settings panel stays whole on the right.

## Changes in 1.4.2

- Same settings in Normal and Pile-up: in Pile-up, band, window, AFC and waterfall
  height stay visible but locked (they are automatic).
- Switching Normal/Pile-up: the waterfall restarts from the background colour, not black.

## Changes in 1.4.3

- Pile-up: adjustable window 8/12/16/24 s (default 16, previously fixed at 8) from the
  "Window" menu. Longer = slower waterfall and text readable for longer.
  `const.ts`: `PILEUP_WINDOW_OPTIONS`, `DEFAULT_PILEUP_WINDOW_S`.

## Changes in 1.4.4

- Pile-up: decoded letters in bold yellow with a black outline and a dark box
  behind each letter (`DecodeDisplay.tsx`, textStroke mode).

## Changes in 1.4.5

- Buttons for size (A−/A+) and colour (cream, white, yellow, light blue, green,
  orange) of the decoded text: in Normal next to "Copy text", in Pile-up at the
  top right of the waterfall. Values saved separately for the two modes
  (`TextStyle.tsx`, `const.ts` TEXT_COLORS, `PILEUP_FONT_SIZE_OPTIONS`).

## Changes in 1.4.6

- Size and colour of the decoded text moved to Settings > Appearance, under
  "Waterfall height" (they apply to the active mode). Nine colours: red,
  pink and purple added.

## Changes in 1.5.0 (model retrained for contests)

- `web/public/models/en_contest/model_en_contest.onnx` (new): DeepCW English model
  retrained (fine-tuning, 3000 steps, CTC + KL constraint towards the original) on simulated
  CW clips: contests, pile-ups, polar flutter, QSB, chirp, drift, QRN, nearby stations,
  16-45 WPM, also normal QSO text. Same inputs/outputs as the original (65 bins, 42 classes).
- Settings > "Decoder model": Original DeepCW / Contest (retrained by IU6CWS).
  Key `decoder.englishModel`. Changing the model reloads the inference worker.
  Files touched: `utils/inferenceProtocol.ts` (message `setEnglishModel`),
  `workers/inferenceWorker.ts`, `utils/inference.ts` (`setEnglishModelChoice`),
  `Decoder.tsx`, `i18n.ts`. Pile-up keeps using the original narrow model.
- Bandwidth: 50 and 75 Hz added (default still 150 Hz).
- Training and measurement tools in `training/` (see `training/LEGGIMI.md`).

## Changes in 1.6.0 (Windows: name and logging programs via UDP)

- On Windows too the app is called "CW DECODER CONTEST" (`app/main.js` APP_NAME). The
  settings stay in the "DeepCW" data folder, so they are not lost.
- `app/netlog.js` (new, Windows only): same interface as `mldx.js`.
  QSOs in ADIF via UDP (or WSJT-X "Logged ADIF" message, type 12); frequency from
  N1MM-style RadioInfo packets (port 12060); Log4OM Remote control (2241):
  GetRadioStatus, SetCallsign, WorkedBefore, Alive, ClearUI. Presets: Log4OM
  (ADIF 2234), HRD Logbook (2333), N1MM Logger+ (2333), Other. Configuration in
  `%APPDATA%\DeepCW\logger.json`; IPC channels `logger:*`.
- `web/src/Keyer.tsx`: `LoggerSettingsPanel` (Settings > Logging program,
  Windows only), "worked before" next to the callsign, Ctrl+L on Windows.
  Texts use the placeholder `{LOG}` instead of "MacLoggerDX" (`i18n.ts`).
- Windows package:
      npx @electron/packager . "CW DECODER CONTEST" --platform=win32 --arch=x64 \
          --out=../out --icon=../icon/icon.ico --app-version=1.6.0

## Changes in 1.6.1

- `web/src/Decoder.tsx`: if `getUserMedia` fails the error is no longer ignored:
  clear message in the bar (microphone denied, sound card busy, no input);
  if the saved device is gone it retries with the default one.
  Name "CW DECODER CONTEST" also in the bar and in the title on Windows.
- `app/main.js`: page errors, worker errors and crashes written to
  `cw-decoder.log` in the data folder (Windows: `%APPDATA%\DeepCW`).

## Changes in 1.7.0 (decoding, contests, rotator, distribution)

Build: `bash build-mac.sh` (ad hoc signed app + zip made with ditto in `out/`) and
`bash build-win.sh` (zip for Windows). GitHub releases: zips named
`CW-DECODER-CONTEST-<version>-mac-arm64.zip` and `CW-DECODER-CONTEST-<version>-win-x64.zip`
(the update notice reads the version from the file name).

Decoding
- `utils/textDecoder.ts`: confidence of each character = exp(maximum
  log-probability) over the character's frames (the models end with LogSoftmax).
  `utils/renderText.tsx`: below 0.85 the character is dimmer, below 0.7 even more
  (thresholds measured on the simulated II9P contest, see training/).
- `utils/morse.ts`, `hooks/useSignalMeter.ts`: WPM from character timing
  (median error 0.4 WPM on the simulated contest), S/N from the AFC estimate.
  Pile-up: WPM (median of nearby characters) and dB next to each station.
- `Station.tsx` `ReplayControls`, `hooks/useStationTools.ts` `useReplayBuffer`:
  memory of the last 32 s; replay through the decoder's band-pass filter and
  re-decode with the current model, the other model (key `en_alt` in the worker) and
  a 50 Hz filter.

Contests and DX
- `public/data/cty.json` from cty.dat (AD1C) with `tools/gen_cty.py`;
  `public/data/MASTER.SCP` from supercheckpartial.com. `utils/dx.ts`: country,
  locator → coordinates, bearing and distance, SCP (partial and one-letter).
  "Update SCP" downloads the file into the data folder (`app/update.js`).
- `utils/exchange.ts`: callsign, RST and number from the text after the last QSO.
- `hooks/useStation.ts`: settings (locator, rotator, CW pitch, sideband, ESM,
  auto CQ, matched speed...), contest dupes per band (localStorage
  `contest.worked.v1`).
- `app/rotor.js`: rotctld (`P az 0`, `p`), IPC channels `rotor:*`.
- Received number field; the sent number increases only when the QSO is logged.
  MacLoggerDX: `setRCVD` + "TX/RX" notes; ADIF: STX/SRX and STX_STRING/SRX_STRING.

Radio and keyer
- Zero beat (double click on the waterfall or button): MacLoggerDX
  `setVFOandMode "14.02550 CW"`; Log4OM `SetRxFrequency`/`SetTxFrequency` (Hz).
  New frequency = radio + (heard tone − CW pitch), the other way round in CW-L/CW-R.
- ESM, automatic CQ, keyer speed matched to the station (`Keyer.tsx`).

Pile-up: text history
- `hooks/usePileupHistory.ts`, `PileupOverlay.tsx`: to the left of the waterfall, one
  box per station at the height of its frequency with its last words
  (up to 220 characters, last 3 lines). Each letter has its exact time
  (count of audio samples, `totalSamples` in `useAudioProcessing.ts`,
  `timing` in `usePileupDecode.ts`): it is added when it is at least 2 s from the edge
  and only if newer than the last one taken, so overlapping windows do not
  repeat it. Spaces between words from the pause in Morse dots. Clickable callsigns.

Distribution
- `app/update.js`: at start-up it reads the GitHub releases and shows "New version"
  if there is a newer zip for the platform (it downloads nothing).
- `build-mac.sh`: ad hoc signature and `ditto -c -k --sequesterRsrc --keepParent`.

## Changes in 1.8.0 (cleaner text)

Ideas taken from a comparison with CW Shack by YO6UI (GPL-3); the code is written from
scratch for the neural decoder, no line copied.

Text correction
- `web/src/utils/textCorrector.ts` (new): splits words run together
  (F5OKBF5OKB → F5OKB F5OKB, CMTCQDE → CMT CQ DE, IU0OYTK → IU0OYT K) and
  joins split callsigns (IU0 OYT → IU0OYT). Scoring of the pieces: CW
  words, RST, known callsigns (SCP, mine, already heard alone twice), callsign
  shape; best split with dynamic programming. Cautious rules:
  a word shaped like a callsign is split only if it contains a known
  callsign; at most one unknown piece, never next to a callsign.
  Number after the report in digits (5NN T41 → 5NN 041). Text and character
  timing stay aligned (replay and confidence keep working).
- `web/src/hooks/useTranscriptSegments.ts` (new): applies correction and line breaks
  to the segments; re-corrects only the last 40, the others come from the cache. The original
  segments are kept for WPM and replay. Copy text with lines and time.
- Settings "Fix words run together and split callsigns"
  (`decoder.autoCorrect`) and "New line with the time when the station changes"
  (`decoder.lineBreaks`), both on.

New line on change of station
- `web/src/utils/cwAnalysis.ts` (new): for each segment, pitch (peak in the
  average spectrum, interpolated), dot length and dash/dot weight (envelope
  on the tone, threshold at half amplitude, two groups on the log of the duration), level.
  New line if, compared with the previous station: pitch ≥ 15 Hz, speed ≥ ×1.25,
  weight ≥ ×1.35, or two weak hints together (8 Hz, ×1.12, ×1.18, 8 dB).
  Speed and weight count only with a signal ≥ 14 dB above the nearby noise.
  New line also after 8 s of silence or a frequency jump.
- `useStreamingDecode.ts`: each segment has `wallTime`, `startSample` (absolute
  position, discarded audio also counts as time) and `stats`.
- `StreamingTranscriptDisplay.tsx`: new line with the UTC time (class `line-time`),
  the tooltip says why.

S/N
- It used to be measured on the audio after HamNoise (with "Listen + decoder"): the
  noise disappears and it showed 55-60 dB. Now `useSignalMeter` reads a separate
  buffer with the radio audio and `measureToneSnr`: tone power with the key
  down (90th percentile) against the median noise 80 to 300 Hz away,
  minus the 5 dB that noise alone gives.
- 3 s window (`DECODE_WINDOW_OPTIONS` in `const.ts`): waterfall and letters under the
  waterfall scroll twice as fast as at 6 s. It cannot go lower:
  AFC and S/N use the last 3 s of the buffer.
- Sharp waterfall (`hooks/useSpectrogramRenderer.ts`, setting "Waterfall style",
  key `ui.sharpWaterfall`, on): for each column only the peaks of the
  spectrum, drawn as a 5-pixel line at the interpolated frequency; noise floor
  removed (30th percentile, 8 dB threshold); for each frequency the key-down
  level is remembered and only signals above -6 dB are drawn, so dots and dashes
  stay separate. FFT unchanged (4096): two stations 60 Hz apart stay distinct.
  "Classic" restores the previous waterfall.
- Pile-up, station decoded twice (`findEchoTracks` in `utils/cwAnalysis.ts`,
  used by `hooks/usePileupDetection.ts`): a strong station also appeared at
  another frequency (e.g. 775 and 1775 Hz, harmonic/image/distortion of the
  audio chain) with the same text. Every second the envelope of
  each track over the last 6 s is compared: correlation ≥ 0.75 with another track at least
  10 dB stronger → it is a copy and is hidden.
- Sharp waterfall: a peak is drawn only if there was a nearby peak (±1 bin)
  in the previous column too: noise dots and vertical
  key-click dashes disappear.
- Pile-up: S/N of each station measured on the radio audio (`measureToneSnr`,
  ±20 Hz, every 1.5 s, prop `snrOverride` of `PileupOverlay`): before, with HamNoise
  on "Listen + decoder", it showed 50-90 dB even with no signal.
- Sharp waterfall: the "peak in the previous column too" rule applies only with
  columns ≤ 25 ms; with long windows (Pile-up) a dot takes 1-2 columns.
- Corrector: more whole words common in QSOs (ANTENNA, WINDOM, CONTEST...); the
  two-letter words that also occur inside normal words (IN, ON, OM, OP,
  MY, IS...) score low; without digits two sure words are needed (ANTON stays
  whole). Fragments of 1-2 letters allowed only next to reports/numbers:
  YURRST579H → Y UR RST 579 H, UFBHEREIN → UFB HERE IN.
- New line: with weak signals (less than 12 dB above the nearby noise) there is no new
  line for "another station" (pitch and timing wobble, the peak jumps to nearby
  stations) and a line shorter than 8 characters is not closed for this reason.
  New lines after 8 s of pause or a change of frequency remain.
- Sharp waterfall with no signal: many green dashes were visible (noise
  residue, especially after HamNoise, low but "spiky" compared with the floor).
  Now a peak is drawn only above -66 dBFS (the classic one starts at -70) and
  reaches full intensity 8 dB higher: with no signal it stays dark like the classic one.
- Sharp waterfall with HamNoise: the station looked weaker, broken and
  wavy compared with the classic one. Now:
  - brightness like the classic one (-70 dB black, -30 dB full), instead of the
    absolute -66 dB threshold;
  - hysteresis: it turns on at -6 dB from the key-down level and stays on
    down to -12 dB (QSB and HamNoise do not break the lines);
  - tone position smoothed and remembered between one element and the next
    (`lastPos`): dots and dashes of the same station on the same straight line.
- Sharp waterfall without HamNoise: the real radio noise (above -70 dB)
  showed as short dashes. Threshold on the column floor raised from 8 to 12 dB:
  on the simulator the noise goes from 1906 lit pixels to 102, and a weak
  station (about 12 dB below the strong one) stays visible.

## Changes in 1.9.0 (CAT and new interface)

- Direct CAT control of the radio (`app/cat.js`): Yaesu (FTDX101, FTDX10, FT-991A, FT-710…), Kenwood/Elecraft, Icom CI-V (IC-7300, IC-7610…) over a serial port, or Hamlib `rigctld` over TCP (port 4532).
  Reads frequency, mode and S-meter 4 times a second; zero beat moves the radio via CAT (without going through the logging program).
  When the port opens, DTR and RTS are lowered at once so the radio does not go into transmit. The CAT port cannot be the same as the keyer's.
  Option "RTS line high" for radios with the CAT RTS menu enabled (FTDX101: it does not answer without RTS high).
  Port can be typed by hand ("Other port…"), for example the MacLoggerDX virtual port.
  Settings saved in `cat.json` in the app's data folder.
- Modular top bar: Start/Stop, Normal/Pile-up mode, frequency with band/mode/CAT, S-meter, HamNoise, status, UTC time, commands (⌘K) and settings. It compacts on narrow windows.
- Signal strip under the waterfall: pitch with AFC lock, WPM, S/N with bar, zero beat, replay/re-decode, copy, clear.
- Settings in tabs: Audio, Decoder, Radio (CAT + logging program), Keyer, Station, Appearance.
- Waterfall: Hz scale, filter band with draggable handles, quick controls (width, window, colours, sharp/classic), 5 colour schemes (classic, amber, green, viridis, grey), callsigns on the tracks in Pile-up.
- Text: callsigns highlighted as labels, uncertain characters dimmer or coloured (yellow/red).
- fldigi-style QSO area: messages, typing, TX and the QSO log below.
- Themes Night, Green phosphor, Amber phosphor, Day (light); setup wizard on first start; command palette ⌘K / Ctrl+K and shortcuts (⌘, settings, ⌘1/⌘2 mode, ⌘E start/stop, ⌘J zero beat).
- Session log: the decoded text is saved with UTC time and frequency in `sessioni/YYYY-MM-DD.txt` in the app's data folder (can be turned off in the Decoder tab).

## Changes in 2.0.1 (Log and DX cluster in normal QSOs too)

- The Log / DX cluster window (`web/src/ContestDock.tsx`) is now available in normal QSO
  mode too, with no contest selected: title "QSO log · DX cluster", no RUN/S&P and no
  per-band summary. Callsign check with country, bands already worked,
  "WORKED BEFORE" on the band and "NEW COUNTRY" (DXCC never worked); log with RST
  sent/received (received and callsign editable with a double click, note in the
  row's tooltip); band activity from the DX cluster with new countries
  highlighted, click to go to the frequency.
- `web/src/hooks/useQsoLog.ts` (new): log of normal QSOs (key `qso.log`, last
  5000). `Keyer.tsx`: "Log QSO" outside a contest also adds the QSO here; logging
  program, ADIF file and UDP work as before.
- "Log/DX" button in the top bar, entry in the palette and ⌘D / Ctrl+D to show
  or hide the window (key `dock.normal`, on by default). In a contest the
  window stays always visible as before.
