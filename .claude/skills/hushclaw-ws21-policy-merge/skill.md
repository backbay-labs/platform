---
name: hushclaw-ws21-policy-merge
description: Implement policy inheritance with extends field for composable policies
---

# WS21: Policy Merging

Implement policy inheritance with `extends` field for composable policies.

## Priority: P2 (Nice-to-Have)

## Working Directory
`/Users/connor/Medica/hushclaw`

## Branch
`hushclaw/ws21-policy-merge`

## Context

Currently, policies are monolithic YAML files. Users cannot:
- Extend a base policy with overrides
- Compose policies from multiple sources
- Share common rules across projects

This workstream adds policy merging via an `extends` field.

## Deliverables

### 1. Extended Policy Format

```yaml
# my-policy.yaml
extends: strict  # Built-in ruleset name OR path to YAML file

# Overrides and additions
guards:
  forbidden_paths:
    # Merge with base forbidden_paths
    additional_patterns:
      - "/custom/blocked/**"

    # Remove from base
    remove_patterns:
      - "/tmp/**"  # Allow /tmp in this policy

  egress_allowlist:
    # Add to base allowlist
    additional_hosts:
      - "internal.company.com"
```

### 2. Policy Struct Changes

```rust
// crates/hushclaw/src/policy.rs

#[derive(Debug, Clone, Deserialize)]
pub struct Policy {
    pub version: String,
    pub name: String,

    /// Base policy to extend (ruleset name or file path)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub extends: Option<String>,

    pub guards: GuardConfig,

    /// Merge strategy for guards
    #[serde(default)]
    pub merge_strategy: MergeStrategy,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub enum MergeStrategy {
    /// Replace base entirely (default for backward compat)
    #[default]
    Replace,
    /// Merge with base, additions take precedence
    Merge,
    /// Deep merge (arrays concatenated, objects merged)
    DeepMerge,
}
```

### 3. Policy Loading Changes

```rust
impl Policy {
    pub fn from_yaml_file_with_extends(path: &str) -> Result<Self> {
        let content = std::fs::read_to_string(path)?;
        let mut policy: Policy = serde_yaml::from_str(&content)?;

        if let Some(extends) = &policy.extends {
            let base = Self::resolve_base(extends)?;
            policy = Self::merge(base, policy)?;
        }

        Ok(policy)
    }

    fn resolve_base(extends: &str) -> Result<Policy> {
        // Try as ruleset name first
        if let Some(ruleset) = RuleSet::by_name(extends) {
            return Ok(ruleset.policy.clone());
        }

        // Try as file path
        if std::path::Path::new(extends).exists() {
            return Self::from_yaml_file_with_extends(extends);
        }

        Err(anyhow::anyhow!("Unknown base policy: {}", extends))
    }

    fn merge(base: Policy, override_policy: Policy) -> Result<Policy> {
        // Merge guards based on strategy
        let guards = match override_policy.merge_strategy {
            MergeStrategy::Replace => override_policy.guards,
            MergeStrategy::Merge => Self::merge_guards(base.guards, override_policy.guards),
            MergeStrategy::DeepMerge => Self::deep_merge_guards(base.guards, override_policy.guards),
        };

        Ok(Policy {
            version: override_policy.version,
            name: override_policy.name,
            extends: None,  // Resolved, no longer needed
            guards,
            merge_strategy: MergeStrategy::Replace,
        })
    }
}
```

### 4. Guard Config Merging

```rust
#[derive(Debug, Clone, Default, Deserialize)]
pub struct ForbiddenPathsConfig {
    pub patterns: Vec<String>,

    /// Patterns to add when merging
    #[serde(default)]
    pub additional_patterns: Vec<String>,

    /// Patterns to remove from base
    #[serde(default)]
    pub remove_patterns: Vec<String>,
}

impl ForbiddenPathsConfig {
    pub fn merge_with(mut self, base: Self) -> Self {
        // Start with base patterns
        let mut patterns: HashSet<_> = base.patterns.into_iter().collect();

        // Add new patterns
        patterns.extend(self.patterns);
        patterns.extend(self.additional_patterns);

        // Remove excluded patterns
        for pattern in &self.remove_patterns {
            patterns.remove(pattern);
        }

        self.patterns = patterns.into_iter().collect();
        self.additional_patterns.clear();
        self.remove_patterns.clear();
        self
    }
}
```

### 5. CLI Support

```rust
// hush policy validate --resolve
PolicyCommands::Validate { file, resolve } => {
    let policy = if resolve {
        Policy::from_yaml_file_with_extends(&file)?
    } else {
        Policy::from_yaml_file(&file)?
    };

    if resolve && policy.extends.is_some() {
        println!("Resolved policy (extends: {}):", policy.extends.as_ref().unwrap());
    }
    // ...
}

// hush policy show --merged
PolicyCommands::Show { ruleset, merged } => {
    // If merged, apply any default overrides
}
```

### 6. Examples

Create example policies in `examples/policies/`:

```yaml
# examples/policies/extend-strict.yaml
extends: strict
name: "Extended Strict"
version: "1.0.0"

merge_strategy: deep_merge

guards:
  egress_allowlist:
    additional_hosts:
      - "custom-api.example.com"
```

```yaml
# examples/policies/project-base.yaml
name: "Project Base"
version: "1.0.0"

guards:
  forbidden_paths:
    patterns:
      - "/etc/**"
      - "/var/**"
```

```yaml
# examples/policies/project-dev.yaml
extends: ./project-base.yaml
name: "Project Dev"
version: "1.0.0"

merge_strategy: merge

guards:
  forbidden_paths:
    remove_patterns:
      - "/var/**"  # Allow /var in dev
    additional_patterns:
      - "/prod/**"  # But block prod paths
```

### 7. Tests

```rust
#[test]
fn test_policy_extends_builtin() {
    let yaml = r#"
extends: strict
name: "Custom"
version: "1.0.0"
guards:
  egress_allowlist:
    additional_hosts:
      - "custom.example.com"
"#;
    let policy = Policy::from_yaml_with_extends(yaml).unwrap();
    assert!(policy.guards.egress_allowlist.hosts.contains(&"custom.example.com".to_string()));
}

#[test]
fn test_policy_extends_file() {
    // Test extending from file path
}

#[test]
fn test_policy_merge_strategy_replace() {
    // Test MergeStrategy::Replace
}

#[test]
fn test_policy_merge_strategy_deep_merge() {
    // Test MergeStrategy::DeepMerge
}

#[test]
fn test_policy_remove_patterns() {
    // Test remove_patterns functionality
}

#[test]
fn test_policy_circular_extends() {
    // Should error on circular extends
}
```

## Required Workflow

Follow these superpowers skills in order:

1. **`/superpowers:writing-plans`** - Create detailed implementation plan
2. **`/superpowers:subagent-driven-development`** - Execute with fast iteration + review stages
3. **`/superpowers:verification-before-completion`** - Verify extends field works and tests pass

## Acceptance Criteria

- [ ] `extends` field works with built-in ruleset names
- [ ] `extends` field works with file paths
- [ ] `additional_patterns` adds to base
- [ ] `remove_patterns` removes from base
- [ ] `MergeStrategy` controls merge behavior
- [ ] Circular extends detected and rejected
- [ ] `hush policy validate --resolve` shows merged policy
- [ ] 6+ tests pass
- [ ] Documentation updated
- [ ] Example policies created

## Estimated Effort
4-6 hours

## Dependencies
None - can run immediately

## Source References

- `crates/hushclaw/src/policy.rs` (existing policy types)
- `rulesets/` directory (built-in rulesets)
- `docs/src/reference/policy-schema.md` (documentation to update)
