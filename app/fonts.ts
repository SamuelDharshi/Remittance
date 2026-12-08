import { Bricolage_Grotesque, Instrument_Serif, JetBrains_Mono, Space_Grotesk } from "next/font/google";

export const hero = Instrument_Serif({ subsets: ["latin"], weight: "400", variable: "--f-hero", display: "swap" });
export const title = Bricolage_Grotesque({ subsets: ["latin"], variable: "--f-title", display: "swap" });
export const sub = Space_Grotesk({ subsets: ["latin"], variable: "--f-sub", display: "swap" });
export const num = JetBrains_Mono({ subsets: ["latin"], variable: "--f-num", display: "swap" });
export const fontVars = `${hero.variable} ${title.variable} ${sub.variable} ${num.variable}`;
