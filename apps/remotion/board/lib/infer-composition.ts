/**
 * Infer Remotion composition type from JSON props by checking signature fields.
 *
 * Each cinema composition has a unique combination of required fields that
 * serves as a fingerprint. We check from most-specific to least-specific
 * to avoid false positives.
 */

const SIGNATURES: Array<{
  fields: string[];
  compositionType: string;
}> = [
  { fields: ["headline", "category"], compositionType: "NewsSegment" },
  { fields: ["steps", "totalFrames"], compositionType: "TutorialVideo" },
  { fields: ["showName", "palette"], compositionType: "ShowIntro" },
  { fields: ["productName", "features"], compositionType: "ProductSpotlight" },
  { fields: ["guestName", "quote"], compositionType: "PodcastClip" },
  { fields: ["stats", "narrative"], compositionType: "DataReport" },
];

/**
 * Infer the composition type from a props object by matching known field signatures.
 *
 * @param props - The parsed JSON props for a cinema clip
 * @returns The composition type string, or "unknown" if no signature matches
 */
export function inferCompositionType(
  props: Record<string, unknown>,
): string {
  for (const { fields, compositionType } of SIGNATURES) {
    if (fields.every((field) => field in props)) {
      return compositionType;
    }
  }
  return "unknown";
}
