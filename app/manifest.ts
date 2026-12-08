import type { MetadataRoute } from "next";

// Installable web app (PRD §11.3). There is no service worker, so it does NOT work offline.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Remittance (devnet)",
    short_name: "Remittance",
    description: "Guarantee what arrives. Solana devnet, play money.",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f1e8",
    theme_color: "#f6f1e8",
    icons: [
      { src: "/pwa-icon/192", sizes: "192x192", type: "image/png" },
      { src: "/pwa-icon/512", sizes: "512x512", type: "image/png" },
    ],
  };
}
