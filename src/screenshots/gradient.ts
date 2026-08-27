export type GradientColors = [string, string];

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Generates a soft, randomized 2-stop background gradient for a template.
 * Picks a random hue pair rather than fully random RGB, so the result never
 * clashes with a template's fixed text/UI colors: light templates get a
 * pale, high-lightness pair (for dark text), dark templates get a deep,
 * low-lightness pair (for light text).
 */
export function randomGradientColors(theme: "light" | "dark"): GradientColors {
  const hue = randomInt(0, 359);
  const hue2 = (hue + randomInt(15, 45)) % 360;
  if (theme === "dark") {
    return [`hsl(${hue}, 35%, 14%)`, `hsl(${hue2}, 40%, 6%)`];
  }
  return [`hsl(${hue}, 55%, 96%)`, `hsl(${hue2}, 45%, 90%)`];
}
