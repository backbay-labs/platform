import { randomUUID } from "crypto";
import { runsService } from "../runs/runs.service";
import type { RunStatus } from "../runs/runs.repository";
import type { ConsecrateTemplateId } from "./consecrate.dto";

interface ConsecrateTemplateConfig {
  id: ConsecrateTemplateId;
  name: string;
  summary: string;
  toolchain: string;
  agent_id: string;
  agent_name: string;
  deliverables: string[];
  steps: string[];
}

const templates: Record<ConsecrateTemplateId, ConsecrateTemplateConfig> = {
  mvp: {
    id: "mvp",
    name: "MVP App",
    summary: "Scaffold a minimal product with a clear scope, backlog, and launch plan.",
    toolchain: "canon-consecrate-mvp",
    agent_id: "canon-consecrate-mvp-v1",
    agent_name: "Consecrate MVP Agent",
    deliverables: ["Repo scaffold", "MVP scope doc", "Issue backlog", "Release checklist"],
    steps: [
      "Ingest canon seed and current draft",
      "Outline architecture and delivery milestones",
      "Generate scaffold and docs",
      "Prepare handoff summary",
    ],
  },
  obsidian: {
    id: "obsidian",
    name: "Obsidian Vault",
    summary: "Prepare an Obsidian vault with rituals, templates, and daily cadence.",
    toolchain: "canon-consecrate-obsidian",
    agent_id: "canon-consecrate-obsidian-v1",
    agent_name: "Consecrate Obsidian Agent",
    deliverables: ["Vault structure", "Daily templates", "Metadata index", "Onboarding notes"],
    steps: [
      "Extract key themes and entities",
      "Define vault structure and metadata",
      "Generate templates and rituals",
      "Package vault instructions",
    ],
  },
  finance: {
    id: "finance",
    name: "Financial Model",
    summary: "Build a lightweight financial model with assumptions and scenarios.",
    toolchain: "canon-consecrate-finance",
    agent_id: "canon-consecrate-finance-v1",
    agent_name: "Consecrate Finance Agent",
    deliverables: ["Assumptions sheet", "Forecast model", "Scenario table", "Risk notes"],
    steps: [
      "Identify revenue, cost, and growth drivers",
      "Draft base model structure",
      "Generate scenarios and sensitivities",
      "Summarize key risks",
    ],
  },
  brief: {
    id: "brief",
    name: "Agent Brief",
    summary: "Create a clear SOP, checklist, and handoff brief for a new agent.",
    toolchain: "canon-consecrate-brief",
    agent_id: "canon-consecrate-brief-v1",
    agent_name: "Consecrate Brief Agent",
    deliverables: ["SOP draft", "Checklist", "Handoff brief", "Next steps list"],
    steps: [
      "Summarize objectives and constraints",
      "Draft SOP and checkpoints",
      "Create handoff brief",
      "Outline next steps",
    ],
  },
  pitch: {
    id: "pitch",
    name: "Pitch Deck",
    summary: "Outline a pitch deck with narrative beats and speaker notes.",
    toolchain: "canon-consecrate-pitch",
    agent_id: "canon-consecrate-pitch-v1",
    agent_name: "Consecrate Pitch Agent",
    deliverables: ["Deck outline", "Speaker notes", "Narrative arc", "CTA slide"],
    steps: [
      "Extract core narrative from canon",
      "Draft slide sequence",
      "Write speaker notes",
      "Package deck outline",
    ],
  },
};

interface ConsecrateRunRequest {
  template_id: ConsecrateTemplateId;
  execution_mode: "cloud" | "local";
  include_iteration?: boolean;
  project_id?: string;
  document_id?: string;
  content?: string;
  seed_name?: string;
  price_usd?: number;
  user_id: string;
  is_guest: boolean;
}

export interface ConsecrateRunResult {
  run_id: string;
  status: RunStatus;
  execution_mode: "cloud" | "local";
  template_id: ConsecrateTemplateId;
  created_at: string;
}

export interface ConsecratePlaybookResult {
  content: string;
  filename: string;
}

function buildPrompt(payload: ConsecrateRunRequest, template: ConsecrateTemplateConfig): string {
  const includeIteration = payload.include_iteration ?? false;
  const lines = [
    `Consecrate workflow: ${template.name}`,
    `Template: ${template.id}`,
    `Include iteration: ${includeIteration ? "yes" : "no"}`,
  ];

  if (payload.seed_name) {
    lines.push(`Seed: ${payload.seed_name}`);
  }

  if (payload.document_id) {
    lines.push(`Document: ${payload.document_id}`);
  }

  if (payload.content) {
    lines.push("", "Source content:", payload.content);
  }

  return lines.join("\n");
}

function createStubRun(payload: ConsecrateRunRequest): ConsecrateRunResult {
  return {
    run_id: `run-${randomUUID()}`,
    status: "queued",
    execution_mode: payload.execution_mode,
    template_id: payload.template_id,
    created_at: new Date().toISOString(),
  };
}

export const consecrateService = {
  async createRun(payload: ConsecrateRunRequest): Promise<ConsecrateRunResult> {
    if (payload.is_guest || !payload.project_id) {
      return createStubRun(payload);
    }

    const template = templates[payload.template_id];
    const includeIteration = payload.include_iteration ?? false;

    const run = await runsService.createRun({
      project_id: payload.project_id,
      user_id: payload.user_id,
      agent_id: template.agent_id,
      agent_name: template.agent_name,
      toolchain: template.toolchain,
      prompt: buildPrompt(payload, template),
      parameters: {
        template_id: template.id,
        include_iteration: includeIteration,
        document_id: payload.document_id,
        seed_name: payload.seed_name,
        execution_mode: payload.execution_mode,
      },
      access_scope: "project",
      cost_estimate_usd: payload.price_usd,
    });

    return {
      run_id: run.id,
      status: run.status,
      execution_mode: payload.execution_mode,
      template_id: payload.template_id,
      created_at: run.created_at,
    };
  },

  buildPlaybook(params: {
    template_id: ConsecrateTemplateId;
    include_iteration?: boolean;
  }): ConsecratePlaybookResult {
    const template = templates[params.template_id];
    const includeIteration = params.include_iteration ?? false;

    const lines = [
      `# Canon Consecrate Playbook: ${template.name}`,
      "",
      "## Summary",
      template.summary,
      "",
      "## Deliverables",
      ...template.deliverables.map((item) => `- ${item}`),
      "",
      "## Steps",
      ...template.steps.map((step, index) => `${index + 1}. ${step}`),
    ];

    if (includeIteration) {
      lines.push(
        "",
        "## Iteration Loop",
        "1. Review output",
        "2. Refine inputs",
        "3. Re-run deliverables",
        "4. Finalize and hand off"
      );
    }

    lines.push("");

    const suffix = includeIteration ? "-loop" : "";
    const filename = `canon-${template.id}-playbook${suffix}.md`;

    return { content: lines.join("\n"), filename };
  },
};
