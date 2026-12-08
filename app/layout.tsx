import "./globals.css";
import type { Metadata, Viewport } from "next";
import { fontVars } from "./fonts";
import { Navbar } from "@/components/Navbar";
import { TestnetBanner } from "@/components/TestnetBanner";
import { Motion } from "@/components/Motion";

export const metadata: Metadata = {
  title: { default: "Remittance: guarantee what arrives", template: "%s · Remittance" },
  description: "Lock the amount that arrives. If the rate moves against you, we pay the shortfall. Solana devnet, play money.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f6f1e8" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVars}>
      <body className="min-h-screen antialiased">
        <Motion>
          <TestnetBanner />
          <Navbar />
          <main>{children}</main>
        </Motion>
      </body>
    </html>
  );
}
