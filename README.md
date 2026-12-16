# Shovara — Cinematic Camera

A web camera for cinematic photos and video. Open it on a phone, tap Continue and shoot. Shovara reads the camera's capabilities, records at the best quality the browser allows, and saves straight to Photos.

[![Deploy to Vercel](https://github.com/kymy07/Shovara/actions/workflows/deploy-vercel.yml/badge.svg)](https://github.com/kymy07/Shovara/actions/workflows/deploy-vercel.yml)

[Shovara repository](https://github.com/kymy07/Shovara)

Shovara is built with HTML, CSS and vanilla JavaScript, and uses WebGL for the film engine. There is no framework, no packages to install and no build step: the files are served directly from the repository root. It is tuned for iPhone Safari and also runs in Chrome on Android and desktop.

## Design and interaction

The interface follows the Apple Camera app: a full-bleed black viewfinder, frosted-glass controls (`backdrop-filter` blur and saturation), the system San Francisco font stack and iOS system colours. Icons are SF Symbols-style SVG line symbols drawn in `app.js`, and there are no emoji. Each look is shown as a colour swatch, and the welcome screen follows Apple's "What's New" layout, with tinted symbol rows and a blue Continue button.

- **Auto-tuned to the device:** after permission is granted, Shovara reads the camera's capabilities through `getCapabilities()` (maximum width, height and frame rate) and opens the stream at the best tier available: 4K, 1080p or 720p. A spec card in Settings shows the detected device, lens, hardware maximum, active recording format and bitrate.
- **Photo and Video modes:** a PHOTO / VIDEO switch above the shutter, as in the Camera app. Photos use the camera's largest frame (up to 12 MP on recent iPhones) and are saved as 95% JPEG. They have an optional 3 s or 10 s self-timer.
- **Film looks:** 36 looks in a scrolling glass strip: Original, Blockbuster (teal and orange), Alley (dark backstreet: crushed shadows, teal-green shade, amber street-lamp highlights), Neon Night (deep blue shadows and magenta neon), Kodak 2383, Golden Hour, Noir, Midnight, Eterna, Dreamy, Dune, Vivid, Vivid Warm, Vivid Cool, Dramatic, Clean, Seoul, Tokyo, Peach, Cream, Cafe, Pastel, Vintage, Retro 70s, Instant, Disposable, VHS, Y2K, Sunset, Ocean, Forest, Autumn, Cyber, Bleach Bypass, Mono and Sepia. Each look is a set of exposure, contrast, saturation, white balance, faded or crushed blacks, midtone gamma, extra vignette and split-toning values, applied by a WebGL fragment shader.
- **Full screen:** the viewfinder fills the phone screen by default (the Full-screen viewfinder switch toggles fit and fill). Android Chrome and iPad enter full screen when the camera starts; on iPhone, Safari keeps its address bar unless Shovara is opened from the Home Screen, and the intro shows how.
- **Cinema tools:** letterbox bars at 1.85, 2.00, 2.39 or 2.76:1 (applied when the frame is landscape, so portrait video stays full frame), adjustable film grain and vignette, and a rule-of-thirds grid. All of them are baked into the saved file.
- **Two recording pipelines:**
  - **Graded:** the GPU renders each camera frame with the look, and `canvas.captureStream()` feeds MediaRecorder.
  - **Native:** with Original selected and bars, grain and vignette off, the camera stream goes straight to MediaRecorder. This gives the highest quality.

  The top chip shows the active pipeline.
- **Codec and bitrate:** H.264 MP4 by default, for compatibility with Photos. HEVC is offered when the browser supports it, with WebM as a fallback elsewhere. The bitrate is calculated from resolution × frame rate. Standard, High and Max presets are available; Max at 4K30 is about 55 Mbps.
- **Best settings by default:** a phone needs no setup. Resolution, frame rate and bitrate all start on Automatic: the highest resolution the camera exposes, the highest frame rate it reports (up to 120 fps where the browser offers it; Safari often stops at 60 even on phones whose Camera app shoots 4K120) and the Max bitrate. Settings can still fix the frame rate at 24, 30, 60 or 120; options above the hardware maximum are disabled.
- **Lenses and zoom:** on iPhones that list several back cameras (Ultra Wide, Wide, Telephoto, Dual or Triple), a lens picker appears in Settings. Zoom buttons and pinch-to-zoom appear when the camera supports the `zoom` constraint. A flash (torch) button appears when the camera supports the `torch` constraint.
- **Clean audio:** the microphone opens with echo cancellation, noise suppression and auto-gain turned off, in stereo at 48 kHz where the device allows. Audio is recorded at 192 kbps.
- **Save to Photos:** a Save button appears on the camera screen after each photo, and the review sheet opens after each video. Both use the Web Share API with the file attached; on iPhone, **Save Image** or **Save Video** in the share sheet puts the file in Photos. **Save All** sends every unsaved shot through one share sheet. Where file sharing is unavailable, the files download instead.
- **Save Automatically (Android):** each shot downloads as soon as it is taken, with a switch in Settings. iPhone browsers do not let a website write to Photos without the share sheet, so the switch is hidden there.
- **Library:** the thumbnail button opens the shots, with a checkmark on saved items. Shots are kept in IndexedDB, so unsaved ones survive closing or reloading the tab; the browser can still clear them when storage runs low. Saved shots are removed a day after saving. A shot counts as saved once the share sheet completes or a download starts, because browsers do not report where the file went.
- **While recording:** a Screen Wake Lock keeps the display on. The canvas size is fixed until recording stops, so rotating the phone does not change the output size. Recording stops cleanly if the tab is hidden, and the camera reopens when the tab returns.
- **Installable:** a web manifest, an Apple touch icon and a network-first service worker. Add to Home Screen opens Shovara full screen, like a native app.

The layout adapts to landscape phones: the shutter column moves to the right edge, as in the Camera app. Settings, Review and Gallery are bottom sheets with a grabber, and Space triggers the shutter on desktop.

## Files

```text
Shovara/
├── index.html              # App shell: viewfinder, controls, intro, settings/review/gallery sheets
├── styles.css              # Glass materials, Camera-style controls, sheets, landscape layout
├── app.js                  # Camera detection, WebGL film engine, recording, photo, save/share
├── sw.js                   # Network-first service worker for the app shell
├── manifest.webmanifest    # PWA manifest (full screen, any orientation)
├── icon-512.png            # App and Apple touch icon
├── vercel.json             # Disables Vercel Git deploys; sets camera/mic Permissions-Policy
├── .vercelignore
└── .github/workflows/
    └── deploy-vercel.yml   # Production deploy on every push to main
```

## Run locally

The browser allows camera access only in a secure context: `https://`, or `localhost` on the same machine.

```bash
git clone https://github.com/kymy07/Shovara.git
cd Shovara
python -m http.server 8000
```

Open <http://localhost:8000/> on the computer. To test on a phone, use the deployed Vercel URL, or an HTTPS tunnel such as `npx localtunnel --port 8000` or `cloudflared tunnel --url http://localhost:8000`. A plain `http://192.168.x.x` address will not get camera access.

## Editing

**Looks:** each entry in the `LOOKS` array in `app.js` has an id, a name and the shader parameters (the swatch colour is derived from them):

| Key | Meaning |
| --- | --- |
| `exp` | Exposure multiplier |
| `con` | Contrast around mid-grey |
| `sat` | Saturation (0 is monochrome) |
| `temp` / `tint` | White balance: warm/cool and magenta/green |
| `fade` | Lifted blacks for a matte finish; negative values crush shadows |
| `gamma` | Optional midtone gamma; above 1 darkens midtones while keeping bright lights |
| `vig` | Optional extra vignette added to the user's setting |
| `split`, `sh`, `hi` | Split-toning strength, shadow colour and highlight colour (RGB, 0.5 is neutral) |
| `bw` | 1 for black and white |

**Film engine:** the `FS` fragment shader in `app.js` applies the look, letterbox, vignette and grain in one pass. The shader uniforms are set in `render()`.

**Defaults:** the `DEFAULTS` object in `app.js` sets the starting mode, look, frame rate, bars, grain, vignette, bitrate and toggles. The user's choices are saved in `localStorage` under `shovara.settings.v2`; changing the key resets everyone to the new defaults.

**Theme:** CSS custom properties at the top of `styles.css` control the accent colours, glass opacity and the animation easing curve.

**Bitrate:** `bitrateFor()` in `app.js` uses bits-per-pixel presets (`standard` 0.08, `high` 0.14, `max` 0.22), limited to between 3 and 100 Mbps.

## Browser notes

- **iPhone:** use Safari, or the Home Screen app. In-app browsers (Instagram, TikTok, Facebook) block the camera; Shovara detects them and asks the user to open the page in Safari.
- Web apps cannot use the iPhone's built-in Cinematic mode (depth blur), ProRes, Log or the stabilisation modes. Shovara's look comes from its own grading, bars and grain.
- The maximum resolution and frame rate depend on what the browser exposes, which can be lower than the native Camera app. The spec card shows what the device reports.
- 4K in the Graded pipeline is GPU-heavy. If an older phone drops frames, choose 1080p or the Native pipeline.

## Deployment

Deployment runs through GitHub Actions. Every push to `main` starts the **Deploy to Vercel** workflow ([`.github/workflows/deploy-vercel.yml`](.github/workflows/deploy-vercel.yml)), which publishes the repository to the Vercel production site:

```bash
git add -A
git commit -m "Update Shovara"
git push origin main
```

You can follow each run in the repository's **Actions** tab; the run summary links to the deployment. You can also start the workflow by hand from that tab with **Run workflow**.

`vercel.json` turns off Vercel's own Git deployments (`git.deploymentEnabled: false`), so each push deploys only once, through the workflow.

The workflow needs three repository secrets under **Settings → Secrets and variables → Actions**:

| Secret | Value |
| --- | --- |
| `VERCEL_TOKEN` | A Vercel access token from <https://vercel.com/account/settings/tokens> |
| `VERCEL_ORG_ID` | The `orgId` in `.vercel/project.json` after running `npx vercel link` |
| `VERCEL_PROJECT_ID` | The `projectId` in the same file |

The site is static and deploys from the repository root, with no framework preset, build command or install step. `.vercelignore` keeps `README.md`, `.github/` and local environment files out of the deployment.

A manual deploy with the [Vercel CLI](https://vercel.com/docs/cli) is still possible: `npx vercel deploy` creates a preview, and `npx vercel deploy --prod` publishes the local files. The `.vercel/` folder and `.env.local` file created by `vercel link` are machine-specific and are listed in `.gitignore`.

## Contact

[GitHub](https://github.com/kymy07)
