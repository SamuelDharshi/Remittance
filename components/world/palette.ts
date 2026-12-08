// "Golden-hour harbour": the 3D art colours. UI chrome uses the CSS tokens, not these.
export const ART = {
  ink: "#0E1B2C", paper: "#F6F1E8", coralDeep: "#C2431F", coral: "#F26B3A", teal: "#0F6E6E", sea: "#1C8C8C", gold: "#F2B134", mint: "#BFE8D4",
  sand: "#F0CF96", rock: "#B07F5C", wood: "#8A5A3B",
};

export const SKY = {
  day: {
    top: "#8fd0cc", bottom: "#ffd9a6", fog: "#f4d2a9",
    sun: "#ffcb8c", sunPower: 2.3, fillSky: "#cfe8ff", fillGround: "#c49070", fill: 1.35, bounce: 0.55,
    deep: "#136f7c", shallow: "#46c1ad", foam: "#fff5df", glint: "#ffd27a",
  },
  night: {
    top: "#0e1b2c", bottom: "#20455c", fog: "#152c44",
    sun: "#9fbfff", sunPower: 0.85, fillSky: "#6a90c4", fillGround: "#1a2740", fill: 0.95, bounce: 0.3,
    deep: "#0b2438", shallow: "#175563", foam: "#7fb0b8", glint: "#d5e8ff",
  },
};

/** Where the sun sits relative to what you look at: low, from the left, so right-hand faces fall into shade. */
export const SUN: [number, number, number] = [-34, 34, 24];
