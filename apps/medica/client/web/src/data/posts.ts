export interface Post {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  excerpt: string;
  content: string;
  category: "ADHD" | "AI" | "Infrastructure" | "Systems" | "Personal";
  tags: string[];
  publishedAt: string;
  readTime: string;
  connections: string[]; // IDs of related posts
}

export const posts: Post[] = [
  {
    id: "post-001",
    slug: "entropy-of-deployment",
    title: "The Entropy of Deployment",
    subtitle: "Why your staging environment is a lie.",
    excerpt: "Systems tend towards chaos. Staging is a controlled vacuum. Production is the real world. Why we fail to simulate reality.",
    content: "Content coming soon...",
    category: "Infrastructure",
    tags: ["DevOps", "Chaos", "Entropy"],
    publishedAt: "2024-01-10",
    readTime: "5 min",
    connections: ["post-002", "post-004"],
  },
  {
    id: "post-002",
    slug: "hallucinating-endpoints",
    title: "Hallucinating Endpoints",
    subtitle: "When APIs lie like LLMs.",
    excerpt: "In distributed systems, services often return 'confident' errors. How this mirrors AI hallucination patterns.",
    content: "Content coming soon...",
    category: "AI",
    tags: ["API", "LLM", "Distributed Systems"],
    publishedAt: "2024-01-18",
    readTime: "7 min",
    connections: ["post-001", "post-003"],
  },
  {
    id: "post-003",
    slug: "dopamine-driven-development",
    title: "Dopamine Driven Development",
    subtitle: "The engineering cost of hyperfocus.",
    excerpt: "We ship features because they feel good, not because they're needed. Managing the neurodivergent urge to refactor everything.",
    content: "Content coming soon...",
    category: "ADHD",
    tags: ["Mental Health", "Productivity", "Burnout"],
    publishedAt: "2024-01-25",
    readTime: "6 min",
    connections: ["post-002", "post-006"],
  },
  {
    id: "post-004",
    slug: "spec-drift",
    title: "Spec Drift & Memory Leaks",
    subtitle: "Why requirements decay over time.",
    excerpt: "Just like RAM, project requirements leak validity over time. Garbage collecting your Jira backlog.",
    content: "Content coming soon...",
    category: "Systems",
    tags: ["Management", "Specs", "Agile"],
    publishedAt: "2024-02-02",
    readTime: "4 min",
    connections: ["post-001", "post-005"],
  },
  {
    id: "post-005",
    slug: "masking-production-incidents",
    title: "Masking Production Incidents",
    subtitle: "Social performance vs System performance.",
    excerpt: "How engineers 'mask' severity during outages, paralleling how ND folks mask symptoms in meetings.",
    content: "Content coming soon...",
    category: "Personal",
    tags: ["Culture", "Incidents", "Masking"],
    publishedAt: "2024-02-10",
    readTime: "8 min",
    connections: ["post-003", "post-004"],
  },
  {
    id: "post-006",
    slug: "context-window-overflow",
    title: "Context Window Overflow",
    subtitle: "My brain vs GPT-4.",
    excerpt: "Comparing the fading context of an ADHD conversation with the token limits of current LLMs.",
    content: "Content coming soon...",
    category: "AI",
    tags: ["LLM", "ADHD", "Cognition"],
    publishedAt: "2024-02-15",
    readTime: "6 min",
    connections: ["post-002", "post-003"],
  },
  {
    id: "post-007",
    slug: "technical-debt-interest-rates",
    title: "The Interest Rates of Tech Debt",
    subtitle: "Compound interest on bad code.",
    excerpt: "Why postponing the refactor is like payday loans for your codebase.",
    content: "Content coming soon...",
    category: "Infrastructure",
    tags: ["Code Quality", "Debt", "Finance"],
    publishedAt: "2024-02-22",
    readTime: "5 min",
    connections: ["post-001", "post-004"],
  },
  {
    id: "post-008",
    slug: "out-of-distribution-life",
    title: "Living Out-of-Distribution",
    subtitle: "When the training data didn't include you.",
    excerpt: "Growing up neurodivergent means constantly encountering edge cases that standard advice doesn't cover.",
    content: "Content coming soon...",
    category: "Personal",
    tags: ["Life", "OOD", "Story"],
    publishedAt: "2024-03-01",
    readTime: "9 min",
    connections: ["post-003", "post-005"],
  },
];

