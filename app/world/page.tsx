import type { Metadata } from "next";
import { WorldHome } from "@/components/world/WorldHome";

export const metadata: Metadata = { title: "World" };

/** `?fly=a-b` and `?map` are read by WorldHome from the address bar. */
export default function World() {
  return <WorldHome />;
}
