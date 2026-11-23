# Validation record

Framing update (2026-11-13): the local previews now use a centered camera with responsive fitting and different sample sizes. All eight Node tests and the production build pass; the desktop preview was visually verified with all three planets fully inside their frames. The original pixel-equality results below are historical; clipping and camera position deliberately differ now. The comparison harness explicitly restores the original camera pose to keep surface comparisons meaningful; that browser comparison was not rerun for this update.

Validated on 2026-11-12 in the local Brave browser, with its existing browser zoom/device pixel ratio retained.

- Node 24.14.1, npm 11.15.0.
- TypeScript checking and Vite production build pass.
- Four original-baseline Node tests pass: reference seed/sprite selection (including invalid-level/fallback cases), exact procedural texture bytes and repeatability, scale/rotation arithmetic, and all 132 asset checksums.
- All three planet types produce **identical texture bytes and identical rendered RGBA pixels** against the captured original viewer module, in the same browser at a fixed angle, no stars, level 1 and size 4. The compared drawing buffers are 670 × 403 pixels at the current browser DPR/zoom.
- Main page contains three `three.js r169` canvases, each measuring 478.4 × 288 outer CSS pixels at maximum content width.
- At viewport width 1023, all previews are square, occupying 30% of their row (approximately 297.38px at this browser zoom).
- At viewport width 1024, all previews switch to 376 × 288 outer CSS pixels; the canvas resizes to the host's rounded 375 × 287 client size.
- At viewport width 390, all previews remain square (approximately 107.51px), with no page overflow.
- Browser lifecycle checks pass: pause/resume, resize, offscreen render suppression, visibility resume, animation/observer cleanup on unmount, and remount with exactly one canvas.
- Four additional scheduler tests pass: a 30 FPS average cap at 60/120/144 Hz with unchanged angular speed, zero callbacks while paused, one render per coalesced invalidation, hidden-time exclusion, no catch-up render bursts, and disposal.
- After optimization, the instrumented Brave lifecycle test measured **28.7 FPS** under a 30 FPS cap; paused previews had **zero draw calls and zero scheduled animation callbacks**, and paused resizing rendered exactly one frame. Document visibility, offscreen suppression, visibility resume, cleanup, and remount checks all passed. The same fixed-angle pixel comparisons still passed for all three types at the unchanged 670 × 403 drawing-buffer resolution.
- Temporary viewport overrides were reset after testing.
- The dependency audit reports zero vulnerabilities after replacing the optional test framework with Node's built-in test runner.

![Verified local preview](preview.jpg)

![Optimization browser checks](optimization-checks.jpg)

## Repeat browser validation

Run `npm run dev` and open `/validation.html` in Brave. The three comparison sections automatically compare generated texture bytes and captured WebGL pixels. Click **Run lifecycle checks** to exercise the actual React component's pause/resume, container resize, offscreen suppression, visibility resume, unmount cleanup, and remount behavior.

The lifecycle test also dispatches a visibilitychange event with a temporary document.hidden override to exercise the hidden-document handler, then restores the native property. It measures drawing calls directly, checks zero scheduled frames while idle, and checks that paused resizing draws exactly once.

The reference adapter and WebGL/scheduling instrumentation exist only on this development page. The production build includes only `index.html` and its application modules, plus the public sprite assets.

Pixel equality is a same-browser test, not a promise of identical rendering across GPU drivers or browsers. Ordinary animated previews use nondeterministic stars and unmatched rotation phases; compare them visually rather than treating their whole-frame screenshots as golden images.
