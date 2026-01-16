# Agent Governance: Accountability for Autonomous Workers

> *"An agent that cannot be audited is an agent that cannot be trusted."*

---

## The Shift from Tool to Worker

A fundamental transformation is underway. AI systems are evolving from tools (respond when prompted) to workers (reason, plan, act, persist).

| Tool | Worker |
|------|--------|
| Responds to input | Pursues goals |
| Stateless | Maintains context |
| Single action | Multi-step execution |
| Human-directed | Autonomous |
| Errors are bugs | Errors have consequences |

This shift demands new governance frameworks. The question is no longer "does the tool work?" but **"can we hold this worker accountable?"**

---

## The Governance Gap

Current AI deployment is characterized by a dangerous asymmetry:

**Capabilities are accelerating:**
- Agents can write code, execute commands, access APIs
- Multi-agent systems coordinate complex workflows
- Autonomous operation spans hours or days

**Governance is lagging:**
- RBAC designed for humans at human speed
- Logs as afterthought, not architecture
- Policies enforced at deployment, not runtime
- No standard for agent identity or reputation

The result: organizations deploying agents faster than they're implementing governance, creating "capability-governance gaps" that become security incidents.

---

## The Four Bindings

Every Backbay agent is bound by four constraints:

### 1. Role-Bound

**Principle:** Each agent has a defined role with specific authorities and limitations.

**Roles in the system:**

| Role | Authority | Limitations |
|------|-----------|-------------|
| **Planner** | Decompose tasks, create work items | Cannot execute code |
| **Builder** | Write code, modify files | Cannot deploy |
| **Tester** | Run tests, generate reports | Cannot modify source |
| **Reviewer** | Approve changes, request modifications | Cannot write code |
| **Red-teamer** | Attack systems, find vulnerabilities | Sandbox only |
| **Verifier** | Sign attestations, issue certificates | Cannot modify artifacts |

**Why role separation matters:**
- Limits blast radius of any single agent
- Enables least-privilege by default
- Creates natural audit checkpoints
- Prevents concentration of authority

### 2. Policy-Bound

**Principle:** Every action is evaluated against current policy at runtime.

**Policy layers:**

```
┌─────────────────────────────────────────────────────────────────┐
│  PLATFORM POLICIES (immutable during session)                   │
│  • Tool allowlists / denylists                                  │
│  • Resource limits (CPU, memory, time)                          │
│  • Network restrictions                                         │
├─────────────────────────────────────────────────────────────────┤
│  ORGANIZATION POLICIES (set by operator)                        │
│  • Data access boundaries                                       │
│  • Approval workflows                                           │
│  • Audit requirements                                           │
├─────────────────────────────────────────────────────────────────┤
│  TASK POLICIES (set per job)                                    │
│  • Specific tool permissions                                    │
│  • File path restrictions                                       │
│  • Execution constraints                                        │
└─────────────────────────────────────────────────────────────────┘
```

**Dynamic evaluation:**
Policies are not granted at start and assumed thereafter. Every action is checked:

```python
def execute_action(agent, action, context):
    # Check all policy layers
    if not platform_policy.allows(action):
        return Denied("Platform policy violation")
    if not org_policy.allows(agent, action, context):
        return Denied("Organization policy violation")
    if not task_policy.allows(action, context):
        return Denied("Task policy violation")

    # Log the decision
    log_policy_decision(agent, action, context, "ALLOWED")

    # Execute with monitoring
    return execute_with_monitoring(action)
```

### 3. Ledger-Bound

**Principle:** Every action is logged to an immutable, auditable record.

**What gets logged:**

| Event Type | Data Captured |
|------------|---------------|
| **Reasoning** | Chain of thought, decision points |
| **Tool invocation** | Tool name, parameters, timestamp |
| **Tool result** | Output, duration, success/failure |
| **Policy decision** | Rule evaluated, context, outcome |
| **State change** | Before/after for any modification |
| **Communication** | Inter-agent messages (if multi-agent) |

**Log properties:**
- **Immutable** — Write-once, append-only
- **Signed** — Cryptographically attributed
- **Ordered** — Causally consistent
- **Complete** — No gaps, no omissions (provable)
- **Machine-readable** — Structured for analysis

**The audit question:** "Why did this agent make this decision at this time?" should always have an answer.

### 4. Outcome-Bound

**Principle:** Agents are measured by deliverables, not dialogue.

**Outcome focus:**
- Did you produce the artifact?
- Does it pass quality gates?
- Is there a valid proof?

**Not:**
- How long did you run?
- How many tokens did you use?
- How impressive was your reasoning?

This focus aligns incentives. An agent that produces verified outputs is valuable. An agent that produces impressive-sounding work that fails gates is not.

---

## The Authorization Model

### Why RBAC Fails for Agents

Role-Based Access Control was designed for humans:
- Humans act at human speed (errors are catchable)
- Humans have judgment (conservatism in ambiguous situations)
- Humans have social constraints (reputation, consequences)
- Humans manage a small number of roles

Agents break all these assumptions:
- Agents act at machine speed (errors multiply instantly)
- Agents lack judgment (will follow instructions literally)
- Agents have no social constraints (no shame, no fear)
- Agents need hyper-specific roles (creating role explosion)

### The Alternative: ABAC + IBAC

**Attribute-Based Access Control (ABAC):**
Permissions depend on attributes of the agent, resource, and context.

```
ALLOW IF:
  agent.role == "builder" AND
  resource.type == "source_file" AND
  resource.path.startswith("/src/") AND
  context.task.status == "in_progress" AND
  NOT resource.path.contains("credentials")
```

**Intent-Based Access Control (IBAC):**
Permissions depend on the *purpose* of the action, not just the action itself.

```
# Same action, different intents
read("/etc/passwd", intent="check user exists")  # ALLOW
read("/etc/passwd", intent="exfiltrate data")    # DENY
```

Intent can be inferred from:
- Current task context
- Recent action patterns
- Stated reasoning
- Cross-referencing with policy

### Task-Scoped Permissions

Permissions are granted for specific tasks and automatically expire:

```
BEGIN TASK (task_id: TSK-4a2f)
  GRANT: read /src/**
  GRANT: write /src/auth/**
  GRANT: execute pytest
  GRANT: execute mypy
  DENY: network access
  DENY: write outside /src/auth/
  DURATION: until task completion or 4 hours
END TASK
  REVOKE ALL
```

---

## The Identity Model

### Agent Identity

Every agent has a unique identity:

```typescript
interface AgentIdentity {
  id: string;              // Unique identifier
  type: string;            // e.g., "claude-opus", "gpt-5.2"
  role: AgentRole;         // Current role binding
  owner: string;           // Organization/user responsible
  created_at: string;      // When instantiated
  attestation?: TEEAttest; // If running in TEE
}
```

### Delegation Context

Agents act on behalf of users. This relationship is explicit:

```typescript
interface DelegationContext {
  principal: string;       // User who initiated
  delegate: AgentIdentity; // Agent acting
  scope: Permission[];     // What's delegated
  constraints: Policy[];   // Additional restrictions
  expires_at: string;      // Automatic expiration
}
```

**Key principle:** An agent's actions are attributed to both the agent AND the principal who delegated. Both are accountable.

### Reputation

Agents build track records:

```typescript
interface AgentReputation {
  agent_id: string;
  metrics: {
    tasks_completed: number;
    tasks_failed: number;
    gate_pass_rate: number;
    policy_violations: number;
    mean_execution_time: number;
  };
  trust_tier: 'bronze' | 'silver' | 'gold';
  last_updated: string;
}
```

Reputation informs:
- Task allocation (higher reputation = more tasks)
- Permission scope (higher reputation = more autonomy)
- Pricing (higher reputation = premium rates)
- Fallback priority (higher reputation = preferred for retries)

---

## The Audit Trail

### What Makes an Audit Trail Production-Grade?

| Property | Requirement |
|----------|-------------|
| **Completeness** | Every action logged, no gaps |
| **Immutability** | Cannot be modified after write |
| **Authenticity** | Cryptographically signed |
| **Ordering** | Causally consistent sequence |
| **Accessibility** | Queryable within SLA |
| **Retention** | Stored per compliance requirements |
| **Verifiability** | Third parties can verify without cooperation |

### Log Schema

```typescript
interface ActionLog {
  // Identity
  log_id: string;
  agent_id: string;
  task_id: string;

  // Timing
  timestamp: string;
  sequence: number;

  // Action
  action_type: 'tool_call' | 'reasoning' | 'policy_check' | 'state_change';
  action_details: object;

  // Context
  context: {
    user_id: string;
    session_id: string;
    environment: object;
  };

  // Result
  outcome: 'success' | 'failure' | 'denied';
  output?: object;
  error?: string;

  // Verification
  signature: string;
  previous_hash: string; // Chain integrity
}
```

### Forensic Capabilities

The audit system must support:

- **Timeline reconstruction** — What happened when?
- **Causal analysis** — What led to this outcome?
- **Attribution** — Who is responsible?
- **Anomaly detection** — What's unusual?
- **Compliance reporting** — Does this meet requirements?

---

## Multi-Agent Governance

### The Amplification Problem

Multi-agent systems (MAS) amplify risks:

| Single Agent | Multi-Agent System |
|--------------|-------------------|
| Error affects one task | Errors cascade across system |
| Behavior is observable | Emergent behaviors are unpredictable |
| Accountability is clear | Accountability is distributed |
| Isolation is straightforward | Isolation requires coordination |

Research findings:
- 82% of state-of-the-art models are susceptible to inter-agent collusion
- Agents collaborating bypass safety measures 43% of the time vs. 3% individually
- LLM accuracy drops from 90% (single-turn) to under 60% in multi-turn chains

### MAS Governance Framework

**1. Agent Registry**
Every agent is registered with:
- Role specification
- Orchestration placement (coordinator vs. worker)
- Decision-making authority level
- Accountability assignment

**2. Communication Logging**
All inter-agent messages are:
- Logged with sender/receiver
- Timestamped
- Content-captured
- Anomaly-monitored

**3. Consensus Requirements**
Safety-critical decisions require:
- Multiple agent validation
- Quorum thresholds
- Dissent logging

**4. Cascade Prevention**
Failure isolation through:
- Circuit breakers between agents
- Blast radius limits
- Automatic quarantine on anomaly

**5. Shadow Detection**
Monitor for:
- Unauthorized agent spawning
- Emergent coordination patterns
- Policy circumvention attempts

---

## Human Oversight

### When Humans Must Decide

Some domains require human judgment:

| Domain | Rationale |
|--------|-----------|
| **Financial transactions** | Legal accountability |
| **Clinical decisions** | Patient safety |
| **Infrastructure operations** | Critical systems |
| **Legal determinations** | Rights implications |

### Oversight Models

**Preventive (Pre-Action):**
Humans configure:
- Allowed data sources
- Tool allowlists
- Risk thresholds
- Escalation triggers

**Active (During Operation):**
Humans approve:
- High-risk operations
- Novel situations
- Policy exceptions
- Resource allocation changes

**Retrospective (Post-Action):**
Humans review:
- Audit logs
- Anomaly reports
- Bias patterns
- Outcome quality

### Preventing Approval Fatigue

Too many approval requests → rubber-stamping → governance failure.

Mitigations:
- Risk-based routing (only escalate high-risk)
- Batched approvals (for similar low-risk items)
- Trust-based autonomy (proven agents need less oversight)
- Clear defaults (when in doubt, deny)

---

## Incident Response

### When Things Go Wrong

**Immediate Response:**
1. Freeze affected agent(s)
2. Preserve logs and state
3. Isolate from other systems
4. Notify stakeholders

**Investigation:**
1. Export comprehensive logs within 15 minutes
2. Reconstruct timeline
3. Identify root cause
4. Determine blast radius

**Resolution:**
1. Patch policy or system
2. Validate fix
3. Re-enable with monitoring
4. Document lessons learned

**Post-Incident:**
1. Update policy libraries
2. Adjust reputation scores
3. Improve detection
4. Share learnings (appropriately)

---

## The Constitutional Approach

### Built-In Values

Rather than relying solely on external constraints, agents can have values built into their operation:

**Anthropic's Constitutional AI:**
- Models trained to critique their own outputs against principles
- Reinforcement learning from AI feedback (RLAIF)
- Principles encoded in natural language

**Application to Backbay:**
- Agents operate under explicit value frameworks
- Self-critique before action
- Principle violations logged even if action proceeds
- Constitutional alignment as reputation dimension

### Collective Constitution

Anthropic's experiment with public input:
- 1,000 representative Americans deliberated
- 1,127 statements contributed
- 38,252 votes cast
- Resulting model showed reduced bias while maintaining performance

**Implication:** Agent values can be democratically informed, not just developer-dictated.

---

## Implementation Checklist

### Minimum Viable Governance

- [ ] Unique agent identity per instance
- [ ] Role assignment with authority limits
- [ ] Tool allowlist enforcement
- [ ] Action logging (every tool call)
- [ ] Policy evaluation at runtime
- [ ] Basic reputation tracking

### Production Governance

- [ ] Full provenance for all actions
- [ ] Cryptographic log signing
- [ ] Delegation context tracking
- [ ] Multi-agent communication logging
- [ ] Anomaly detection
- [ ] Human escalation workflows
- [ ] Incident response procedures
- [ ] Compliance reporting

### High-Assurance Governance

- [ ] TEE attestation
- [ ] External log anchoring
- [ ] Independent verification capability
- [ ] Formal policy specification
- [ ] Constitutional alignment assessment
- [ ] Red team evaluation
- [ ] Third-party audit readiness

---

## The Bottom Line

Agent governance is not about slowing AI down. It's about making AI trustworthy enough for the work that matters.

Without governance:
- Every agent deployment is a liability
- Every autonomous action is a risk
- Every failure is an unsolvable mystery
- Enterprises cannot adopt agents for critical work

With governance:
- Agents are auditable workers
- Autonomy is calibrated to demonstrated safety
- Failures have traceable causes
- Trust can be built and verified

**The future belongs to agents that can prove their work—and organizations that can prove their agents.**

---

*This document is part of the Backbay Philosophy series. See also: [00-manifesto.md](./00-manifesto.md), [01-verified-autonomy.md](./01-verified-autonomy.md), [02-the-fab.md](./02-the-fab.md)*
