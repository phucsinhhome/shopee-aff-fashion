import React from "react";
import { CalculateMetadataFunction, Composition, staticFile } from "remotion";
import { ProductPromo } from "./ProductPromo";
import { FPS, PromoProps, promoSchema, totalFrames } from "./schema";

// Duration depends on how many images/variations the product has.
const calculateMetadata: CalculateMetadataFunction<PromoProps> = ({ props }) => ({
  durationInFrames: totalFrames(props),
});

// Preview-only defaults (public/sample-*.jpg). Real renders pass props via scripts/render-product.mjs.
const sample: PromoProps = {
  headline: "Set áo xếp ly + quần suông",
  tagline: "Sang chảnh đi chơi, đi làm đều đẹp",
  sellingPoints: ["Vải xếp ly không nhăn", "Form suông tôn dáng", "4 màu dễ phối"],
  price: "₫169.000",
  priceBefore: "₫229.000",
  discount: "-26%",
  rating: "4.8",
  ratingCount: "2.4k đánh giá",
  sold: "10k+ đã bán",
  shop: "Sample shop",
  images: [staticFile("sample-1.jpg"), staticFile("sample-2.jpg"), staticFile("sample-3.jpg")],
  variations: [
    { label: "Đen", image: staticFile("sample-2.jpg") },
    { label: "Nâu", image: staticFile("sample-3.jpg") },
  ],
  sizes: "S, M, L, XL",
  variantsTitle: "4 màu dễ phối",
  cta: "Mua ngay trên Shopee",
  linkText: "s.shopee.vn/xxxx",
  accent: "#ee4d2d",
};

export const RemotionRoot: React.FC = () => (
  <Composition
    id="ProductPromo"
    component={ProductPromo}
    schema={promoSchema}
    durationInFrames={totalFrames(sample)}
    fps={FPS}
    width={1080}
    height={1920}
    defaultProps={sample}
    calculateMetadata={calculateMetadata}
  />
);
