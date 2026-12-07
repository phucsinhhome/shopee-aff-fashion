import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { PromoProps } from "../schema";
import { BlurBackdrop, clamp, fontFamily, Pill } from "./common";

// Ken Burns moves, cycled per slide so consecutive images move differently.
const MOVES = [
  { s: [1, 1.15], x: [0, 0], y: [0, 0] },
  { s: [1.15, 1.02], x: [-30, 30], y: [0, 0] },
  { s: [1.05, 1.18], x: [0, 0], y: [30, -30] },
  { s: [1.18, 1.05], x: [30, -30], y: [-20, 20] },
];

export const ImageSlide: React.FC<{ p: PromoProps; src: string; index: number; caption?: string; duration: number }> = ({
  p,
  src,
  index,
  caption,
  duration,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const m = MOVES[index % MOVES.length];
  const t = { ...clamp, easing: Easing.inOut(Easing.quad) };
  const capIn = spring({ frame: frame - 10, fps, config: { damping: 200 } });

  return (
    <AbsoluteFill style={{ fontFamily }}>
      <BlurBackdrop src={src} dim={0.25} />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
        <div style={{ width: 1000, height: 1250, borderRadius: 40, overflow: "hidden", boxShadow: "0 30px 80px rgba(0,0,0,0.5)" }}>
          <Img
            src={src}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              scale: String(interpolate(frame, [0, duration], m.s, t)),
              translate: `${interpolate(frame, [0, duration], m.x, t)}px ${interpolate(frame, [0, duration], m.y, t)}px`,
            }}
          />
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "flex-start", padding: "130px 70px" }}>
        <Pill bg="rgba(255,255,255,0.95)" color={p.accent} size={52}>
          {p.price}
        </Pill>
      </AbsoluteFill>
      {caption ? (
        <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", padding: "0 80px 170px" }}>
          <div
            style={{
              fontSize: 56,
              fontWeight: 800,
              color: "white",
              textAlign: "center",
              backgroundColor: p.accent,
              padding: "22px 44px",
              borderRadius: 28,
              boxShadow: "0 16px 40px rgba(0,0,0,0.35)",
              opacity: capIn,
              translate: `${interpolate(capIn, [0, 1], [index % 2 ? 300 : -300, 0])}px 0px`,
            }}
          >
            {caption}
          </div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};
