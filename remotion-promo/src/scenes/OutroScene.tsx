import React from "react";
import { AbsoluteFill, Img, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { PromoProps } from "../schema";
import { BlurBackdrop, fontFamily } from "./common";

export const OutroScene: React.FC<{ p: PromoProps }> = ({ p }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const inn = (delay: number) => spring({ frame: frame - delay, fps, config: { damping: 200 } });
  const stats = [p.rating ? `${p.rating}${p.ratingCount ? ` (${p.ratingCount})` : ""}` : "", p.sold].filter(Boolean).join("  |  ");

  return (
    <AbsoluteFill style={{ fontFamily }}>
      <BlurBackdrop src={p.images[0]} dim={0.6} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40, padding: "0 80px" }}>
        <Img
          src={p.images[0]}
          style={{ width: 620, height: 620, objectFit: "cover", borderRadius: 40, border: "8px solid white", scale: String(inn(0)) }}
        />
        {/* No price or discount in the video (user's rule): the product name closes it instead. */}
        <div style={{ fontSize: 76, fontWeight: 800, color: "white", textAlign: "center", lineHeight: 1.15, opacity: inn(10), translate: `0px ${interpolate(inn(10), [0, 1], [60, 0])}px` }}>
          {p.headline}
        </div>
        {stats ? (
          <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 46, fontWeight: 700, color: "#ffd54a", opacity: inn(20) }}>
            {p.rating ? (
              <svg width="50" height="50" viewBox="0 0 24 24">
                <path fill="#ffd54a" d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z" />
              </svg>
            ) : null}
            {stats}
          </div>
        ) : null}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
