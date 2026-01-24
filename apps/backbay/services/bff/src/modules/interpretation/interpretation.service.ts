/**
 * Interpretation Service - AI-powered sigil readings using Claude API.
 */
import { sigilsRepository } from "../sigils/sigils.repository";
import type {
  SigilInterpretation,
  InterpretationRequest,
  InterpretationConfig,
  ThemeExtraction,
  DEFAULT_INTERPRETATION_CONFIG,
} from "./interpretation.types";
import type { Sigil } from "../sigils/sigils.types";

// Claude API client would be imported here
// import Anthropic from "@anthropic-ai/sdk";

const INTERPRETATION_PROMPT = `You are an oracle interpreting mystical sigils in the Living Sigil Network. Each sigil is a digital artifact created with intention, manifesting through algorithmic geometry.

Given a sigil's properties, provide a reading that:
1. Interprets the creator's intention through the lens of the sigil's traits
2. Weaves narrative around the geometric elements (symmetry, rings, glyphs)
3. Acknowledges the rarity tier as spiritual significance
4. If a forked sigil, honor the lineage while noting the evolution

Be poetic but grounded. Avoid generic platitudes. Each reading should feel unique to this specific sigil.

Response format:
READING: [2-3 paragraph interpretation]
THEMES: [comma-separated list of 3-5 themes]
EPOCH_NARRATIVE: [1 sentence connecting to the current epoch's energy, or "null" if not applicable]`;

const THEME_EXTRACTION_PROMPT = `Extract the core themes from this sigil interpretation. Return as JSON:
{
  "themes": ["theme1", "theme2", "theme3"],
  "dominantElement": "the most prominent geometric or symbolic element",
  "emotionalTone": "the overall emotional register of the sigil"
}`;

// Mock interpretation for when API is not available
function generateMockInterpretation(request: InterpretationRequest): string {
  const styleDescriptions: Record<string, string> = {
    gothic: "dark spires and intricate shadows",
    circuit: "flowing pathways of energy and light",
    runic: "ancient symbols and primal marks",
    organic: "flowing, living forms that breathe",
  };

  const rarityMeanings: Record<string, string> = {
    common: "carries the quiet power of the everyday",
    uncommon: "holds a spark that sets it apart from the ordinary",
    rare: "vibrates with uncommon resonance",
    legendary: "blazes with the fire of destiny",
    mythic: "transcends the veil between worlds",
  };

  const styleDesc = styleDescriptions[request.style] ?? "mysterious forms";
  const rarityDesc = rarityMeanings[request.rarity] ?? "unknown power";

  let reading = `This sigil emerges from the intention "${request.intention}", manifesting through ${styleDesc}. `;
  reading += `It ${rarityDesc}, bearing a complexity of ${request.complexity} that speaks to the depth of its creator's vision.\n\n`;

  if (request.traits) {
    const traits = request.traits as Record<string, unknown>;
    if (traits.symmetry === "perfect") {
      reading += "Its perfect symmetry reflects the cosmic balance sought by its maker. ";
    }
    if (traits.hasOuterRing) {
      reading += "The outer ring serves as a boundary between worlds, a protective circle. ";
    }
    if (traits.hasRunicMarks) {
      reading += "Runic marks anchor the sigil in ancient tradition, connecting to primal forces. ";
    }
  }

  if (request.parentIntention) {
    reading += `\n\nThis sigil carries the lineage of "${request.parentIntention}", transformed through the lens of new intention while honoring its ancestral form.`;
  }

  return reading;
}

function extractThemesFromReading(reading: string): string[] {
  // Simple keyword extraction for themes when API is not available
  const themeKeywords = [
    "transformation",
    "protection",
    "clarity",
    "power",
    "wisdom",
    "connection",
    "balance",
    "growth",
    "intention",
    "manifestation",
    "ancestral",
    "cosmic",
    "primal",
    "destiny",
    "transcendence",
    "energy",
    "vision",
    "creation",
    "harmony",
    "mystery",
  ];

  const lowerReading = reading.toLowerCase();
  return themeKeywords
    .filter((theme) => lowerReading.includes(theme))
    .slice(0, 5);
}

export const interpretationService = {
  async interpret(
    sigilId: string,
    forceRefresh = false
  ): Promise<SigilInterpretation> {
    const sigil = await sigilsRepository.getById(sigilId);
    if (!sigil) {
      throw new Error(`Sigil ${sigilId} not found`);
    }

    // Return cached interpretation if available and not forcing refresh
    if (!forceRefresh && sigil.interpretation && sigil.interpretedAt) {
      return {
        sigilId,
        reading: sigil.interpretation,
        themes: extractThemesFromReading(sigil.interpretation),
        epochNarrative: null, // Would be stored separately in production
        generatedAt: sigil.interpretedAt,
        cached: true,
      };
    }

    // Get parent intention for fork context
    let parentIntention: string | null = null;
    if (sigil.parentId) {
      const parent = await sigilsRepository.getById(sigil.parentId);
      parentIntention = parent?.intention ?? null;
    }

    const request: InterpretationRequest = {
      sigilId,
      intention: sigil.intention,
      style: sigil.style,
      rarity: sigil.rarity,
      complexity: sigil.complexity,
      epochId: sigil.epochId,
      traits: sigil.traits as Record<string, unknown> | null,
      parentIntention,
    };

    // Generate interpretation
    const reading = await this.generateReading(request);
    const themes = extractThemesFromReading(reading);

    // Generate epoch narrative if epoch context is available
    const epochNarrative = await this.generateEpochNarrative(request);

    // Cache the interpretation
    await sigilsRepository.updateInterpretation(sigilId, reading);

    return {
      sigilId,
      reading,
      themes,
      epochNarrative,
      generatedAt: new Date().toISOString(),
      cached: false,
    };
  },

  async generateReading(request: InterpretationRequest): Promise<string> {
    // In production, this would call the Claude API
    // const anthropic = new Anthropic();
    // const response = await anthropic.messages.create({...});

    // For now, use mock interpretation
    return generateMockInterpretation(request);
  },

  async generateEpochNarrative(request: InterpretationRequest): Promise<string | null> {
    // Generate a narrative connecting the sigil to the current epoch
    // This would use epoch state from the Epoch Engine in Phase 1
    const epochMoods: Record<string, string> = {
      balanced: "emerges in a time of cosmic equilibrium",
      creative: "rides the wave of collective creative surge",
      introspective: "appears during a period of deep reflection",
      transformative: "manifests at a threshold of change",
    };

    // Mock epoch mood detection
    const epochMood = "balanced";
    return `This sigil ${epochMoods[epochMood] ?? "connects to the current epoch"}.`;
  },

  async batchInterpret(
    sigilIds: string[]
  ): Promise<Map<string, SigilInterpretation>> {
    const results = new Map<string, SigilInterpretation>();

    // Process in parallel with rate limiting
    const promises = sigilIds.map(async (id) => {
      try {
        const interpretation = await this.interpret(id);
        results.set(id, interpretation);
      } catch {
        // Skip failed interpretations
      }
    });

    await Promise.all(promises);
    return results;
  },

  async extractThemes(sigilId: string): Promise<ThemeExtraction> {
    const interpretation = await this.interpret(sigilId);

    return {
      themes: interpretation.themes,
      dominantElement: this.identifyDominantElement(interpretation.reading),
      emotionalTone: this.identifyEmotionalTone(interpretation.reading),
    };
  },

  identifyDominantElement(reading: string): string {
    const elements = [
      { name: "circle", keywords: ["ring", "circle", "boundary", "protection"] },
      { name: "symmetry", keywords: ["symmetry", "balance", "mirror", "reflection"] },
      { name: "runes", keywords: ["rune", "runic", "ancient", "primal", "marks"] },
      { name: "spiral", keywords: ["spiral", "flow", "energy", "movement"] },
      { name: "void", keywords: ["void", "darkness", "shadow", "depth"] },
      { name: "light", keywords: ["light", "glow", "radiance", "illumination"] },
    ];

    const lowerReading = reading.toLowerCase();
    let maxCount = 0;
    let dominant = "geometry";

    for (const element of elements) {
      const count = element.keywords.filter((k) => lowerReading.includes(k)).length;
      if (count > maxCount) {
        maxCount = count;
        dominant = element.name;
      }
    }

    return dominant;
  },

  identifyEmotionalTone(reading: string): string {
    const tones = [
      { name: "mystical", keywords: ["mystical", "transcend", "cosmic", "ethereal"] },
      { name: "protective", keywords: ["protect", "boundary", "safe", "shield"] },
      { name: "creative", keywords: ["create", "manifest", "vision", "birth"] },
      { name: "contemplative", keywords: ["reflect", "contemplate", "wisdom", "depth"] },
      { name: "powerful", keywords: ["power", "force", "strength", "fire"] },
    ];

    const lowerReading = reading.toLowerCase();
    let maxCount = 0;
    let tone = "neutral";

    for (const t of tones) {
      const count = t.keywords.filter((k) => lowerReading.includes(k)).length;
      if (count > maxCount) {
        maxCount = count;
        tone = t.name;
      }
    }

    return tone;
  },
};
