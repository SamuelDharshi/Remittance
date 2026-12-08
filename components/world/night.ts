import { createContext } from "react";
export const Night = createContext(false);
/** True when the visitor prefers reduced motion: decorative animation stands still. */
export const Still = createContext(false);
export const prefersStill = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
