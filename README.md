# meandelman.com

My portfolio site: [meandelman.com](https://meandelman.com). I'm an electrical engineering student at the University of Maryland, and the site is laid out like a circuit board: each project is a block diagram you can explore, with the real code behind it.

It's plain HTML, CSS and JavaScript with no framework or build step, hosted on Cloudflare Pages. A short home page links to one page per project (`/buildfest`, `/otv`, `/brimcam`, `/pluto`, `/hippocampus`), where the full write-ups, diagrams and 3D walkthroughs live.

## What's in it

- **Exploded hero.** Scrolling takes the home page's board apart into its layers; the core turns out to be green protoboard with an LED sign that lights up PORTFOLIO.
- **Project cards** on the home page, each playing its project's 3D scene on its own while it's on screen.
- **Block diagrams** for each project. Hover a part to see what it does and open the real firmware behind each part of the robot.
- **Scroll-driven signal flow.** Each diagram pins in place while copper fills its traces from inputs to outputs.
- **OTV photo gallery.** Swipe or arrow through the bench photos, newest build first.
- **OTV route replay** on a to-scale ENES100 arena, with a live status readout.
- **Calm scrolling.** Wheel and trackpad scrolling is smooth (Lenis) at about half the usual sensitivity, paced so a hard flick can't race past the scroll animations. In the OTV course, a chapter that has finished playing glides on to the next with one scroll. Touch screens scroll natively.
- **Small extras:** a serial monitor (press the backtick key) with a hidden thermal view, an oscilloscope intro and a few other hidden things. The site is dark only.
- **Print stylesheet** that turns a page into a datasheet.

## Files

| File | What it is |
|---|---|
| `index.html` | Home: the hero, project cards, experience and contact |
| `buildfest.html`, `otv.html`, `brimcam.html`, `pluto.html`, `hippocampus.html` | One page per project, with tabs across the top to move between them |
| `styles.css` | All styles (dark only) and print |
| `main.js` | Diagrams, phone parts lists, route replay, scroll scenes |
| `visuals.js` | The hero (exploded layers, protoboard sign), component artwork, schematic view, linked animations, card art |
| `extras.js` | Code viewer, replay status, serial monitor, thermal view, easter eggs |
| `404.html` | The "Open circuit" page. Links are absolute, since it's served at whatever address was broken |
| `_headers` | Cloudflare Pages response headers: security headers (CSP, HSTS, no framing) and long caching for `vendor/` and `fonts/` |
| `photos.py` | Resizes photos in `photos-in/` into `photos/` and strips their metadata |
| `build.sh` | Builds `dist/`: copies the site, hashes the CSS/JS/résumé links, stamps the revision, minifies |
| `check.py` | Checks `dist/` for broken internal links, missing anchors and missing assets |
| `deploy.sh` | Manual deploy: `build.sh`, `check.py`, then Wrangler to Cloudflare Pages |
| `.github/workflows/site.yml` | Builds and checks every pull request; deploys `master` to Cloudflare Pages |
| `vendor/` | [Lenis](https://github.com/darkroomengineering/lenis) smooth scrolling (MIT) and [three.js](https://threejs.org) 0.170.0 for the 3D OTV (MIT) |
| `otv3d.js` | The 3D scenes: the OTV tour, the course run (scroll between stops; the pool, the underside and the limbo play out on their own), the exploded BrimCam cap (which then lands on a mannequin's head, follows its gaze to the plate, takes the shot and cuts to real footage from `img/brimcam/pov.mp4` when that file exists) and Pluto as a 3D sequence diagram (one lane per service, each message an arrow, lane heads that fill in and stick with you as you scroll). Also plays the home page cards on a clock. Loads three.js and the model only when a scene is near (on the home page, once the visitor first scrolls, taps or moves the mouse, or the cards come near) |
| `brimcam-elec.js`, `brimcam-elec.css` | The BrimCam electronics walkthrough: the XIAO ESP32S3 Sense, battery, switch and touch pad in 3D, wired as built. Scrolling moves the camera from part to part, with callouts, current pulses along the wires, the shield lifting off the chip and the Sense board dropping away |
| `hippo3d.js` | The Hippocampus brain: the app's own brain-building code and shaders (from [micah-andelman/hippocampus](https://github.com/micah-andelman/hippocampus)) driven by scroll through seven stops, with the app's made-up demo memories. Also plays the Hippocampus card on the home page. It has its own file and its own WebGL context because it is all custom shaders, not lit models |
| `models/brain.bin` | The brain surface: FreeSurfer's fsaverage5, packed by the Hippocampus repo's `tools/make_brain.py`. A modified copy, so `models/LICENSE-freesurfer.txt` and `models/NOTICE-brain.txt` must stay beside it |
| `models/otv.glb` | The OTV, converted from the team's Onshape STEP export (meshopt-compressed). The Arduino, breadboard and wiring are drawn in `otv3d.js` from photos |

## Run it locally

```sh
python -m http.server 8765
```

Links between pages use the `.html` names so this works; on Cloudflare they redirect to the clean URLs. The `_headers` file only applies on Cloudflare, so to test it use `npx wrangler pages dev .` instead.

## Deploy

Pushing to `master` deploys. GitHub Actions runs `build.sh` and `check.py`, then deploys `dist/` with Wrangler. Pull requests run the same build and checks without deploying, so a broken link or missing file fails the PR instead of reaching the site.

The deploy needs two repository secrets, `CLOUDFLARE_API_TOKEN` (a token with Account > Cloudflare Pages > Edit) and `CLOUDFLARE_ACCOUNT_ID`. Without them, pushes still build and check but skip the deploy.

To deploy by hand from this machine:

```sh
./deploy.sh
```

### Part photos

Put originals in `photos-in/` (git-ignored, since they can carry location data), run `python photos.py`, and commit what it writes to `photos/`. Those are resized JPEGs with the metadata stripped. The deploy only ships photos that are committed.

### Adding a file

`build.sh` copies an explicit list of files, so a new top-level CSS or JS file has to be added to its `cp`, hash and minify lines or it won't ship. `check.py` catches a page that links a file the build left out.

## How it was built

I designed the site: the circuit-board concept, what each page shows and how it should behave. Built with [Claude Code](https://claude.com/claude-code).
