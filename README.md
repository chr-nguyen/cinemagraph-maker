# Cinemagraph Maker

Turn a still image into a looping GIF or lossless animated PNG. Choose an idea, describe a supported action, or draw the motion area by hand. Combine up to 12 layers and protect details across the entire loop.

## Quick start

Download the repository ZIP from **Code → Download ZIP**, extract it and open [index.html](index.html) in a modern desktop browser. You can also clone the repository with Git.

```sh
git clone https://github.com/chr-nguyen/cinemagraph-maker.git
cd cinemagraph-maker
```

Open `index.html` from the project folder. No build step or API key is required. Manual editing and basic visual estimates work offline. Optional AI analysis runs in the browser after downloading a runtime and model.

![Rain on the window, a wisp of steam and a coffee drop falling into a cup](coffee-demo.png)

## Try it

1. Click **Coffee demo**, then **Rainy morning**. Watch the drop land, the rings settle and the steam disperse. **Lake demo** returns to the original reflections.
2. Select **Open photo**, drag in a JPEG, PNG, WebP or GIF, or paste an image. The editor uses one still frame, fits it within 800 × 800 pixels and composites transparency on white.
3. Choose an idea or type “Steam curls left twice, gently” and click **Preview direction**. This replaces the layer stack. **Undo** restores it. The planner uses filenames, local estimates and any available segmentation. Creative mode also offers imaginative additions.
4. Check the interpreted effects. The prompt parser recognizes a limited vocabulary. Counts, speed and strength apply across the direction. Left and right steer wind or flow. Unrecognized words can be ignored. Use **Protect** to paint any details that must stay fixed, even when you mentioned them in the text.
5. Use **Adjust layer** and **Place effect** to draw each action’s bounds. For a drop, start at the spout and end just below the liquid. Adjust the source and landing under **Fine-tune layers & timing**. Green shows the active area and red shows protected pixels. Press **Play** to hide the overlay.
6. Choose **GIF** or **APNG**, select **Export loop**, then save the file. APNG retains the working canvas pixels and uses a .png extension. GIF reduces the palette. Watch several repeats in a browser.

## Optional local segmentation

The standalone editor works offline without a model. For optional AI segmentation, run the following once with network access from the project directory.

```sh
python3 studio.py --install
```

The installer downloads [Transformers.js 3.7.2](https://github.com/huggingface/transformers.js/tree/3.7.2) and ONNX Runtime from jsDelivr and [SegFormer B0](https://huggingface.co/Xenova/segformer-b0-finetuned-ade-512-512) from Hugging Face into `~/.cache/cinemagraph/3.7.2`. It then starts a loopback server. On later runs use `python3 studio.py` offline.

Open [the local editor](http://127.0.0.1:8765/), expand **Fine-tune layers & timing**, then select **Local segmentation**. The browser processes the image locally. Remote model loading is disabled. **Animate scene** uses suggested layers and skips those marked Review. If the model fails to load, color and texture estimates remain available. Stop the server with Ctrl+C.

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

Run `node tests/director.cjs` with Node.js 20+ and FFmpeg built with librsvg. It checks supported directions, effect boundaries, drop timing and all 60 decoded APNG frames. Add `coffee-demo.png` as an argument to regenerate the example.

Run `node tests/scene.cjs` for contextual rules, rooted motion and a six-layer GIF decoded with FFmpeg. The model adapter tests use simulated output. To verify live inference, choose **Local segmentation** in the local editor after installation and check the detected labels, masks and proposed effects against a photo.

Run `node tests/selection.cjs` for lasso geometry and suggestion fixtures. Run `node tests/import.cjs` with Node.js 20+ and FFmpeg to exercise the bundled editor with simulated file selection, drop, paste, suggestion and lasso events. To check the native picker, open index.html in a desktop browser, click **Open photo**, select a photo and verify its filename and image replace the demo. Repeat with the same file.

Run `node tests/loop.cjs` with Node.js 20+ and FFmpeg on PATH. An optional output path saves the 320 × 200 ripple test GIF. Tests cover phase closure, infinite looping metadata, decoded frame count, stationary pixels, and the last-to-first mean absolute change relative to ordinary steps for the seven original presets. The threshold is a regression check for this fixture. Visual review remains necessary for other images and for artifacts within the mask.
