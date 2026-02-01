import { randomUUID } from "crypto";
import type {
  Industry,
  IndustryType,
  IndustryStatus,
  IndustryTemplate,
  CreateIndustryInput,
  UpdateIndustryInput,
  IndustryAction,
  IndustryLogs,
} from "./industry.dto";

// -----------------------------------------------------------------------------
// Default Templates
// -----------------------------------------------------------------------------

const DEFAULT_TEMPLATES: IndustryTemplate[] = [
  {
    id: "api-template",
    name: "REST API",
    type: "api",
    description: "Standard REST API service with health checks and metrics",
    defaultConfig: {
      runtime: "bun",
      framework: "elysia",
      cors: true,
      rateLimit: 1000,
    },
    requiredEnv: ["PORT", "NODE_ENV"],
    ports: [{ name: "http", port: 3000, protocol: "http" }],
    healthCheck: {
      path: "/health",
      interval: 30000,
      timeout: 5000,
    },
  },
  {
    id: "agent-template",
    name: "AI Agent",
    type: "agent",
    description: "Autonomous agent with tool calling and memory",
    defaultConfig: {
      model: "claude-opus-4-5-20251101",
      maxTokens: 4096,
      tools: ["bash", "read", "write", "search"],
      memoryEnabled: true,
    },
    requiredEnv: ["ANTHROPIC_API_KEY"],
    ports: [{ name: "ws", port: 8080, protocol: "ws" }],
    healthCheck: {
      path: "/status",
      interval: 60000,
      timeout: 10000,
    },
  },
  {
    id: "kernel-template",
    name: "Cyntra Kernel",
    type: "kernel",
    description: "Task orchestration kernel for workcell management",
    defaultConfig: {
      mode: "watch",
      parallelism: 4,
      gateTypes: ["pytest", "mypy", "ruff"],
    },
    requiredEnv: ["CYNTRA_HOME"],
    ports: [
      { name: "api", port: 8000, protocol: "http" },
      { name: "mcp", port: 8001, protocol: "tcp" },
    ],
    healthCheck: {
      path: "/api/status",
      interval: 30000,
      timeout: 5000,
    },
  },
  {
    id: "pipeline-template",
    name: "Data Pipeline",
    type: "pipeline",
    description: "Batch processing pipeline with scheduling",
    defaultConfig: {
      scheduler: "cron",
      schedule: "0 * * * *",
      retries: 3,
      backoff: "exponential",
    },
    requiredEnv: ["PIPELINE_DATA_DIR"],
    ports: [{ name: "metrics", port: 9090, protocol: "http" }],
  },
];

// -----------------------------------------------------------------------------
// In-Memory Store
// -----------------------------------------------------------------------------

class IndustryStore {
  private industries: Map<string, Industry> = new Map();
  private templates: Map<string, IndustryTemplate> = new Map();
  private logs: Map<string, IndustryLogs["logs"]> = new Map();
  private timers: Map<string, NodeJS.Timeout> = new Map();

  constructor() {
    // Initialize templates
    DEFAULT_TEMPLATES.forEach((template) => {
      this.templates.set(template.id, template);
    });

    // Create some demo industries
    this.createDemoIndustries();
  }

  private createDemoIndustries() {
    const demoIndustries: CreateIndustryInput[] = [
      {
        name: "KDOT Orchestrator",
        type: "kernel",
        description: "Main task orchestration kernel",
        config: { mode: "watch", parallelism: 8 },
      },
      {
        name: "AEGIS Verifier",
        type: "api",
        description: "Quality gate verification service",
        config: { strictMode: true },
      },
    ];

    demoIndustries.forEach((input, i) => {
      const id = `demo-industry-${i + 1}`;
      const now = new Date().toISOString();
      this.industries.set(id, {
        id,
        name: input.name,
        type: input.type,
        status: i === 0 ? "active" : "idle",
        description: input.description,
        config: input.config,
        createdAt: now,
        updatedAt: now,
        uptime: i === 0 ? Math.floor(Math.random() * 86400) : undefined,
        requestCount: i === 0 ? Math.floor(Math.random() * 10000) : 0,
        errorCount: Math.floor(Math.random() * 10),
        lastActivity: i === 0 ? now : undefined,
      });
      this.logs.set(id, [
        { timestamp: now, level: "info", message: "Industry initialized" },
      ]);
    });
  }

  // -----------------------------------------------------------------------------
  // Templates
  // -----------------------------------------------------------------------------

  listTemplates(): IndustryTemplate[] {
    return Array.from(this.templates.values());
  }

  getTemplate(id: string): IndustryTemplate | undefined {
    return this.templates.get(id);
  }

  // -----------------------------------------------------------------------------
  // CRUD Operations
  // -----------------------------------------------------------------------------

  list(): Industry[] {
    return Array.from(this.industries.values()).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }

  get(id: string): Industry | undefined {
    return this.industries.get(id);
  }

  create(input: CreateIndustryInput): Industry {
    const id = randomUUID();
    const now = new Date().toISOString();

    // Merge template config if provided
    let config = input.config || {};
    if (input.templateId) {
      const template = this.templates.get(input.templateId);
      if (template) {
        config = { ...template.defaultConfig, ...config };
      }
    }

    const industry: Industry = {
      id,
      name: input.name,
      type: input.type,
      status: input.autoStart !== false ? "deploying" : "stopped",
      description: input.description,
      config,
      workcellId: input.workcellId,
      createdAt: now,
      updatedAt: now,
      requestCount: 0,
      errorCount: 0,
    };

    this.industries.set(id, industry);
    this.logs.set(id, [
      { timestamp: now, level: "info", message: `Industry "${industry.name}" created` },
    ]);

    // Simulate deployment
    if (input.autoStart !== false) {
      this.simulateDeployment(id);
    }

    return industry;
  }

  update(id: string, input: UpdateIndustryInput): Industry | undefined {
    const industry = this.industries.get(id);
    if (!industry) return undefined;

    const now = new Date().toISOString();
    const updated: Industry = {
      ...industry,
      ...input,
      updatedAt: now,
    };

    this.industries.set(id, updated);
    this.addLog(id, "info", `Industry updated`);

    return updated;
  }

  delete(id: string): boolean {
    const industry = this.industries.get(id);
    if (!industry) return false;

    // Stop if running
    if (industry.status === "active") {
      this.executeAction(id, "stop");
    }

    // Clear any timers
    const timer = this.timers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(id);
    }

    this.industries.delete(id);
    this.logs.delete(id);
    return true;
  }

  // -----------------------------------------------------------------------------
  // Actions
  // -----------------------------------------------------------------------------

  executeAction(id: string, action: IndustryAction): Industry | undefined {
    const industry = this.industries.get(id);
    if (!industry) return undefined;

    const now = new Date().toISOString();
    let newStatus: IndustryStatus = industry.status;

    switch (action) {
      case "start":
        if (industry.status === "stopped" || industry.status === "error") {
          newStatus = "deploying";
          this.addLog(id, "info", "Starting industry...");
          this.simulateDeployment(id);
        }
        break;

      case "stop":
        if (industry.status === "active" || industry.status === "deploying") {
          newStatus = "stopped";
          this.addLog(id, "info", "Industry stopped");
          // Clear any deployment timer
          const timer = this.timers.get(id);
          if (timer) {
            clearTimeout(timer);
            this.timers.delete(id);
          }
        }
        break;

      case "restart":
        if (industry.status === "active") {
          newStatus = "deploying";
          this.addLog(id, "info", "Restarting industry...");
          this.simulateDeployment(id);
        }
        break;

      case "deploy":
        newStatus = "deploying";
        this.addLog(id, "info", "Deploying latest changes...");
        this.simulateDeployment(id, true);
        break;
    }

    const updated: Industry = {
      ...industry,
      status: newStatus,
      updatedAt: now,
      lastActivity: now,
    };

    this.industries.set(id, updated);
    return updated;
  }

  // -----------------------------------------------------------------------------
  // Logs
  // -----------------------------------------------------------------------------

  getLogs(id: string, limit = 100): IndustryLogs | undefined {
    const industry = this.industries.get(id);
    if (!industry) return undefined;

    const logs = this.logs.get(id) || [];
    return {
      industryId: id,
      logs: logs.slice(-limit),
    };
  }

  addLog(id: string, level: IndustryLogs["logs"][0]["level"], message: string) {
    const logs = this.logs.get(id) || [];
    logs.push({
      timestamp: new Date().toISOString(),
      level,
      message,
    });
    // Keep only last 1000 logs
    if (logs.length > 1000) {
      logs.splice(0, logs.length - 1000);
    }
    this.logs.set(id, logs);
  }

  // -----------------------------------------------------------------------------
  // Simulation Helpers
  // -----------------------------------------------------------------------------

  private simulateDeployment(id: string, isRedeploy = false) {
    // Clear any existing timer
    const existingTimer = this.timers.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }

    // Simulate deployment taking 2-4 seconds
    const deployTime = 2000 + Math.random() * 2000;

    const timer = setTimeout(() => {
      const industry = this.industries.get(id);
      if (!industry || industry.status !== "deploying") return;

      // 95% success rate
      const success = Math.random() > 0.05;

      const updated: Industry = {
        ...industry,
        status: success ? "active" : "error",
        updatedAt: new Date().toISOString(),
        lastActivity: new Date().toISOString(),
        uptime: success ? 0 : undefined,
      };

      this.industries.set(id, updated);

      if (success) {
        this.addLog(id, "info", `Industry ${isRedeploy ? "redeployed" : "deployed"} successfully`);
        this.addLog(id, "info", `Listening on port ${industry.config?.port || 3000}`);
      } else {
        this.addLog(id, "error", "Deployment failed: health check timeout");
      }

      this.timers.delete(id);
    }, deployTime);

    this.timers.set(id, timer);
  }

  // Simulate activity updates
  updateMetrics() {
    this.industries.forEach((industry, id) => {
      if (industry.status === "active") {
        const updated: Industry = {
          ...industry,
          uptime: (industry.uptime || 0) + 60,
          requestCount: (industry.requestCount || 0) + Math.floor(Math.random() * 10),
          errorCount: (industry.errorCount || 0) + (Math.random() > 0.95 ? 1 : 0),
          lastActivity: new Date().toISOString(),
        };
        this.industries.set(id, updated);
      }
    });
  }
}

// Singleton instance
export const industryStore = new IndustryStore();

// Update metrics every minute - track interval to prevent duplicates on HMR
let metricsIntervalId: NodeJS.Timeout | null = null;

function startMetricsUpdater() {
  // Clear any existing interval (handles HMR)
  if (metricsIntervalId) {
    clearInterval(metricsIntervalId);
  }
  metricsIntervalId = setInterval(() => {
    industryStore.updateMetrics();
  }, 60000);
}

startMetricsUpdater();
