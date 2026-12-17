# Cinematography and Three.js

## Give the movement a reason

Write a one-sentence shot plan. Identify what the opening frame shows, what changes, what becomes visible and what remains at rest. Keep the subject readable at every cut. Use a straight cut when the place or time changes abruptly. Preserve the silhouette across two dates when comparing the same landmark.

An example for the bridge study uses three beats. These timings are starting points.

| Time | Shot | Implementation |
| --- | --- | --- |
| 0–200 ms | Hold on a legible still with live title and action | Use the existing poster. Do not add a blank intro |
| 200–900 ms | A bank opens along one crease to reveal the crossing | Put the mesh origin on the seam. Rotate the face and its attached detail around that axis. Ease outward without bounce |
| 900–1250 ms | The eye settles on the bridge | Let a single contact shadow settle, render once and stop |

Preserve scale and light direction across cuts. Keep the horizon stable. Separate near and far planes with modest differential motion. Avoid large zooms, camera roll and simulated handheld shake. Use real pivots and occlusion for physical folds. Avoid stretching a flat image to mimic a paper hinge. Do not replay entrances on every scroll or history navigation.

Use CSS for a single transition such as a 140–220 ms ink change. Use GSAP when labels and overlapping tracks clarify the choreography. Scope selectors to the component. Register only used plugins. With gsap.matchMedia or a component lifecycle, build motion under prefers-reduced-motion: no-preference and revert it on change or unmount. Revert only owned timelines and triggers. Never kill unrelated page animations.

If scroll genuinely changes the narrative, map progress to the shot with a reversible timeline. Ensure the beginning, middle and end work when entering by anchor or restoring scroll position. Keep native scrolling. Drop pins on narrow or short screens and avoid scroll traps. Supply pause or stop controls for ongoing movement. Use captions and a user gesture for media.

## Select the renderer

1. Keep text, links and controls in HTML. For a still print prefer an appropriate raster image or SVG. Use CSS transforms for simple planar movement.
2. Choose Three.js when the visitor benefits from changing perspective, light, depth or interaction. Check the installed revision and renderer. Use a single project version and its matching addons. Preserve an existing React Three Fiber setup. Do not add a framework for a single effect.
3. Reserve the scene's size in CSS. Render an accessible poster immediately. Load optional modules after the main content, on approach or intent. For data saving, reduced motion or a failed initialization, leave the still and any essential equivalent controls available. Provide a deliberate way to opt in when appropriate.

## Build a paper scene

- Group geometry by physical layer. Start with an orthographic camera for a print-like composition. Use a perspective camera for an actual move through space. Reframe the subject to fit narrow screens instead of scaling the desktop canvas indiscriminately.
- Construct creases as joined planes with distinct normals, or rigid faces under a hinge group. Use matte materials and a single dominant key, with a soft fill. A narrow warm side face gives paper thickness. Prefer a baked contact shadow to a live shadow map on mobile.
- Assign sRGB to color textures and leave normal, roughness and other data textures in their appropriate non-color space. Verify the output against a still swatch. Watch transparent edges, sorting, z-fighting and texture halos.
- Use approved, optimized web exports. Reuse geometry and materials for repeating forms. Instance repeated trees or roof elements when profiling warrants it. Load only the asset level and decoders a scene needs.
- Observe the actual container. Skip zero-size frames. On resize, cap device pixel ratio, set drawing buffer dimensions once with renderer.setSize(width, height, false) after setPixelRatio, update camera aspect or orthographic bounds, then updateProjectionMatrix and invalidate. Do not multiply the dimensions by the pixel ratio twice.
- Normalize pointer input against the canvas bounding rectangle. Only raycast selectable objects. Prefer DOM equivalents for inspection, zoom or scene selection. Keep decorative canvases aria-hidden and pointer-transparent, with the accessible still or description retained.

## One clock and one owner

Use one scheduler. For a static scene coalesce invalidations into a single requested frame. For a GSAP-driven scene render on timeline updates or invalidate the framework's demand loop. Avoid running an independent perpetual requestAnimationFrame loop alongside a ticker. Use elapsed time for continuous movement and reset the clock after backgrounding.

Keep the poster visible until the first successful frame. On model, decoder or context failure show the poster again, stop work and offer a retry if needed. Handle late loads after unmount. Pause when hidden or outside the viewport. On teardown cancel frame requests, revert the GSAP context, detach listeners and observers, stop mixers and dispose owned buffers, geometry, materials, textures, targets and renderer. Release shared resources only after their last owner. Remount twice and check for extra canvases, timers and GPU growth.
