import { Bricolage_Grotesque, Inter, JetBrains_Mono } from "next/font/google";

export const title = Bricolage_Grotesque({ subsets: ["latin"], variable: "--f-title", display: "swap" });
export const sub = Inter({ subsets: ["latin"], variable: "--f-sub", display: "swap" });
export const num = JetBrains_Mono({ subsets: ["latin"], variable: "--f-num", display: "swap" });
export const fontVars = `${title.variable} ${sub.variable} ${num.variable}`;
