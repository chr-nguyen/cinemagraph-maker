# Cinemagraph Maker development plan

## The experience

Open a still and see three short ideas for what could happen in it. A **Describe your own animation** field sits beside the ideas from the start. Type an original direction, pick a proposal, or edit a proposal in plain language. Only the selected idea goes to render.

For a coffee dripper above a mug on a rainy windowsill, the choices might be

1. **One drop.** A bead of coffee gathers under the filter, falls into the cup and sends a ring across the surface. The ring settles.
2. **On the glass.** Two beads of rain meet, run down the window together and slip behind the sill.
3. **A rainy morning.** A coffee drop lands while a wisp curls above the mug and rain trails down the glass. The last trail leaves the frame and the steam disperses.

A custom direction might say “Only animate the steam. Let it curl left once. Keep the window and cup perfectly still.” Show the interpreted action and highlight where pixels may change. Let the user correct the area or lock details. If a requested action is unclear or unavailable, name the limitation and offer a supported revision before rendering. A custom request takes priority over automatic suggestions.

After selection, preview the action across several repeats. Let the user revise the direction or bounds, rerender, and save. Keep the existing manual tools available for corrections. A creative mode can offer imaginative additions on request. Default proposals must fit the setting.

## What makes a loop succeed

- Keep the camera fixed. An action needs a source, a path, and a natural end. A train enters and leaves. A blink opens back to the original expression. A turned page that permanently changes the book fails this rule. Offer a page corner lifting and settling instead, with the user's agreement.
- Allow one focal action or a coordinated scene. Give every event time to finish within the same loop. No backward playback, reset crossfades, or sudden disappearance at the seam.
- Generate new shapes and motion in context. Steam can appear above a previously clear cup. A drop disappears behind the near rim, and its impact starts a ripple only on visible liquid. Preserve foreground occlusion and the direction of light.
- Protect every pixel outside the approved area, including user locks. Show the full path, shadows, reflections and other affected areas before allowing changes. A lock always wins. If the path needs more space, propose new bounds for approval.
- Match the source palette, outlines, texture and detail. For pixel art, move in whole source pixels and use a limited palette. For photos, match focus, grain and exposure. Keep acceleration, contact and timing believable in either style.
- Run entirely on the machine. Aim for a few minutes for ordinary scenes and up to an hour for demanding ones on the Ryzen 5 9600X with 32 GB RAM. Measure before promising a time. No cloud fallback.

## Build order

### 1. Prove a complete action on a still

Start with coffee. Use a still with a visible filter and cup. Manually mark the spout, liquid surface and front rim for this first rendering test. Compare the result with the restraint of `examples/animatedCoffee.gif` and `examples/coffee.gif`. Work from one frame only. Reference animations guide review, and their later frames are excluded from the input.

Extend the drop renderer in `dynamics.js`, which currently estimates the source and impact from the selection rectangle. Separate the source point, trajectory, impact surface and foreground mask. Draw the growing bead, detachment, accelerating fall and expanding ring as one timed event. Return to an undisturbed surface before the repeat. Render a new steam plume from a source point without pulling the background upward. Reuse `composeScene` for bounded compositing and `selection.js` for edits.

**Pass condition** — At normal speed over five repeats the droplet lands in the right place, the ring follows contact, the cup rim stays fixed and there is no visible reset. Check the saved file as well as the preview.

### 2. Connect the three ideas and text field

Update `editor.html`, `style.css` and `app.js`. Add a planner alongside `scene.js`. Each idea records the target, action, timing, source and destination, protected areas and how the action ends. Use the same representation for typed requests and automatic proposals. Keep the original text editable. Rebuild `index.html` with `build.py`.

Start with a small vocabulary for drops, steam and rain, including instructions such as “only,” “keep still,” direction and count. Show exactly which instructions were understood. Do not claim unrestricted language support. Offer three distinct feasible concepts when possible. When evidence is weak, let the user point to a source or type a direction instead of inventing a target. Avoid rendering three full animations just to show the choices.

### 3. Make automatic analysis fully local

The current AI path in `scene.js` loads Transformers.js from a CDN and disables local models. Package the runtime, WASM files and segmentation weights locally, disable remote loading, and verify a cold start with networking disabled. Keep the existing offline estimates available. If the browser requires a local server for model files, bind it to loopback and retain the standalone manual editor.

Segmentation can suggest regions. It cannot reliably identify a tiny nozzle, infer a hidden liquid surface or understand an arbitrary sentence. Use geometric checks and optional click corrections for those anchors. Evaluate a small offline language model for broader instructions only after the supported actions work.

### 4. Expand the repertoire

- Use `rain.gif` to assess falling rain, foreground protection and clean exits. Use `lonelyfire_by_kirokaze_dal2la5.gif` to assess generated flame silhouettes, sparks and light contained within approved bounds.
- Use `record.gif` to assess continuous rotation under a stationary needle. A complete revolution can loop without stopping. Use `tokyo.gif`, `chill.gif` and `pinkcity.gif` to judge how little activity a city needs.
- Use `offWork.gif` and `1503062241730.gif` to judge character timing and identity. Begin with a blink or ear twitch. Treat a sip, a stretch and interactions between characters as separate experiments requiring consistent poses, occlusion and newly visible detail.

The installed Stable Diffusion 1.5 checkpoint is a still-image model. Test it for a single reusable background repair or a missing detail if necessary. Generating every frame independently risks flicker and identity drift. Full character actions remain experimental until quality and render time are measured locally.

## Verification before release

1. Extend `tests/scene.cjs` for feasible ideas, custom directions, exclusions, ambiguous anchors and unavailable actions. Verify that changing a prompt cannot silently remove a lock.
2. Extend `tests/loop.cjs` with contact timing, motion direction, occlusion and protected-pixel checks on every frame. Sample frames at 0 through (N−1)/N. Check the computed end state at phase 1 separately. Never export a duplicate endpoint.
3. Measure the last-to-first transition in the moving region. An isolated event can have many still frames, so the existing median-change ratio alone cannot judge these loops. Test for an actual settled state or continuous boundary velocity as appropriate. Review the decoded output at normal speed.
4. Compare protected pixels exactly with the working still before encoding. The current editor resizes large inputs and GIF reduces colors. Test decoded GIF pixels for stability across frames. For exact original pixels, retain the full-resolution source separately and offer an additional lossless animated PNG export.
5. Record render time, peak memory and failures for a single effect and a coordinated scene. Verify cancellation, retry and no outbound requests with an empty browser cache. Run the existing import, selection, scene and loop tests and check the rebuilt standalone editor.
