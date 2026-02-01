/**
 * ESLint Plugin: Design Token Enforcement
 *
 * Enforces the use of design tokens instead of hardcoded values in React components.
 * Part of the UI Quality Gate system.
 *
 * Rules:
 * - no-hardcoded-colors: Forbid raw color values, require CSS variables
 * - no-hardcoded-spacing: Forbid raw pixel values in margin/padding contexts
 * - no-hardcoded-typography: Forbid raw font-size values
 */

// Patterns for detecting hardcoded colors
const COLOR_PATTERNS = {
  hex: /#(?:[0-9a-fA-F]{3,4}){1,2}\b/,
  rgb: /\brgba?\s*\([^)]+\)/i,
  hsl: /\bhsla?\s*\([^)]+\)/i,
  oklch: /\boklch\s*\([^)]+\)/i,
  oklab: /\boklab\s*\([^)]+\)/i,
  lch: /\blch\s*\([^)]+\)/i,
  lab: /\blab\s*\([^)]+\)/i,
  named: /\b(red|blue|green|yellow|orange|purple|pink|gray|grey|black|white|cyan|magenta|teal|navy|maroon|olive|lime|aqua|fuchsia|silver)\b/i,
};

// Patterns for detecting hardcoded spacing (px, em, rem values not in var())
const SPACING_PATTERNS = {
  pixels: /(?<!var\([^)]*)\b\d+px\b/,
  ems: /(?<!var\([^)]*)\b\d+(?:\.\d+)?em\b/,
  rems: /(?<!var\([^)]*)\b\d+(?:\.\d+)?rem\b/,
};

// Properties that should use spacing tokens
const SPACING_PROPERTIES = [
  "margin",
  "marginTop",
  "marginRight",
  "marginBottom",
  "marginLeft",
  "padding",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "gap",
  "rowGap",
  "columnGap",
  "top",
  "right",
  "bottom",
  "left",
  "inset",
];

// Properties that should use typography tokens
const TYPOGRAPHY_PROPERTIES = ["fontSize", "lineHeight", "letterSpacing"];

// Allowed CSS variable patterns (these are okay)
const CSS_VAR_PATTERN = /var\s*\(\s*--[\w-]+/;

// Tailwind class patterns that use tokens (allowlist)
const TAILWIND_TOKEN_PATTERNS = [
  /^(text|bg|border|fill|stroke)-(primary|secondary|tertiary|void|abyss|obsidian|slate)/,
  /^(text|bg|border)-(active|success|warning|error|info)/,
  /^(text|bg|border)-(claude|codex|opencode|crush)/,
  /^(m|p|gap|space)-(1|2|3|4|5|6|8|10|12)$/,
  /^text-(xs|sm|base|lg|xl|2xl|3xl)$/,
];

// Check if a string contains hardcoded colors
function containsHardcodedColor(str) {
  if (!str || typeof str !== "string") return false;

  // Allow CSS variables
  if (CSS_VAR_PATTERN.test(str)) return false;

  // Allow 'transparent', 'currentColor', 'inherit'
  if (/^(transparent|currentColor|inherit|initial|unset)$/i.test(str.trim())) {
    return false;
  }

  return Object.values(COLOR_PATTERNS).some((pattern) => pattern.test(str));
}

// Check if a string contains hardcoded spacing
function containsHardcodedSpacing(str) {
  if (!str || typeof str !== "string") return false;

  // Allow CSS variables
  if (CSS_VAR_PATTERN.test(str)) return false;

  // Allow 0, auto, 100%, etc.
  if (/^(0|auto|inherit|initial|unset|none|\d+%)$/i.test(str.trim())) {
    return false;
  }

  return Object.values(SPACING_PATTERNS).some((pattern) => pattern.test(str));
}

// Check if a Tailwind class uses tokens
function isTailwindTokenClass(className) {
  return TAILWIND_TOKEN_PATTERNS.some((pattern) => pattern.test(className));
}

// Create the no-hardcoded-colors rule
const noHardcodedColors = {
  meta: {
    type: "suggestion",
    docs: {
      description: "Disallow hardcoded color values; use design tokens (CSS variables) instead",
      category: "Design System",
      recommended: true,
    },
    messages: {
      hardcodedColor:
        "Hardcoded color '{{value}}' detected. Use a CSS variable from tokens.css instead (e.g., var(--signal-active), var(--text-primary))",
    },
    schema: [],
  },
  create(context) {
    return {
      // Check style prop objects: style={{ color: '#ff0000' }}
      JSXAttribute(node) {
        if (node.name.name !== "style") return;
        if (!node.value || node.value.type !== "JSXExpressionContainer") return;

        const expr = node.value.expression;
        if (expr.type !== "ObjectExpression") return;

        for (const prop of expr.properties) {
          if (prop.type !== "Property") continue;
          if (prop.value.type !== "Literal") continue;

          const propName = prop.key.name || prop.key.value;
          const value = prop.value.value;

          // Check color properties
          if (
            ["color", "backgroundColor", "borderColor", "fill", "stroke"].includes(propName) ||
            propName?.toLowerCase().includes("color")
          ) {
            if (containsHardcodedColor(String(value))) {
              context.report({
                node: prop.value,
                messageId: "hardcodedColor",
                data: { value },
              });
            }
          }
        }
      },

      // Check template literals in className: className={`bg-[#ff0000]`}
      TemplateLiteral(node) {
        for (const quasi of node.quasis) {
          const value = quasi.value.raw;
          // Check for arbitrary Tailwind colors like bg-[#ff0000]
          if (/\[(#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)|oklch\([^)]+\))\]/.test(value)) {
            context.report({
              node: quasi,
              messageId: "hardcodedColor",
              data: { value: value.match(/\[([^\]]+)\]/)?.[1] || value },
            });
          }
        }
      },

      // Check string literals that look like inline styles
      Literal(node) {
        if (typeof node.value !== "string") return;

        // Skip if it's a Tailwind class (check parent context)
        const parent = node.parent;
        if (
          parent?.type === "JSXAttribute" &&
          parent.name?.name === "className"
        ) {
          // Check for arbitrary color values in Tailwind
          const value = node.value;
          if (/\[(#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)|oklch\([^)]+\))\]/.test(value)) {
            context.report({
              node,
              messageId: "hardcodedColor",
              data: { value: value.match(/\[([^\]]+)\]/)?.[1] || value },
            });
          }
        }
      },
    };
  },
};

// Create the no-hardcoded-spacing rule
const noHardcodedSpacing = {
  meta: {
    type: "suggestion",
    docs: {
      description: "Disallow hardcoded spacing values; use design tokens instead",
      category: "Design System",
      recommended: true,
    },
    messages: {
      hardcodedSpacing:
        "Hardcoded spacing '{{value}}' in '{{property}}'. Use a CSS variable (e.g., var(--space-4)) or Tailwind spacing class instead",
    },
    schema: [],
  },
  create(context) {
    return {
      JSXAttribute(node) {
        if (node.name.name !== "style") return;
        if (!node.value || node.value.type !== "JSXExpressionContainer") return;

        const expr = node.value.expression;
        if (expr.type !== "ObjectExpression") return;

        for (const prop of expr.properties) {
          if (prop.type !== "Property") continue;
          if (prop.value.type !== "Literal") continue;

          const propName = prop.key.name || prop.key.value;
          const value = prop.value.value;

          if (SPACING_PROPERTIES.includes(propName)) {
            if (containsHardcodedSpacing(String(value))) {
              context.report({
                node: prop.value,
                messageId: "hardcodedSpacing",
                data: { value, property: propName },
              });
            }
          }
        }
      },
    };
  },
};

// Create the no-hardcoded-typography rule
const noHardcodedTypography = {
  meta: {
    type: "suggestion",
    docs: {
      description: "Disallow hardcoded typography values; use design tokens instead",
      category: "Design System",
      recommended: true,
    },
    messages: {
      hardcodedTypography:
        "Hardcoded typography value '{{value}}' in '{{property}}'. Use a CSS variable (e.g., var(--text-base)) instead",
    },
    schema: [],
  },
  create(context) {
    return {
      JSXAttribute(node) {
        if (node.name.name !== "style") return;
        if (!node.value || node.value.type !== "JSXExpressionContainer") return;

        const expr = node.value.expression;
        if (expr.type !== "ObjectExpression") return;

        for (const prop of expr.properties) {
          if (prop.type !== "Property") continue;
          if (prop.value.type !== "Literal") continue;

          const propName = prop.key.name || prop.key.value;
          const value = prop.value.value;

          if (TYPOGRAPHY_PROPERTIES.includes(propName)) {
            if (containsHardcodedSpacing(String(value))) {
              context.report({
                node: prop.value,
                messageId: "hardcodedTypography",
                data: { value, property: propName },
              });
            }
          }
        }
      },
    };
  },
};

// Export the plugin
export default {
  meta: {
    name: "design-tokens",
    version: "1.0.0",
  },
  rules: {
    "no-hardcoded-colors": noHardcodedColors,
    "no-hardcoded-spacing": noHardcodedSpacing,
    "no-hardcoded-typography": noHardcodedTypography,
  },
  configs: {
    recommended: {
      plugins: ["design-tokens"],
      rules: {
        "design-tokens/no-hardcoded-colors": "warn",
        "design-tokens/no-hardcoded-spacing": "warn",
        "design-tokens/no-hardcoded-typography": "warn",
      },
    },
    strict: {
      plugins: ["design-tokens"],
      rules: {
        "design-tokens/no-hardcoded-colors": "error",
        "design-tokens/no-hardcoded-spacing": "error",
        "design-tokens/no-hardcoded-typography": "error",
      },
    },
  },
};
