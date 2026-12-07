import React from "react";
import { AbsoluteFill, Img, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { PromoProps } from "../schema";
import { BlurBackdrop, clamp, fontFamily } from "./common";

export const VariantsScene: React.FC<{ p: PromoProps }> = ({ p }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const items = p.variations.slice(0, 6);
  const cols = items.length <= 4 ? 2 : 3;
  const size = cols === 2 ? 440 : 290;

  return (
    <AbsoluteFill style={{ fontFamily }}>
      <BlurBackdrop src={items[0].image} dim={0.55} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 60, padding: "0 80px" }}>
        <div
          style={{
            fontSize: 84,
            fontWeight: 800,
            color: "white",
            textAlign: "center",
            opacity: interpolate(frame, [0, 12], [0, 1], clamp),
          }}
        >
          {p.variantsTitle || `${items.length} màu lựa chọn`}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 36, width: cols * size + (cols - 1) * 36 }}>
          {items.map((v, i) => {
            const s = spring({ frame: frame - 8 - i * 6, fps, config: { damping: 14 } });
            return (
              <div key={v.image + i} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, scale: String(s), opacity: s }}>
                <Img src={v.image} style={{ width: size, height: size, objectFit: "cover", borderRadius: 28, border: "6px solid white" }} />
                <div style={{ fontSize: 40, fontWeight: 700, color: "white" }}>{v.label}</div>
              </div>
            );
          })}
        </div>
        {p.sizes ? (
          <div
            style={{
              fontSize: 44,
              fontWeight: 700,
              color: "white",
              backgroundColor: p.accent,
              padding: "16px 36px",
              borderRadius: 24,
              textAlign: "center",
              opacity: interpolate(frame, [40, 55], [0, 1], clamp),
            }}
          >
            Size: {p.sizes}
          </div>
        ) : null}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
