---
name: carousel-slides
description: "Checks a slide spec, then renders it to slide images. Use when making a social carousel from text."
---

# carousel-slides

It needs Python 3.10 or newer. PNG output also needs Google Chrome or Chromium.

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/carousel_slides.py" lint spec.json
python3 "${CLAUDE_PLUGIN_ROOT}/carousel_slides.py" render spec.json --out out [--png]
```

Start from `${CLAUDE_PLUGIN_ROOT}/sample_spec.json`. Fix every lint line before rendering. Open the images and look at them: the fit check is an estimate.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
