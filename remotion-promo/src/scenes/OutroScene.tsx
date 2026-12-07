import React from "react";
import { AbsoluteFill, Img, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { PromoProps } from "../schema";
import { BlurBackdrop, clamp, fontFamily, Pill } from "./common";

export const OutroScene: React.FC<{ p: PromoProps }> = ({ p }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const inn = (delay: number) => spring({ frame: frame - delay, fps, config: { damping: 200 } });
  const pulse = 1 + 0.06 * Math.sin((frame / fps) * Math.PI * 2 * 1.2) * interpolate(frame, [40, 50], [0, 1], clamp);
  const stats = [p.rating ? `${p.rating}${p.ratingCount ? ` (${p.ratingCount})` : ""}` : "", p.sold].filter(Boolean).join("  |  ");

  return (
    <AbsoluteFill style={{ fontFamily }}>
      <BlurBackdrop src={p.images[0]} dim={0.6} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40, padding: "0 80px" }}>
        <Img
          src={p.images[0]}
          style={{ width: 620, height: 620, objectFit: "cover", borderRadius: 40, border: "8px solid white", scale: String(inn(0)) }}
        />
        <div style={{ display: "flex", alignItems: "center", gap: 30, opacity: inn(10), translate: `0px ${interpolate(inn(10), [0, 1], [60, 0])}px` }}>
          <div style={{ fontSize: 120, fontWeight: 800, color: "white" }}>{p.price}</div>
          {p.discount ? <Pill bg={p.accent} size={56}>{p.discount}</Pill> : null}
        </div>
        {p.priceBefore ? (
          <div style={{ fontSize: 52, color: "rgba(255,255,255,0.7)", textDecoration: "line-through", marginTop: -30, opacity: inn(14) }}>
            {p.priceBefore}
          </div>
        ) : null}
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
        <Pill bg={p.accent} size={70} style={{ scale: String(inn(28) * pulse), marginTop: 20 }}>
          {p.cta}
        </Pill>
        <div style={{ fontSize: 44, fontWeight: 700, color: "white", opacity: inn(36) }}>Link: {p.linkText}</div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
