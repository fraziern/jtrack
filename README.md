# JTrack

A browser app that watches you juggle LED balls through a webcam, tracks every ball, and scores your throws against two virtual **targets** at the top of your pattern. Aim each throw's peak at a target, then use the **analysis dashboard** after each round to see how accurate and consistent you were, and what to work on.

Everything runs on your device: no video or frames leave the browser.

## Features

- **Analysis dashboard** after every round: where each throw peaked, how your accuracy, drift and tempo changed, and how you compare with earlier rounds ([details below](#analysis-dashboard)).
- **Custom-tuned ball detector:** a YOLO model fine-tuned specifically on LED juggling balls (red, green and blue), which general-purpose models mostly miss. It identifies each ball's color, runs in your browser, and its weights are included ([training details](training/README.md)).
- **Ball tracking** from a live camera or a video file, combining that detector with a motion tracker. No special hardware beyond LED balls and a webcam.
- **Targets that fit your pattern:** throw a few practice throws and the app suggests two symmetrical targets. Drag to move or resize them, or pick Easy, Medium or Hard.
- **Instant feedback:** each throw is scored at its peak, with a target flash, score and tone on a hit and a marker on a miss.
- **Auto-correcting targets** that shift to where you are actually throwing early in a round.
- **Timed or untimed rounds**.
- **Round history** with simple trends, stored in your browser.
- **Ball trails** in several styles, and a mirrored view.
- **Installable and works offline** once loaded.

## Analysis dashboard

When a round ends, a full-screen dashboard breaks it down:

- **Peak map:** every scored throw's peak plotted on a still of you from the round, colored from pale yellow (early) to deep purple (late), so you can see how tightly your throws group and where they wander. Hover over a dot for its details.
- **Accuracy and score:** overall, and for the left and right targets separately, to show which side needs work.
- **Spread:** how consistent your peaks are around each target.
- **Height and sideways drift:** each side's offset from its target over the whole round, to catch a pattern that creeps up, down or apart.
- **Tempo:** your average beats per minute and its range, graphed over the round. Drops are shaded and left out of the tempo.
- **Progress:** the last third of the round compared with the first, and the round compared with earlier ones of the same length and difficulty.

The detailed dashboard covers the latest round, so look it over before closing it. Totals for every round are kept in **Round history**, with a points chart and your recent trend.

## Requirements

- Desktop **Chrome or Edge**. A GPU with WebGPU support is strongly recommended; without it the app falls back to a much slower mode.
- **LED juggling balls** in red, green and blue. The detector was trained on one set of balls in a few indoor rooms, so other balls and setups may track less well.
- A webcam (60 fps is best) or video clips of your juggling.
- To install from source: [Node.js](https://nodejs.org/) 22.18 or newer, and git.

## Installing

```bash
git clone https://github.com/fraziern/jtrack.git
cd jtrack
npm install
npm run build
npm run preview    # serves the app at http://localhost:4173
```

Open <http://localhost:4173> in Chrome or Edge. The ball detection models are included.

To install it as an app, wait for **Ready to work offline**, then use the browser's install option. After that it opens without the server running. To update, pull the latest code, run `npm run build` and `npm run preview` again, open the app, wait about a minute, then close all its windows and reopen it.

To host it for others, see [DEPLOYMENT.md](DEPLOYMENT.md).

## Quick start

1. **Pick a source:** move the mouse to open the settings drawer, then choose **Camera** in the Source menu and allow access. Or open a video file (or drop one on the page).
2. **Practice:** on first launch the app is in Practice mode (otherwise press **P**). Juggle for a bit; each throw's peak leaves a dot.
3. **Set targets:** click **Suggest targets** (it needs at least 4 dots). Drag a circle to move both, drag its edge to resize, or Shift-drag to shift them sideways or up and down together.
4. **Play:** click **Start** (or click the video). After a 5-second countdown, throw so that each ball peaks inside a target. The score is at the top right.
5. **Review:** when the round ends (1 minute by default, set with the **Round** menu), study the [analysis dashboard](#analysis-dashboard), then choose **Again** to try to improve on it.

Press **H** for a performance readout if tracking seems poor, and see [Troubleshooting](docs/user-guide.md#troubleshooting).

## More information

- [User guide](docs/user-guide.md): every feature and setting, and troubleshooting
- [Deployment](DEPLOYMENT.md): hosting your own copy
- [Development notes](docs/development.md): project status, setup, testing and dev tools
- [Training](training/README.md): the detector models and how to train your own
- [Specification](SPEC.md): design decisions and plan

## License

[AGPL-3.0](LICENSE). The detector uses Ultralytics YOLO (AGPL-3.0). If you host a modified version, you must offer its source to its users; see [DEPLOYMENT.md](DEPLOYMENT.md#4-agpl-30-obligations).
