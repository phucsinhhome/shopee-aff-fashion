import React from "react";
import { AbsoluteFill, Img } from "remotion";
import { loadFont } from "@remotion/google-fonts/BeVietnamPro";

export const { fontFamily } = loadFont("normal", {
  weights: ["500", "700", "800"],
  subsets: ["latin", "vietnamese"],
});

export const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// Full-bleed blurred copy of the image so square product photos fill a 9:16 frame.
export const BlurBackdrop: React.FC<{ src: string; dim?: number }> = ({ src, dim = 0.35 }) => (
  <AbsoluteFill style={{ backgroundColor: "#111" }}>
    <Img
      src={src}
      style={{ width: "100%", height: "100%", objectFit: "cover", filter: "blur(40px) saturate(1.2)", scale: "1.25" }}
    />
    <AbsoluteFill style={{ backgroundColor: `rgba(0,0,0,${dim})` }} />
  </AbsoluteFill>
);

export const Pill: React.FC<{ children: React.ReactNode; bg: string; color?: string; size?: number; style?: React.CSSProperties }> = ({
  children,
  bg,
  color = "white",
  size = 44,
  style,
}) => (
  <div
    style={{
      fontFamily,
      fontWeight: 800,
      fontSize: size,
      color,
      backgroundColor: bg,
      padding: `${size * 0.3}px ${size * 0.7}px`,
      borderRadius: size,
      boxShadow: "0 12px 40px rgba(0,0,0,0.35)",
      whiteSpace: "nowrap",
      ...style,
    }}
  >
    {children}
  </div>
);
