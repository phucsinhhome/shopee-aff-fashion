import React from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import { linearTiming, springTiming, TransitionPresentation, TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import { wipe } from "@remotion/transitions/wipe";
import { flip } from "@remotion/transitions/flip";
import { clockWipe } from "@remotion/transitions/clock-wipe";
import { INTRO, OUTRO, PromoProps, SLIDE, slideImages, TRANSITION, VARIANTS } from "./schema";
import { IntroScene } from "./scenes/IntroScene";
import { ImageSlide } from "./scenes/ImageSlide";
import { VariantsScene } from "./scenes/VariantsScene";
import { OutroScene } from "./scenes/OutroScene";

// Transition for the cut after scene i; cycles so every cut looks different.
const useTransitions = () => {
  const { width, height } = useVideoConfig();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const list: TransitionPresentation<any>[] = [
    slide({ direction: "from-right" }),
    wipe({ direction: "from-bottom-left" }),
    flip({ direction: "from-right" }),
    fade(),
    clockWipe({ width, height }),
    slide({ direction: "from-bottom" }),
    wipe({ direction: "from-top-right" }),
  ];
  return (i: number) => list[i % list.length];
};

export const ProductPromo: React.FC<PromoProps> = (p) => {
  const pick = useTransitions();
  const slides = slideImages(p);
  const scenes: { key: string; duration: number; node: React.ReactNode }[] = [
    { key: "intro", duration: INTRO, node: <IntroScene p={p} /> },
    ...slides.map((src, i) => ({
      key: `slide-${i}`,
      duration: SLIDE,
      node: <ImageSlide p={p} src={src} index={i} caption={p.sellingPoints[i]} duration={SLIDE} />,
    })),
    ...(p.variations.length >= 2 ? [{ key: "variants", duration: VARIANTS, node: <VariantsScene p={p} /> }] : []),
    { key: "outro", duration: OUTRO, node: <OutroScene p={p} /> },
  ];

  return (
    <AbsoluteFill style={{ backgroundColor: "black" }}>
      <TransitionSeries>
        {scenes.flatMap((s, i) => [
          ...(i > 0
            ? [
                <TransitionSeries.Transition
                  key={`t-${s.key}`}
                  presentation={pick(i - 1)}
                  timing={
                    i % 2
                      ? linearTiming({ durationInFrames: TRANSITION })
                      : springTiming({ config: { damping: 200 }, durationInFrames: TRANSITION })
                  }
                />,
              ]
            : []),
          <TransitionSeries.Sequence key={s.key} name={s.key} durationInFrames={s.duration}>
            {s.node}
          </TransitionSeries.Sequence>,
        ])}
      </TransitionSeries>
    </AbsoluteFill>
  );
};
