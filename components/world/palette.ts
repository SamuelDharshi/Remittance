// "Golden-hour harbour": the 3D art colours. UI chrome uses the CSS tokens, not these.
export const ART = {
  ink: "#0B1220", paper: "#F6F8FB", coralDeep: "#1D4ED8", coral: "#3B82F6", teal: "#0F766E", sea: "#2563EB", gold: "#F59E0B", mint: "#E0EBFF",
  sand: "#E6D9BC", rock: "#8B93A5", wood: "#8A5A3B",
};

export const SKY = {
  day: {
    top: "#a9c8f2", bottom: "#eef4fc", fog: "#dde8f7",
    sun: "#fff4e2", sunPower: 2.0, fillSky: "#dbeafe", fillGround: "#a8a49a", fill: 1.35, bounce: 0.55,
    deep: "#1e4f8f", shallow: "#5b9bd8", foam: "#ffffff", glint: "#e0efff",
  },
  night: {
    top: "#0e1b2c", bottom: "#20455c", fog: "#152c44",
    sun: "#9fbfff", sunPower: 0.85, fillSky: "#6a90c4", fillGround: "#1a2740", fill: 0.95, bounce: 0.3,
    deep: "#0b2438", shallow: "#175563", foam: "#7fb0b8", glint: "#d5e8ff",
  },
};

/** Where the sun sits relative to what you look at: low, from the left, so right-hand faces fall into shade. */
export const SUN: [number, number, number] = [-34, 34, 24];
