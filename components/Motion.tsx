"use client";
import { MotionConfig } from "motion/react";
/** Transform animations are switched off for people who ask for reduced motion. */
export function Motion({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
