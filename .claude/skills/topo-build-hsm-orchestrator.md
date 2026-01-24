---
name: topo-build-hsm-orchestrator
description: Build a hierarchical state machine (HSM) orchestration system that:
- Represents task/phase/cycle execution as explicit state machines
- Enables learnable transition policies
- Integrates with dynamics layer for V(state) and transition probabilities
- Provides visualization and verification of execution flows

triggers:
  - "/topo-build-hsm-orchestrator"
  - "state machine"
  - "orchestration system"
  - "build hsm"
  - "hierarchical state"
generated_from: build-hsm-orchestrator
<<<<<<< HEAD
<<<<<<< HEAD
<<<<<<< HEAD
generated_at: 2026-01-24T07:10:52.974286+00:00
=======
generated_at: 2026-01-24T07:14:39.965805+00:00
>>>>>>> wc/baia-phase1/20260124T071343Z
=======
generated_at: 2026-01-24T07:11:22.297383+00:00
>>>>>>> wc/baia-phase2/20260124T071052Z
=======
generated_at: 2026-01-24T07:17:01.770850+00:00
>>>>>>> wc/baia-phase4/20260124T071606Z
---

# build-hsm-orchestrator

Build a hierarchical state machine (HSM) orchestration system that:
- Represents task/phase/cycle execution as explicit state machines
- Enables learnable transition policies
- Integrates with dynamics layer for V(state) and transition probabilities
- Provides visualization and verification of execution flows


## Phases

### Phase 1: architecture_design

- **Role:** architect
- **Parallelism:** 3

### Phase 2: schema_definition

- **Role:** engineer
- **Parallelism:** 2

### Phase 3: engine_implementation

- **Role:** engineer
- **Parallelism:** 3

### Phase 4: policy_integration

- **Role:** engineer
- **Parallelism:** 2

### Phase 5: dynamics_integration

- **Role:** engineer
- **Parallelism:** 2

### Phase 6: orchestrator_refactor

- **Role:** engineer
- **Parallelism:** 1

## Usage

Invoke with: `/build-hsm-orchestrator <task description>`

The topology will be instantiated with your task description
and executed phase by phase.
