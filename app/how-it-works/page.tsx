import type { Metadata } from "next";
import { Pitch } from "@/components/Pitch";

export const metadata: Metadata = { title: "How it works" };

/** The whole explanation is the full-screen pitch. */
export default function How() {
  return <Pitch />;
}
