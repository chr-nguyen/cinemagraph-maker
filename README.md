# Cinemagraph

Open [index.html](index.html) directly in a modern desktop browser. The editor runs locally without a server, API key or model download.

![Stillwater, a three-second looping example with animated reflections](stillwater.gif)

## Try it

1. Use **Open photo**, drag a JPEG, PNG or WebP onto the editor, or paste a copied image. If a preview blocks the file chooser, open the standalone index.html directly in Firefox or Chromium. The editor resizes photos to fit within 800 × 800 pixels and composites transparency on white.
2. Click the water or another textured surface with **Smart pick**. Increase Color range before clicking to pick up more shades. Click again to add another region, or use Paint and Erase to refine the mask.
3. Press **Play**. Start with Water ripples for reflections, Gentle sway for leaves, or Soft drift for clouds. Try low strength first. A longer duration slows the cycle.
4. Choose **Export GIF**, then **Save GIF**. Watch the saved result over several cycles. GIF color reduction can hide subtle motion or introduce banding.

## Research and design

A cinemagraph combines a still composition with repeating movement in selected regions. [Jamie Beck and Kevin Burg describe the technique in TIME](https://time.com/3388024/when-photos-come-to-life-the-art-of-the-cinemagraph/). [Flixel explains the traditional still-frame mask](https://blog.flixel.com/what-is-a-cinemagraph-how-do-they-work/). GIF is one delivery format.

A loop needs continuity in position and speed. A repeated endpoint holds the same pose for two frame intervals. Instead, the renderer evaluates periodic displacements at phases 0, 1/N, …, (N−1)/N. Playback supplies phase 1 by returning to frame zero. Each frame lasts five hundredths of a second, using the timing units in the [GIF89a specification](https://www.w3.org/Graphics/GIF/spec-gif89a.txt). A shared palette and transparent deltas keep stationary pixels stable. Preview shows the pre-quantized frames.

**What learns from the photo?** Smart pick fits up to 16 color clusters with k-means and selects connected pixels in clusters similar to the clicked color. It can confuse nearby objects of similar color. The motion itself comes from periodic sampling of the original image. This prototype cannot infer object behavior, reveal hidden details or create natural facial motion.

**Next research direction.** [Holynski et al., CVPR 2021](https://eulerian.cs.washington.edu/) estimate a flow field from one photo and blend forward and backward motion in feature space. For a waterfall, that could preserve continuous downstream motion where simple back-and-forth playback would visibly reverse gravity. A future learned flow model could supply motion within the editable mask. The current editor does not include their model or weights.

## Development

Edit editor.html, style.css and the JavaScript files. Run `python3 build.py` to refresh the self-contained index.html. This keeps the editor usable when the browser can only read the selected HTML file.

## Verification

Run `node tests/import.cjs` with Node.js 20+ and FFmpeg to exercise the bundled editor with simulated file selection, drop and paste events. To check the native picker, open index.html in a desktop browser, click **Open photo**, select a photo and verify its filename and image replace the demo. Repeat with the same file.

Run `node tests/loop.cjs` with Node.js 20+ and FFmpeg on PATH. An optional output path saves the 320 × 200 ripple test GIF. Tests cover connected selection, phase closure, infinite looping metadata, decoded frame count, stationary pixels, and the last-to-first mean absolute change relative to ordinary steps for all presets. The threshold is a regression check for this fixture. Visual review remains necessary for other images and for artifacts within the mask.
