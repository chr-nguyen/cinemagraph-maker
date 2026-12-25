# Cinemagraph

Open [index.html](index.html) directly in a modern desktop browser. The editor runs locally without a server, API key or model download.

![Stillwater, a three-second looping example with animated reflections](stillwater.gif)

## Try it

1. Use **Open photo**, drag a JPEG, PNG or WebP onto the editor, or paste a copied image. If a preview blocks the file chooser, open the standalone index.html directly in Firefox or Chromium. The editor resizes photos to fit within 800 × 800 pixels and composites transparency on white.
2. Draw around an area with **Lasso** and release to close the outline. Alternatively, pick a thumbnail under **Loop suggestions** to load its mask and suggested effect.
3. Choose an **Effect** and press **Play**. Try low strength first. A longer duration slows the cycle.
4. Choose **Export GIF**, then **Save GIF**. Watch the saved result over several cycles. GIF color reduction can hide subtle motion or introduce banding.

## Selecting and refining a loop

- **Replace** draws a fresh selection. **Add** (Shift) and **Subtract** (Alt) let you combine outlines and cut holes. Press Esc to cancel a lasso while drawing. A click alone leaves the mask unchanged.
- **Paint** and **Erase** touch up individual edges. Use **Show mask** to inspect the highlighted area.
- Choosing a suggestion pauses playback, shows the mask, sets the effect and switches the lasso to **Add**. **Undo** restores the previous mask and effect. Nothing is selected automatically on your own photos.

## Choosing an effect

| Effect | Try it on | What it does |
| --- | --- | --- |
| Directional flow | Mist, fog or a stream | Blends two moving copies in one of eight directions. Reduce strength if detail appears doubled. |
| Light sweep | Metal, glass or text | Moves a band of light across the selection in the chosen direction. |
| Pulsing glow | A window or a sign | Brightens and dims the whole selection smoothly. |
| Lamp flicker | Candlelight | Varies brightness with an uneven, repeating rhythm. |
| Water ripples | Reflections | Simulates small waves. |
| Gentle sway | Leaves or fabric | Moves side to side. |
| Soft drift | Steam | Rolls and curls. |

Each selection uses one effect at a time. Lighting effects sample colors from twelve phases for the shared GIF palette. For an easy demo, switch the lake to **Light sweep** and try different directions.

## Research and design

A cinemagraph combines a still composition with repeating movement in selected regions. [Jamie Beck and Kevin Burg describe the technique in TIME](https://time.com/3388024/when-photos-come-to-life-the-art-of-the-cinemagraph/). [Flixel explains the traditional still-frame mask](https://blog.flixel.com/what-is-a-cinemagraph-how-do-they-work/). GIF is one delivery format.

A loop needs continuity in position and speed. A repeated endpoint holds the same pose for two frame intervals. Instead, the renderer evaluates periodic displacements at phases 0, 1/N, …, (N−1)/N. Playback supplies phase 1 by returning to frame zero. Each frame lasts five hundredths of a second, using the timing units in the [GIF89a specification](https://www.w3.org/Graphics/GIF/spec-gif89a.txt). A shared palette and transparent deltas keep stationary pixels stable. Preview shows the pre-quantized frames.

**How suggestions work.** Local image analysis ranks up to four connected regions using brightness contrast, color, texture, edge orientation, shape and position. It looks for highlights, foliage, horizontal reflections and soft cloud-like areas. Suggestions are estimates. For example, horizontal stripes can resemble reflections. Some photos yield no matches. The detector uses visual rules without a trained object recognition model. The animation uses periodic changes in texture position or light intensity.

**Next research direction.** [Holynski et al., CVPR 2021](https://eulerian.cs.washington.edu/) estimate a flow field from one photo and blend forward and backward motion in feature space. For a waterfall, that could preserve continuous downstream motion where simple back-and-forth playback would visibly reverse gravity. A future learned flow model could supply motion within the editable mask. The current editor does not include their model or weights.

## Development

Edit editor.html, style.css and the JavaScript files. Run `python3 build.py` to refresh the self-contained index.html. This keeps the editor usable when the browser can only read the selected HTML file.

## Verification

Run `node tests/selection.cjs` for lasso geometry and suggestion fixtures. Run `node tests/import.cjs` with Node.js 20+ and FFmpeg to exercise the bundled editor with simulated file selection, drop, paste, suggestion and lasso events. To check the native picker, open index.html in a desktop browser, click **Open photo**, select a photo and verify its filename and image replace the demo. Repeat with the same file.

Run `node tests/loop.cjs` with Node.js 20+ and FFmpeg on PATH. An optional output path saves the 320 × 200 ripple test GIF. Tests cover phase closure, infinite looping metadata, decoded frame count, stationary pixels, and the last-to-first mean absolute change relative to ordinary steps for all presets. The threshold is a regression check for this fixture. Visual review remains necessary for other images and for artifacts within the mask.
