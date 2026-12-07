import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { PromoProps } from "../schema";
import { BlurBackdrop, clamp, fontFamily, Pill } from "./common";

export const IntroScene: React.FC<{ p: PromoProps }> = ({ p }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame: frame - 8, fps, config: { damping: 12 } });
  const rise = spring({ frame: frame - 14, fps, config: { damping: 200 } });

  return (
    <AbsoluteFill style={{ fontFamily }}>
      <BlurBackdrop src={p.images[0]} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 260 }}>
        <Img
          src={p.images[0]}
          style={{
            width: 900,
            height: 900,
            objectFit: "cover",
            borderRadius: 48,
            boxShadow: "0 30px 80px rgba(0,0,0,0.5)",
            scale: interpolate(frame, [0, 90], [1.12, 1], { ...clamp, easing: Easing.bezier(0.16, 1, 0.3, 1) }),
            opacity: interpolate(frame, [0, 12], [0, 1], clamp),
          }}
        />
      </AbsoluteFill>
      {p.discount ? (
        <AbsoluteFill style={{ alignItems: "flex-end", padding: "180px 70px" }}>
          <Pill bg={p.accent} size={72} style={{ scale: String(pop), rotate: "-8deg" }}>
            {p.discount}
          </Pill>
        </AbsoluteFill>
      ) : null}
      <AbsoluteFill style={{ justifyContent: "flex-end", padding: "0 80px 230px", gap: 24 }}>
        <div
          style={{
            fontSize: 88,
            fontWeight: 800,
            color: "white",
            lineHeight: 1.1,
            textShadow: "0 6px 30px rgba(0,0,0,0.6)",
            opacity: rise,
            translate: `0px ${interpolate(rise, [0, 1], [80, 0])}px`,
          }}
        >
          {p.headline}
        </div>
        <div
          style={{
            fontSize: 46,
            fontWeight: 500,
            color: "rgba(255,255,255,0.92)",
            opacity: interpolate(frame, [26, 40], [0, 1], clamp),
            translate: `0px ${interpolate(frame, [26, 40], [40, 0], { ...clamp, easing: Easing.bezier(0.16, 1, 0.3, 1) })}px`,
          }}
        >
          {p.tagline}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
