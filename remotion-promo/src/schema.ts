import { z } from "zod";

// All product-specific data comes in through these props, so the same bundle
// renders any product. Image entries are URLs (the render script serves the
// product's media/ folder over a local HTTP server).
export const promoSchema = z.object({
  headline: z.string(), // short, punchy product title (≤ ~40 chars)
  tagline: z.string(), // one-line hook shown under the headline
  sellingPoints: z.array(z.string()).max(4), // shown one per image slide
  price: z.string(), // "₫169.000"
  priceBefore: z.string(), // "₫229.000" or ""
  discount: z.string(), // "-26%" or ""
  rating: z.string(), // "4.8" or ""
  ratingCount: z.string(), // "2.4k đánh giá" or ""
  sold: z.string(), // "10k+ đã bán" or ""
  shop: z.string(),
  images: z.array(z.string()).min(1),
  variations: z.array(z.object({ label: z.string(), image: z.string() })),
  sizes: z.string(), // "S, M, L, XL" or ""
  variantsTitle: z.string(), // heading of the colour grid, e.g. "4 màu dễ phối"
  cta: z.string(), // "Bấm link mua ngay!"
  linkText: z.string(), // "s.shopee.vn/9pgPl3aPt5"
  accent: z.string(), // brand color, e.g. "#ee4d2d"
});

export type PromoProps = z.infer<typeof promoSchema>;

export const FPS = 30;
export const INTRO = 90; // 3s
export const SLIDE = 66; // 2.2s per image
export const VARIANTS = 105; // 3.5s
export const OUTRO = 120; // 4s
export const TRANSITION = 15;
export const MAX_SLIDES = 8;

export const slideImages = (p: PromoProps) => p.images.slice(1, 1 + MAX_SLIDES);

export const totalFrames = (p: PromoProps) => {
  const slides = slideImages(p).length;
  const hasVariants = p.variations.length >= 2;
  const scenes = 1 + slides + (hasVariants ? 1 : 0) + 1;
  return INTRO + slides * SLIDE + (hasVariants ? VARIANTS : 0) + OUTRO - (scenes - 1) * TRANSITION;
};
