import type { EpisodeTrack } from "@/compat/oos-stubs";

export interface Episode {
  id: string;
  number: number;
  title: string;
  description: string;
  track: EpisodeTrack;
  tags: string[];
  severity: "S1" | "S2" | "S3" | "S4";
  duration: string;
  audioUrl?: string;
  publishedAt: string;
}

export const episodes: Episode[] = [
  {
    id: "ep-001",
    number: 1,
    title: "Spec: 'Brilliant but scattered'",
    description: "We dive into the performance review trap: high output, low consistency, and why corporate ladders are allergic to spikey graphs.",
    track: "HUMAN",
    tags: ["ADHD", "Career", "Burnout"],
    severity: "S2",
    duration: "42:00",
    publishedAt: "2024-01-15",
  },
  {
    id: "ep-002",
    number: 2,
    title: "OOD: When Models Hallucinate",
    description: "Comparing LLM confabulations to human memory errors. Why do models lie confidently? And why do we?",
    track: "MODEL",
    tags: ["LLM", "OOD", "Safety"],
    severity: "S1",
    duration: "38:15",
    publishedAt: "2024-01-22",
  },
  {
    id: "ep-003",
    number: 3,
    title: "The Hyperfocus / Context Window Trade-off",
    description: "Can you fit everything in context? No. A look at RAG vs. ADHD deep dives and the cost of context switching.",
    track: "BRIDGE",
    tags: ["Systems", "Neuroscience", "RAG"],
    severity: "S3",
    duration: "45:30",
    publishedAt: "2024-01-29",
  },
  {
    id: "ep-004",
    number: 4,
    title: "Incident Report: The 3am Deploy",
    description: "Why we break things when we're trying to fix them. Impulse control in engineering and AI agents.",
    track: "HUMAN",
    tags: ["Incidents", "Impulse", "Ops"],
    severity: "S1",
    duration: "35:00",
    publishedAt: "2024-02-05",
  },
  {
    id: "ep-005",
    number: 5,
    title: "Zero-Shot Learning (Fake it till you make it)",
    description: "How neurodivergent brains adapt to new domains instantly vs. how models do it. The 'masking' parallels.",
    track: "BRIDGE",
    tags: ["Learning", "Masking", "Zero-Shot"],
    severity: "S3",
    duration: "40:20",
    publishedAt: "2024-02-12",
  },
  {
    id: "ep-006",
    number: 6,
    title: "Evaluation Metrics are Broken",
    description: "Why 'productivity' KPIs miss the point, and why BLEU scores miss the meaning. Measuring the unmeasurable.",
    track: "MODEL",
    tags: ["Evals", "Metrics", "Management"],
    severity: "S2",
    duration: "50:00",
    publishedAt: "2024-02-19",
  },
];

