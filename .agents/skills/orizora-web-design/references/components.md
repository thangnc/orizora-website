# Components and responsive layouts

Use the examples in [components.html](../assets/components.html) and [orizora.css](../assets/orizora.css) as independent patterns. Copy only what is needed into the project. The .oz scope isolates styles. Use the project's native component model and established naming when one exists. The example illustration is an original schematic study. Replace it with approved artwork for a public page.

## Patterns

| Pattern | Inputs and behavior | When space is tight |
| --- | --- | --- |
| Masthead | Approved wordmark, home URL and meaningful navigation links. Give the current page aria-current. Expose a skip link for repeated navigation | Wrap links before considering a menu. A menu button must reflect aria-expanded, close on Escape and return focus |
| Journey opening | One page heading, optional native name, subtitle, illustration and primary link. Keep the link usable if the image fails | Stack related copy, action and art. Preserve the landmark and action without a forced full-screen section |
| Printed scene | Figure with intrinsic dimensions, meaningful alt and optional caption or credit. Decorative art uses an empty alt or aria-hidden. Keep the poster until a canvas frame succeeds | Use a portrait crop or recompose layers around the subject. Avoid cutting the focal point with object-fit |
| Primary action | A link navigates, a button changes state. Use one clear verb and destination. Keep labels stable on hover and during loading. Announce success or errors in text | Wrap the label. Provide a 44 by 44 CSS px target or larger and enough separation for touch |
| Field note | Use open text for essentials. A native details and summary pair holds optional context. Include source or evidence category where relevant | Let the summary wrap. Keep the native marker, keyboard support and visible focus |
| Media or press list | Use a list of named files with format, size, preview and direct download URL. State rights when known. Omit unavailable links | Stack metadata below the name. Keep access independent of canvas, drag and autoplay |
| Film viewer | Use an explicit play button and a captioned video with controls, poster and transcript. If modal, include Close, Escape and focus return | Use inline playback where possible. Stop playback on close. Never auto-start sound |

## Layout decisions

- Start at 320 CSS px with a single column, logical properties, safe-area padding and natural block heights. Use at least 1rem in gutters. Keep heading, action and art in source order. Allow browser zoom and native vertical scroll.
- Widen into an asymmetric spread only when both the text and the silhouette fit. The sample switches around 58rem and caps the spread at 80rem. Adjust the threshold for actual translations, font loading and container size. Keep paragraphs narrow at desktop widths.
- For a short landscape viewport remove decorative heights, fixed positioning and scroll pinning first. Do not crop content to fit 100vh or hide overflow to mask a layout bug.
- Use a distinct, visible focus indication on each surface. If a fixed header is present, offset linked targets using scroll-margin. Give fine-pointer flourishes an equivalent focus state. Touch users must reach every action without hovering or dragging.
- Keep a failed or unavailable action honest. Explain the state in text, offer a valid alternative if one exists, and avoid inert anchors and simulated progress.
