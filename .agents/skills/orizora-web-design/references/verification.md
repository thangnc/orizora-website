# Mobile requirements and evidence

Use these as initial website targets when the project has no stricter or device-specific budget. They are engineering defaults, not measured Orizora results. Document any trade-off and the evidence for changing a target.

## Budgets

| Check | Initial requirement | First response to a miss |
| --- | --- | --- |
| Cold mobile entry | At most 1 MiB transferred through the initial render, including fonts and hero. Within it, at most 150 KiB compressed initial JS and 350 KiB hero image | Split optional code, reduce the source image and avoid loading duplicate crops |
| Optional scene | No required 3D or GSAP download before the primary task is usable. Aim for at most 2 MiB extra per mobile scene including decoders | Use the poster, reduce meshes and textures, or offer explicit load |
| GPU | Begin at 1–1.5 device pixel ratio on phones, at most 1024 px per texture edge by default. Start below 60 draw calls and 80k visible triangles | Remove post effects and live shadows, instance repeats, lower resolution, simplify distant layers |
| Movement | Aim for 60 fps during gestures. Keep at least 30 fps on the target midrange phone during a shot. No continuous rendering for an idle print | Sample frame intervals over repeated shots. If sustained frames exceed 33 ms reduce detail or switch to the still |
| Field experience | At mobile p75 target LCP ≤ 2.5 s, INP ≤ 200 ms and CLS ≤ 0.1 | Diagnose the actual largest element, slow interaction or shifting node before redesigning |

Deliver the hero via responsive image sources with intrinsic width and height. Avoid lazy loading a likely LCP image. Defer offscreen media. Subset and self-host approved fonts when needed. Keep local fallback metrics close. Avoid blocking on CJK font downloads. Budget decoded texture memory separately from compressed transfers. Count shadow and postprocessing passes when profiling.

## Verify the visitor's path

- Test 320, 390, 768, 1024 and 1440 CSS px, short landscape and a long translated title. At 200% zoom check for overlap, clipped names, covered focus targets and horizontal scrolling. Inspect keyboard order, skip navigation, Enter/Space, Escape where applicable and touch without hover.
- Check text against the actual background throughout motion. Target at least 4.5:1 for normal text, 3:1 for large text and 3:1 for meaningful graphical boundaries and focus indicators. Check greyscale, reduced motion on first load and toggled live, forced colors where supported, and the layout without custom fonts.
- Block the scene request, disable WebGL, hide the tab, simulate a slow connection and return via browser history. Confirm the title, artwork fallback and action work with enhancement unavailable. Disable JavaScript to check the essential landing content.
- Measure cold load in a production build. Record browser, viewport, device, connection and CPU settings. Compare at least three equivalent runs and report the median with variation. Check transfer sizes and long tasks. For 3D inspect renderer.info and a real phone where possible. Verify idle work stops after animation and route exit.
- Distinguish lab traces from field data. A short interaction trace cannot establish population INP. Never invent pass results, device coverage or performance improvements. If only source inspection is possible, name the missing measurements.

For handoff, state the route, tested action, device conditions, sizes and results, fallback behavior, and remaining evidence. For a design-only review prioritize visible problems and give changes a developer can verify.
