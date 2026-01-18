/**
 * Text File Processor
 * Analyzes text files for keywords, sentiment, and intention extraction
 */

import type { TextAnalysis } from './types';
import type { SigilStyle } from '../types';

/**
 * Analyze an uploaded text file
 */
export async function analyzeText(file: File): Promise<TextAnalysis> {
  const content = await readTextFile(file);

  const wordCount = countWords(content);
  const sentenceCount = countSentences(content);
  const keywords = extractKeywords(content);
  const sentiment = analyzeSentiment(content);

  const suggestedIntentions = generateTextIntentions(content, keywords, sentiment);
  const suggestedStyle = suggestStyleFromText(content, sentiment, keywords);

  return {
    content,
    wordCount,
    sentenceCount,
    keywords,
    sentiment,
    suggestedIntentions,
    suggestedStyle,
  };
}

/**
 * Read text file content
 */
async function readTextFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

/**
 * Count words in text
 */
function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(w => w.length > 0).length;
}

/**
 * Count sentences in text
 */
function countSentences(text: string): number {
  const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
  return sentences.length;
}

/**
 * Extract keywords from text
 */
function extractKeywords(text: string): string[] {
  // Stop words to exclude
  const stopWords = new Set([
    'the', 'a', 'an', 'and', 'or', 'but', 'is', 'are', 'was', 'were',
    'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did',
    'will', 'would', 'could', 'should', 'may', 'might', 'must', 'can',
    'to', 'of', 'in', 'for', 'on', 'with', 'at', 'by', 'from', 'as',
    'into', 'through', 'during', 'before', 'after', 'above', 'below',
    'between', 'under', 'again', 'further', 'then', 'once', 'here',
    'there', 'when', 'where', 'why', 'how', 'all', 'each', 'few',
    'more', 'most', 'other', 'some', 'such', 'no', 'nor', 'not',
    'only', 'own', 'same', 'so', 'than', 'too', 'very', 'just',
    'that', 'this', 'these', 'those', 'it', 'its', 'i', 'you', 'he',
    'she', 'we', 'they', 'what', 'which', 'who', 'whom', 'my', 'your',
    'his', 'her', 'our', 'their', 'me', 'him', 'us', 'them', 'am',
  ]);

  // Tokenize and count
  const words = text.toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(word => word.length > 3 && !stopWords.has(word));

  const frequency: Map<string, number> = new Map();

  for (const word of words) {
    frequency.set(word, (frequency.get(word) || 0) + 1);
  }

  // Sort by frequency and return top keywords
  return Array.from(frequency.entries())
    .filter(([_, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([word]) => word);
}

/**
 * Simple sentiment analysis
 */
function analyzeSentiment(text: string): 'positive' | 'negative' | 'neutral' {
  const positiveWords = new Set([
    'love', 'joy', 'happy', 'happiness', 'peace', 'peaceful', 'calm', 'serene',
    'hope', 'hopeful', 'grateful', 'gratitude', 'blessed', 'blessing', 'abundance',
    'abundant', 'prosper', 'prosperity', 'success', 'successful', 'achieve',
    'achievement', 'beautiful', 'beauty', 'wonderful', 'amazing', 'excellent',
    'great', 'good', 'best', 'better', 'positive', 'light', 'bright', 'radiant',
    'harmony', 'harmonious', 'balance', 'balanced', 'growth', 'grow', 'flourish',
    'thrive', 'strength', 'strong', 'power', 'powerful', 'wisdom', 'wise',
    'clarity', 'clear', 'focus', 'focused', 'manifest', 'manifestation',
    'transform', 'transformation', 'heal', 'healing', 'protect', 'protection',
    'create', 'creation', 'inspire', 'inspiration', 'energy', 'vibrant',
  ]);

  const negativeWords = new Set([
    'hate', 'fear', 'anger', 'angry', 'sad', 'sadness', 'pain', 'painful',
    'hurt', 'harm', 'destroy', 'destruction', 'dark', 'darkness', 'evil',
    'bad', 'worst', 'worse', 'negative', 'weak', 'weakness', 'fail', 'failure',
    'lose', 'loss', 'lost', 'broken', 'break', 'sick', 'illness', 'disease',
    'death', 'die', 'dying', 'chaos', 'chaotic', 'stress', 'anxious', 'anxiety',
    'worry', 'worried', 'doubt', 'uncertain', 'confusion', 'confused',
  ]);

  const words = text.toLowerCase().split(/\s+/);

  let positiveScore = 0;
  let negativeScore = 0;

  for (const word of words) {
    const cleanWord = word.replace(/[^a-z]/g, '');
    if (positiveWords.has(cleanWord)) positiveScore++;
    if (negativeWords.has(cleanWord)) negativeScore++;
  }

  const diff = positiveScore - negativeScore;
  const threshold = Math.max(2, words.length * 0.02);

  if (diff > threshold) return 'positive';
  if (diff < -threshold) return 'negative';
  return 'neutral';
}

/**
 * Generate intentions from text analysis
 */
function generateTextIntentions(
  content: string,
  keywords: string[],
  sentiment: 'positive' | 'negative' | 'neutral'
): string[] {
  const intentions: string[] = [];
  const lowerContent = content.toLowerCase();

  // Intention keywords mapping
  const intentionMap: Record<string, string[]> = {
    abundance: ['abundance', 'prosperity', 'wealth', 'rich'],
    love: ['love', 'heart', 'connection', 'relationship'],
    peace: ['peace', 'calm', 'serenity', 'tranquil'],
    power: ['power', 'strength', 'force', 'mighty'],
    wisdom: ['wisdom', 'knowledge', 'learn', 'understand'],
    protection: ['protect', 'safe', 'guard', 'shield'],
    healing: ['heal', 'health', 'wellness', 'recover'],
    transformation: ['transform', 'change', 'evolve', 'grow'],
    creativity: ['create', 'creative', 'art', 'imagine'],
    clarity: ['clarity', 'clear', 'focus', 'vision'],
    success: ['success', 'achieve', 'accomplish', 'win'],
    balance: ['balance', 'harmony', 'equilibrium'],
    joy: ['joy', 'happy', 'happiness', 'bliss'],
    courage: ['courage', 'brave', 'bold', 'fearless'],
    gratitude: ['grateful', 'thankful', 'appreciate', 'gratitude'],
  };

  // Check content for intention keywords
  for (const [intention, triggers] of Object.entries(intentionMap)) {
    if (triggers.some(t => lowerContent.includes(t))) {
      intentions.push(intention);
    }
  }

  // Add from keywords
  for (const keyword of keywords.slice(0, 5)) {
    for (const [intention, triggers] of Object.entries(intentionMap)) {
      if (triggers.includes(keyword) && !intentions.includes(intention)) {
        intentions.push(intention);
      }
    }
  }

  // Add sentiment-based intentions
  if (sentiment === 'positive' && !intentions.includes('joy')) {
    intentions.push('positivity');
  }
  if (sentiment === 'negative') {
    if (!intentions.includes('protection')) intentions.push('release');
    if (!intentions.includes('transformation')) intentions.push('transformation');
  }

  // Default intention if none found
  if (intentions.length === 0) {
    intentions.push('intention', 'manifestation');
  }

  return [...new Set(intentions)].slice(0, 5);
}

/**
 * Suggest style based on text content
 */
function suggestStyleFromText(
  content: string,
  sentiment: 'positive' | 'negative' | 'neutral',
  keywords: string[]
): SigilStyle {
  const lowerContent = content.toLowerCase();

  // Check for style hints in content
  const styleHints: Record<SigilStyle, string[]> = {
    gothic: ['dark', 'ancient', 'mystical', 'ritual', 'sacred', 'temple', 'cathedral', 'arcane'],
    circuit: ['digital', 'technology', 'data', 'system', 'network', 'code', 'program', 'compute'],
    runic: ['rune', 'norse', 'viking', 'ancient', 'symbol', 'bind', 'power', 'strength'],
    organic: ['nature', 'natural', 'grow', 'flower', 'tree', 'life', 'earth', 'organic', 'spiral'],
  };

  const styleScores: Record<SigilStyle, number> = {
    gothic: 0,
    circuit: 0,
    runic: 0,
    organic: 0,
  };

  for (const [style, hints] of Object.entries(styleHints) as [SigilStyle, string[]][]) {
    for (const hint of hints) {
      if (lowerContent.includes(hint)) {
        styleScores[style]++;
      }
    }

    for (const keyword of keywords) {
      if (hints.includes(keyword)) {
        styleScores[style] += 2;
      }
    }
  }

  // Find highest scoring style
  let maxScore = 0;
  let bestStyle: SigilStyle = 'gothic';

  for (const [style, score] of Object.entries(styleScores) as [SigilStyle, number][]) {
    if (score > maxScore) {
      maxScore = score;
      bestStyle = style;
    }
  }

  // Fallback based on sentiment
  if (maxScore === 0) {
    if (sentiment === 'positive') return 'organic';
    if (sentiment === 'negative') return 'gothic';
    return 'runic';
  }

  return bestStyle;
}

/**
 * Create text file preview
 */
export function createTextPreview(content: string, maxLength: number = 500): string {
  if (content.length <= maxLength) {
    return content;
  }

  return content.slice(0, maxLength) + '...';
}

/**
 * Parse JSON file for structured content
 */
export function parseJsonContent(content: string): {
  text: string;
  keywords: string[];
} {
  try {
    const data = JSON.parse(content);
    const text = extractTextFromJson(data);
    const keywords = extractKeywords(text);
    return { text, keywords };
  } catch {
    return { text: content, keywords: [] };
  }
}

/**
 * Recursively extract text from JSON object
 */
function extractTextFromJson(obj: any, depth: number = 0): string {
  if (depth > 10) return '';

  if (typeof obj === 'string') {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map(item => extractTextFromJson(item, depth + 1)).join(' ');
  }

  if (typeof obj === 'object' && obj !== null) {
    return Object.values(obj)
      .map(value => extractTextFromJson(value, depth + 1))
      .join(' ');
  }

  return String(obj);
}
