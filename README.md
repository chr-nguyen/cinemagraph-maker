# Cinemagraph Maker

Turn a still photo into a looping GIF. Draw a lasso around the parts you want to animate, or let the scene analyzer suggest motion for water, foliage and lights. Combine up to 12 layers and preview the loop before exporting.

## Quick start

Download the repository ZIP from **Code → Download ZIP**, extract it and open [index.html](index.html) in a modern desktop browser. You can also clone the repository with Git.

```sh
git clone https://github.com/chr-nguyen/cinemagraph-maker.git
cd cinemagraph-maker
```

Open `index.html` from the project folder. No build step or API key is required. Manual editing and basic visual estimates work offline. Optional AI analysis runs in the browser after downloading a runtime and model.

![Stillwater, a three-second looping example with animated reflections](stillwater.gif)

## Try it

1. Use **Open photo**, drag a JPEG, PNG or WebP onto the editor, or paste a copied image. If a preview blocks the file chooser, open the standalone index.html directly in Firefox or Chromium. The editor resizes photos to fit within 800 × 800 pixels and composites transparency on white.
2. Select **Analyze with AI** under the photo. Review the detected regions and proposed motions. **Animate scene** replaces the stack with up to twelve suggested layers and starts playback. Undo reverses the replacement. Items marked **Review** need an individual choice.
3. Select an individual suggestion to add it or revisit its existing layer. Alternatively, use **New**, draw a lasso and select **Match motion** to keep your outline and apply the closest available suggestion.
4. Choose an **Effect** and press **Play**. Try low strength first. A longer duration slows the cycle.
5. Choose **Export GIF**, then **Save GIF**. Watch the saved result over several cycles. GIF color reduction can hide subtle motion or introduce banding.

## Scene analysis and privacy

The AI button loads [Transformers.js 3.7.2](https://github.com/huggingface/transformers.js/tree/3.7.2) from jsDelivr and [SegFormer B0](https://huggingface.co/Xenova/segformer-b0-finetuned-ade-512-512) from Hugging Face. The browser makes external requests for software and weights. The app passes the photo directly to the local model and has no image upload endpoint. AI stays enabled for subsequent photos in the same tab until turned off. Canceling discards results and may leave a download in progress. If imports or model loading fail, the editor retains its offline estimates.

SegFormer assigns pixels to a [fixed vocabulary of scene categories](https://huggingface.co/nvidia/segformer-b0-finetuned-ade-512-512/blob/main/config.json). The planner separates disconnected regions and uses context and brightness to propose effects. For example, it assigns a falling flow to a waterfall, ripples to a lake, and less wind to a sheltered plant. Only the brighter areas of a lit fixture are targeted. The scene list includes static categories too. The model can miss small objects and merge touching subjects. Motion is procedural. It does not generate hidden detail or predict actual forces.

Smoke and drips are inferred possibilities. For instance, a neutral area above a pot may contain steam and a sink may have a drip path. Check these manually. Redraw the path or use **New** and choose the effect directly when needed. No match is required to make a layer.

## Selecting and refining a loop

- **Replace** draws a fresh selection. **Add** (Shift) and **Subtract** (Alt) let you combine outlines and cut holes. Press Esc to cancel a lasso while drawing. A click alone leaves the mask unchanged.
- **Paint** and **Erase** touch up individual edges. Use **Show mask** to inspect the highlighted area.
- Choosing a suggestion pauses playback, shows the mask, sets the effect and switches the lasso to **Add**. **Undo** restores the previous mask and effect. Nothing is selected automatically on your own photos.

## Choosing an effect

| Effect | Try it on | What it does |
| --- | --- | --- |
| Rising smoke / steam | A plume above a cup or fire | Carries texture upward with spreading, curling wisps. Set Source position along the bottom and adjust Wind. |
| Water drip | A narrow path from tap to basin | Grows a drop, accelerates it down the mask and adds an impact ring. Adjust Source position horizontally. |
| Rooted plant | A plant from base to tips | Holds the base still and bends tips with a delayed gust. |
| Directional flow | Mist, fog or a stream | Blends two moving copies in one of eight directions. Reduce strength if detail appears doubled. |
| Light sweep | Metal, glass or text | Moves a band of light across the selection in the chosen direction. |
| Pulsing glow | A window or a sign | Brightens and dims the whole selection smoothly. |
| Lamp flicker | Candlelight | Varies brightness with an uneven, repeating rhythm. |
| Water ripples | Reflections | Simulates small waves. |
| Gentle sway | Leaves or fabric | Moves side to side. |
| Soft drift | Steam | Rolls and curls. |

Each layer has an independent effect, strength, cycle count, phase and opacity. Later layers blend over earlier ones where masks overlap. **Hide** excludes a layer from preview and export. Layers share a 2–10 second scene duration. Use whole cycles for seamless repeats and offset phases so nearby subjects move at different times. Lighting effects sample colors from twelve phases for the shared GIF palette. For an easy demo, switch the lake to **Light sweep** and try different directions.

## Research and design

A cinemagraph combines a still composition with repeating movement in selected regions. [Jamie Beck and Kevin Burg describe the technique in TIME](https://time.com/3388024/when-photos-come-to-life-the-art-of-the-cinemagraph/). [Flixel explains the traditional still-frame mask](https://blog.flixel.com/what-is-a-cinemagraph-how-do-they-work/). GIF is one delivery format.

A loop needs continuity in position and speed. A repeated endpoint holds the same pose for two frame intervals. Instead, the renderer evaluates periodic displacements at phases 0, 1/N, …, (N−1)/N. Playback supplies phase 1 by returning to frame zero. Each frame lasts five hundredths of a second, using the timing units in the [GIF89a specification](https://www.w3.org/Graphics/GIF/spec-gif89a.txt). A shared palette and transparent deltas keep stationary pixels stable. Preview shows the pre-quantized frames.

**Offline fallback.** Local image analysis ranks up to four connected regions using brightness contrast, color, texture, edge orientation, shape and position. It looks for highlights, foliage, horizontal reflections and soft cloud-like areas. Suggestions are estimates. For example, horizontal stripes can resemble reflections. Some photos yield no matches. The detector uses visual rules without a trained object recognition model. The animation uses periodic changes in texture position or light intensity.

**Next research direction.** [Holynski et al., CVPR 2021](https://eulerian.cs.washington.edu/) estimate a flow field from one photo and blend forward and backward motion in feature space. For a waterfall, that could preserve continuous downstream motion where simple back-and-forth playback would visibly reverse gravity. A future learned flow model could supply motion within the editable mask. The current editor does not include their model or weights.

## Development

Edit editor.html, style.css and the JavaScript files. Run `python3 build.py` to refresh the self-contained index.html. This keeps the editor usable when the browser can only read the selected HTML file.

## Verification

Run `node tests/scene.cjs` for contextual rules, rooted motion and a six-layer GIF decoded with FFmpeg. The model adapter tests use simulated output. To verify live inference, choose **Analyze with AI** with a network connection and check the detected labels, masks and proposed effects against a photo.

Run `node tests/selection.cjs` for lasso geometry and suggestion fixtures. Run `node tests/import.cjs` with Node.js 20+ and FFmpeg to exercise the bundled editor with simulated file selection, drop, paste, suggestion and lasso events. To check the native picker, open index.html in a desktop browser, click **Open photo**, select a photo and verify its filename and image replace the demo. Repeat with the same file.

Run `node tests/loop.cjs` with Node.js 20+ and FFmpeg on PATH. An optional output path saves the 320 × 200 ripple test GIF. Tests cover phase closure, infinite looping metadata, decoded frame count, stationary pixels, and the last-to-first mean absolute change relative to ordinary steps for the seven original presets. The threshold is a regression check for this fixture. Visual review remains necessary for other images and for artifacts within the mask.
