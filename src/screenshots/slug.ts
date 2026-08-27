/**
 * Slugifies a screen's headline into a filesystem-safe token for its output
 * filename (strips HTML like `<br>`, lowercases, collapses non-alphanumerics
 * to hyphens, caps length). Returns "" for empty/unusable input — callers
 * fall back to "unknown-title" so a screen with no usable headline still
 * gets a stable, legible filename instead of an unlabeled one.
 */
const MAX_SLUG_LENGTH = 60;

export function slugifyTitle(title: string): string {
  return title
    .replace(/<[^>]+>/g, " ")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, ""); // a slice can leave a dangling trailing hyphen
}

export const UNKNOWN_TITLE_SLUG = "unknown-title";

/** Builds a flat, unique output filename: "<slug-or-unknown-title>-<n>.png". */
export function screenshotFilename(headline: string, index: number): string {
  const slug = slugifyTitle(headline) || UNKNOWN_TITLE_SLUG;
  return `${slug}-${index}.png`;
}
