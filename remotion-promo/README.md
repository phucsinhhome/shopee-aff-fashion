# remotion-promo

Reusable Remotion project that turns a product folder (made by the `shopee-affiliate-product` skill)
into a 1080×1920 promo video with animated image transitions.

## Render a product

```bash
cd remotion-promo
PATH=$HOME/.local/opt/node/bin:$PATH node scripts/render-product.mjs "../data/<code>_<product name>"
```

Output goes to `<product>/output/`:

- `promo.mp4`: the video (H.264, 30 fps, length depends on image count, about 15–25 s)
- `promo-props.json`: the exact props used, for reference

Optional ad copy: `<product>/output/promo-copy.json` overrides the auto-generated text.

```json
{
  "headline": "≤ 32 chars",
  "tagline": "≤ 45 chars",
  "sellingPoints": ["≤ 26 chars", "2–4 items"],
  "variantsTitle": "≤ 22 chars",
  "cta": "≤ 22 chars",
  "accent": "#ee4d2d",
  "sizes": "≤ 50 chars"
}
```

## How it stays reusable

- The project is bundled once into `build/` and reused until anything in `src/` or `public/` changes.
  Prebuild with `node scripts/render-product.mjs --bundle-only`, and force a rebuild with `--rebuild`.
  Always prebuild after editing `src/` and before rendering several products in parallel.
- Each render serves its product's `media/` folder on its own local HTTP port and passes the image URLs as props.
  Nothing is copied into the project, so several renders can run at once.
- `--concurrency N` sets the number of Chrome tabs per render. The default is half the CPU cores.

## Scenes (`src/`)

| Scene | Content |
|---|---|
| Intro | hero image zoom, discount badge, headline, tagline |
| Image slides | images 2–9 with Ken Burns pan/zoom, price tag, one selling point each |
| Variants | colour images grid (if ≥ 2) + size line |
| Outro | price, old price, rating, sold, pulsing CTA, affiliate link |

Cuts cycle through slide, wipe, flip, fade and clock-wipe (`src/ProductPromo.tsx`).
Preview in Studio with `npx remotion studio`, which uses the sample images in `public/`.

## Requirements

Headless Chrome on WSL needs `libnss3` and `libnspr4` (`sudo apt-get install -y libnss3 libnspr4`).
