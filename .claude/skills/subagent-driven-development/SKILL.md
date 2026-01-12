---
name: subagent-driven-development
description: |
  Two-stage development workflow using fast iteration + thorough review.
  Inspired by obra/superpowers subagent-driven-development skill.
  
  Stage 1 (FAST): Quick iteration with haiku/fast model
  - Rapid prototyping
  - Multiple attempts allowed
  - Focus on functional correctness
  
  Stage 2 (THOROUGH): Careful review with opus/strong model
  - Code quality review
  - Edge case analysis
  - Security and performance considerations
  
  This maps to Cyntra's Speculate+Vote pattern but formalized as stages.
  
  Use when working on development tasks.
metadata:
  version: "1.0.0"
  category: "development"
  priority: "high"
---

# Subagent Driven Development

Two-stage development workflow using fast iteration + thorough review.

## Inputs

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `task_description` | string | Yes | - | What needs to be implemented |
| `acceptance_criteria` | array | No | - | Criteria that must be met |
| `files_to_modify` | array | No | - | Target files for changes |
| `disclosure_level` | integer | No | 1 | Disclosure level (1-3). Higher = more iterations. Default: 1 |
| `context_from_memory` | object | No | - | Relevant patterns from memory bridge (auto-injected) |

## Outputs

| Field | Type | Description |
|-------|------|-------------|
| `fast_stage_log` | array | Log of fast iteration attempts |
| `selected_candidate` | object | The candidate selected for review |
| `review_findings` | object | Findings from thorough review stage |
| `final_patch` | object | The final approved patch |
| `review_score` | number | Quality score from review (0-100) |
| `improvement_suggestions` | array | Suggestions for future iterations |

## Usage

```bash
python scripts/main.py [arguments]
```

## Examples

### Simple function addition (level 1)

**Inputs:**
```yaml
acceptance_criteria:
- Returns true for valid emails
- Returns false for invalid emails
disclosure_level: 1
task_description: Add a helper function to validate email format
```

**Outputs:**
```yaml
fast_stage_log:
- attempt: 1
  status: success
  tests_passed: true
review_findings:
  issues_found: []
  quality_score: 85
  verdict: approve
review_score: 85
selected_candidate:
  code: 'def validate_email(email: str) -> bool: ...'
  file: src/utils/validation.py
```

### Complex feature (level 2, needs iteration)

**Inputs:**
```yaml
acceptance_criteria:
- Retries up to 3 times
- Exponential backoff with jitter
- Respects max_delay limit
disclosure_level: 2
task_description: Implement retry logic with exponential backoff
```

**Outputs:**
```yaml
fast_stage_log:
- attempt: 1
  reason: Missing jitter implementation
  status: failed
- attempt: 2
  status: success
  tests_passed: true
review_findings:
  improvements_applied:
  - Added optional max_retries parameter
  issues_found:
  - Consider making retry count configurable
  quality_score: 90
  verdict: approve
review_score: 90
```

---

*Generated from [`skills/development/subagent-driven-development.yaml`](../../skills/development/subagent-driven-development.yaml)*
