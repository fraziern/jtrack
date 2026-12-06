# User guide

How each part of JTrack behaves. To get started, see the [README](../README.md).

Use **desktop Chrome or Edge**. Firefox runs, but at about half the frame rate on 1080p60 clips.

## Video sources

- **Open a clip** (file picker or drag-and-drop) and play, pause, scrub, or change speed (0.1×–2×). Space toggles play.
- **Live camera**: choose _Camera_ in the Source menu (front camera, up to 1280×720 at 60 fps). Switching back to _Clip_ resumes the last clip and turns the camera off.
- **Mirror** toggle (on by default) flips the display only.

## The screen

- **The screen**: while you juggle, only the video, the targets and their feedback, and a large score in the top-right corner are shown (the top center is reserved for the drill countdown). Move the mouse to the left edge to slide in the settings drawer (and, for a clip, to the bottom edge for the playback bar); each slides away after about 2.5 s without movement near it. The cursor hides after the same time without movement. On a touch screen, tap near the left or bottom edge. The score can count points or hits only (1 per hit): switch it with **Score** in the drawer; under it, the score of the left and right targets as drawn. The tracker HUD (frame rate, timings, tracks) is off until you switch it on in the drawer or press **H**. The full session stats are in the drawer’s Session group.
- **Trails**: the **Trails** menu in the drawer (Off, 1–5) draws a short, smooth tail behind each ball in flight: 1 Comet, 2 Ball color (default), 3 Beads, 4 Neon, 5 Psychedelic. Looks 1–4 stay behind the ball. The tracker’s own debug drawing (its trails and rings, and the detector boxes) shows only with the tracker HUD on.

## Setting up targets

- **Setting up** (no pattern box to draw): the app starts in Practice mode when there is no saved setup, so throw a few (or turn Practice on, with its switch or the **P** key); each apex leaves a dot that fades over 30 s (Trail slider). Click **Suggest targets** (4 or more dots): the targets appear at the middle of those dots, mirrored about the middle of your pattern. Then move them if needed: drag a circle to move both (mirrored), drag its edge to resize, **Shift-drag anywhere to shift both targets together** across the screen. **Start** counts down 5 s so you can get back in position, then clears the dots and starts scoring. Under the hood the targets hang on a pattern box that Suggest makes from your throws and keeps hidden (1.5 times as wide as their spread, which is what the radius presets are a fraction of); the **Pattern box** switch is optional, to draw or adjust one yourself.
- **Difficulty**: Easy, Medium and Hard each remember a target radius (15%, 10% and 6% of the pattern box width to start). Pick one, then set its size with the Radius slider; picking it again later recalls that size. Saved with the setup.
- **Auto-correct targets** (Targets group, on by default): in each round or untimed run, 5 s after the first scored throw (later if there are fewer than 4, or none on one side), and again after a drop (2 s without a throw; “Auto-correct active again”), 5 s from the next throw, both targets glide together to fit where your throws are peaking, with a “Targets adjusted” message. The throws it measured (those since the start or the last drop) are scored again against the new position, which is saved. Spacing and size do not change, and only hits and misses are used: a throw more than a radius below a circle does not count, so targets set far above your throws stay put.
- **Tracking zone:** once there is a pattern box (drawn, or made by **Suggest targets**) and Practice is off, the tracker ignores balls and color blobs far from it: more than 0.6 box widths to a side, 0.75 box heights above or 1.5 below. The tracker HUD (H) draws the zone as a dashed amber rectangle (faded in Practice, when it ignores nothing) and counts what it dropped (`zone`); detector boxes outside it are drawn faintly. It also stretches to take in targets dragged away from the box. The box is saved across reloads and carries over to another clip or camera, so if you or the camera moved or the framing differs, balls outside the old zone are ignored: turn Practice on, click **Clear box**, throw a few and Suggest again.

## Rounds and results

- **Start a round with the camera:** click the video or press Space to start the Start countdown (or the untimed run); the same click or Space cancels the countdown or ends a round in progress. With a clip, Space stays play/pause, so click or use Start.
- **Timed drill**: the **Round** menu (Practice group) sets a round length (default 1 min, or Untimed). **Start** counts down 5 s, then scores for that long with a timer at the top center, and ends with the **round dashboard** (below). Again or Close from it.
- **Round dashboard**: when a round (timed, or an untimed run) ends, a full-screen summary shows every scored peak on a dimmed still taken as scoring began, colored from pale yellow (early) to deep purple (late) with a tooltip per dot; beside it the score, accuracy and left/right numbers, tempo (average BPM, a peak being a beat, and its range), spread per circle, and how the last third compared with the first and the round with earlier ones of the same length and level; across the bottom, each circle's height and sideways offset from its target over the round (in target radii) and the tempo, with a faint upright line at every peak. Drops (2 s or more without a scored throw) are shaded on those graphs and not counted in the tempo. It shows the latest round only: closing it discards the peaks and still, and only the totals go to Round history.
- **Round history**: every finished round with at least one throw is saved in this browser (`localStorage`, the newest 200): date, length, level, points, hits and best streak. **Round history…** at the bottom of the drawer's Practice group (disabled until a round is saved) shows the totals, the change in average points over the last 5 rounds against the 5 before, a points chart and the newest rounds. **Clear history** deletes them. Nothing leaves the device.

## Saving and offline use

- **Saved setup**: the mirror toggle, pattern box (with the frame it was drawn on), target position and radius, the auto-correct switch, which of the box and targets are shown, and the last source are kept in this browser’s localStorage and restored on reload. A reload goes back to the camera if that was the source; a clip has to be opened again. Nothing leaves the device.
- **Offline and install**: a production build (not the dev server), served over HTTPS or localhost, installs a service worker on the first visit; after that the app opens without a network, using the default models (`ball-416`, and `ball-320` for the WASM fallback; the pretrained models work offline once they have been used). Chrome offers to install it as an app.

## Detector

The detector (settings drawer) runs a YOLO model in your browser on WebGPU, falling back to WASM. The default, `ball-416`, is fine-tuned for red, green and blue LED balls (it runs as `ball-320` on WASM, which is faster there). The other models in the menu are pretrained on general objects, don’t detect LED balls well, and have to be [exported first](development.md#models).

**Laptops with two GPUs:** Chrome on Windows ignores the app’s request for the high-performance GPU. When the HUD’s GPU looks integrated (Intel other than Arc, or AMD `gcn-5`), the `detector` line adds a hint. Fix it once by setting the browser to _High performance_ in Windows Settings → System → Display → Graphics (or enabling `chrome://flags/#force-high-performance-gpu`) and restarting it.

## Troubleshooting

- **Balls are not tracked, or the HUD shows `detect ms` far above about 25–35 ms and `cadence every 8 frames`:** on a laptop, check that it is plugged in and that the Windows power mode is not a power-saving one. On battery with the Silent plan the GPU slows the detector about 5× (24 ms became 110–145 ms on an RTX 3070 Laptop), detections then arrive too rarely to follow a throw, and the tracker finds no balls. The same laptop plugged in tracked normally. The HUD's first line, `version`, is the git commit the app was built from (`+dirty` when tracked files have uncommitted changes); a running dev server shows the current commit after a page reload. The HUD shows a `warning` line (`detector slow (N ms a round): …`) when the smoothed detection round trip is over 80 ms after the first 15 rounds.
- **The installed app shows `ERR_CONNECTION_REFUSED`:** it was probably installed from the dev server (`localhost:5173`), which has no offline cache, or its cache is missing. Install it from a production build as in the [README](../README.md#installing).
- **Reporting a bad track:** with the tracker HUD on or off, **Save track log** in the settings drawer downloads a JSON record of what the tracker saw and decided (positions only, no video). Press it right after the problem, so the moment is easy to find.
