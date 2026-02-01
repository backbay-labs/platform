/**
 * Plugin Output Validation
 *
 * Schema validation for lens plugin outputs.
 * Validates node IDs exist in the graph, sanitizes strings, and enforces constraints.
 *
 * Validation rules:
 * 1. overlays[].nodeId must exist in the input graph's node IDs
 * 2. overlays[].color must be valid CSS color (hex, rgb, rgba, hsl, named)
 * 3. overlays[].label max 100 chars, no HTML tags
 * 4. overlays[].annotation max 10 chars (single symbol/emoji expected)
 * 5. overlays[].opacity must be 0-1 if present
 * 6. suggestions[].nodeId must exist in graph
 * 7. suggestions[].reason max 200 chars, no HTML
 * 8. softActions[].type must be 'proposeLink' or 'proposeSplit'
 * 9. softActions[].targetId must exist in graph
 * 10. softActions[].reason max 200 chars, no HTML
 */

import type {
  LensPluginOutput,
  LensOverlay,
  LensSuggestion,
  LensSoftAction,
} from '../../types/primitives';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

/** Result of validating plugin output */
export interface ValidationResult {
  valid: boolean;
  errors: string[];
  sanitized: LensPluginOutput;
}

/** Internal validation result for single items */
interface ItemValidationResult<T> {
  valid: boolean;
  errors: string[];
  sanitized?: T;
}

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

/** Max length for overlay labels */
const MAX_LABEL_LENGTH = 100;

/** Max length for annotations (single symbol/emoji expected) */
const MAX_ANNOTATION_LENGTH = 10;

/** Max length for reason strings */
const MAX_REASON_LENGTH = 200;

/**
 * CSS color validation regex
 * Matches:
 * - Hex: #fff, #ffffff, #ffffffff
 * - RGB/RGBA: rgb(...), rgba(...)
 * - HSL/HSLA: hsl(...), hsla(...)
 * - Named colors: red, blue, transparent, etc.
 */
export const CSS_COLOR_REGEX =
  /^(#[0-9a-fA-F]{3,8}|rgb\([^)]+\)|rgba\([^)]+\)|hsl\([^)]+\)|hsla\([^)]+\)|[a-z]+)$/i;

/** HTML tag pattern for detection */
const HTML_TAG_REGEX = /<\/?[a-z][\s\S]*?>/gi;

// -----------------------------------------------------------------------------
// Validation Helpers
// -----------------------------------------------------------------------------

/**
 * Check if a string is a valid CSS color.
 */
export function isValidCSSColor(color: string): boolean {
  if (typeof color !== 'string' || !color.trim()) {
    return false;
  }
  return CSS_COLOR_REGEX.test(color.trim());
}

/**
 * Sanitize a string by removing HTML tags and truncating to max length.
 */
function sanitizeString(str: string, maxLength: number): string {
  if (typeof str !== 'string') {
    return '';
  }
  // Remove HTML tags
  const noHtml = str.replace(HTML_TAG_REGEX, '');
  // Truncate to max length
  return noHtml.slice(0, maxLength);
}

/**
 * Check if a string contains HTML tags.
 */
function containsHtml(str: string): boolean {
  if (typeof str !== 'string') {
    return false;
  }
  // Reset lastIndex since we use global flag
  HTML_TAG_REGEX.lastIndex = 0;
  return HTML_TAG_REGEX.test(str);
}

// -----------------------------------------------------------------------------
// Item Validators
// -----------------------------------------------------------------------------

/**
 * Validate and sanitize an overlay object.
 */
function validateOverlay(
  overlay: unknown,
  nodeIds: Set<string>
): ItemValidationResult<LensOverlay> {
  const errors: string[] = [];

  // Must be an object
  if (!overlay || typeof overlay !== 'object') {
    return { valid: false, errors: ['Overlay must be an object'] };
  }

  const raw = overlay as Record<string, unknown>;

  // Rule 1: nodeId must exist in graph
  if (typeof raw.nodeId !== 'string' || !raw.nodeId) {
    return { valid: false, errors: ['Overlay.nodeId is required'] };
  }
  if (!nodeIds.has(raw.nodeId)) {
    return {
      valid: false,
      errors: [`Overlay.nodeId "${raw.nodeId}" does not exist in graph`],
    };
  }

  const sanitized: LensOverlay = { nodeId: raw.nodeId };

  // Rule 2: color must be valid CSS color if present
  if (raw.color !== undefined) {
    if (typeof raw.color !== 'string') {
      errors.push('Overlay.color must be a string');
    } else if (!isValidCSSColor(raw.color)) {
      errors.push(`Overlay.color "${raw.color}" is not a valid CSS color`);
    } else {
      sanitized.color = raw.color;
    }
  }

  // Rule 5: opacity must be 0-1 if present
  if (raw.opacity !== undefined) {
    if (typeof raw.opacity !== 'number') {
      errors.push('Overlay.opacity must be a number');
    } else if (raw.opacity < 0 || raw.opacity > 1) {
      errors.push(`Overlay.opacity must be between 0 and 1, got ${raw.opacity}`);
    } else {
      sanitized.opacity = raw.opacity;
    }
  }

  // Rule 3: label max 100 chars, no HTML
  if (raw.label !== undefined) {
    if (typeof raw.label !== 'string') {
      errors.push('Overlay.label must be a string');
    } else {
      if (containsHtml(raw.label)) {
        errors.push('Overlay.label contains HTML tags (removed)');
      }
      if (raw.label.length > MAX_LABEL_LENGTH) {
        errors.push(
          `Overlay.label exceeds ${MAX_LABEL_LENGTH} chars (truncated)`
        );
      }
      sanitized.label = sanitizeString(raw.label, MAX_LABEL_LENGTH);
    }
  }

  // Rule 4: annotation max 10 chars, no HTML
  if (raw.annotation !== undefined) {
    if (typeof raw.annotation !== 'string') {
      errors.push('Overlay.annotation must be a string');
    } else {
      if (containsHtml(raw.annotation)) {
        errors.push('Overlay.annotation contains HTML tags (removed)');
      }
      if (raw.annotation.length > MAX_ANNOTATION_LENGTH) {
        errors.push(
          `Overlay.annotation exceeds ${MAX_ANNOTATION_LENGTH} chars (truncated)`
        );
      }
      sanitized.annotation = sanitizeString(raw.annotation, MAX_ANNOTATION_LENGTH);
    }
  }

  return { valid: errors.length === 0, errors, sanitized };
}

/**
 * Validate and sanitize a suggestion object.
 */
function validateSuggestion(
  suggestion: unknown,
  nodeIds: Set<string>
): ItemValidationResult<LensSuggestion> {
  const errors: string[] = [];

  // Must be an object
  if (!suggestion || typeof suggestion !== 'object') {
    return { valid: false, errors: ['Suggestion must be an object'] };
  }

  const raw = suggestion as Record<string, unknown>;

  // Rule 6: nodeId must exist in graph
  if (typeof raw.nodeId !== 'string' || !raw.nodeId) {
    return { valid: false, errors: ['Suggestion.nodeId is required'] };
  }
  if (!nodeIds.has(raw.nodeId)) {
    return {
      valid: false,
      errors: [`Suggestion.nodeId "${raw.nodeId}" does not exist in graph`],
    };
  }

  // Rule 7: reason is required, max 200 chars, no HTML
  if (typeof raw.reason !== 'string') {
    return { valid: false, errors: ['Suggestion.reason is required'] };
  }

  if (containsHtml(raw.reason)) {
    errors.push('Suggestion.reason contains HTML tags (removed)');
  }
  if (raw.reason.length > MAX_REASON_LENGTH) {
    errors.push(
      `Suggestion.reason exceeds ${MAX_REASON_LENGTH} chars (truncated)`
    );
  }

  const sanitized: LensSuggestion = {
    nodeId: raw.nodeId,
    reason: sanitizeString(raw.reason, MAX_REASON_LENGTH),
  };

  return { valid: errors.length === 0, errors, sanitized };
}

/**
 * Validate and sanitize a soft action object.
 */
function validateSoftAction(
  action: unknown,
  nodeIds: Set<string>
): ItemValidationResult<LensSoftAction> {
  const errors: string[] = [];

  // Must be an object
  if (!action || typeof action !== 'object') {
    return { valid: false, errors: ['SoftAction must be an object'] };
  }

  const raw = action as Record<string, unknown>;

  // Rule 8: type must be 'proposeLink' or 'proposeSplit'
  if (raw.type !== 'proposeLink' && raw.type !== 'proposeSplit') {
    return {
      valid: false,
      errors: [
        `SoftAction.type must be 'proposeLink' or 'proposeSplit', got "${raw.type}"`,
      ],
    };
  }

  // Rule 9: targetId must exist in graph
  if (typeof raw.targetId !== 'string' || !raw.targetId) {
    return { valid: false, errors: ['SoftAction.targetId is required'] };
  }
  if (!nodeIds.has(raw.targetId)) {
    return {
      valid: false,
      errors: [`SoftAction.targetId "${raw.targetId}" does not exist in graph`],
    };
  }

  // Rule 10: reason is required, max 200 chars, no HTML
  if (typeof raw.reason !== 'string') {
    return { valid: false, errors: ['SoftAction.reason is required'] };
  }

  if (containsHtml(raw.reason)) {
    errors.push('SoftAction.reason contains HTML tags (removed)');
  }
  if (raw.reason.length > MAX_REASON_LENGTH) {
    errors.push(
      `SoftAction.reason exceeds ${MAX_REASON_LENGTH} chars (truncated)`
    );
  }

  const sanitized: LensSoftAction = {
    type: raw.type,
    targetId: raw.targetId,
    reason: sanitizeString(raw.reason, MAX_REASON_LENGTH),
  };

  // targetId2 is optional
  if (raw.targetId2 !== undefined) {
    if (typeof raw.targetId2 !== 'string') {
      errors.push('SoftAction.targetId2 must be a string');
    } else if (!nodeIds.has(raw.targetId2)) {
      errors.push(
        `SoftAction.targetId2 "${raw.targetId2}" does not exist in graph`
      );
    } else {
      sanitized.targetId2 = raw.targetId2;
    }
  }

  return { valid: errors.length === 0, errors, sanitized };
}

// -----------------------------------------------------------------------------
// Main Validation Function
// -----------------------------------------------------------------------------

/**
 * Validate plugin output against schema rules and sanitize string fields.
 *
 * @param output - Raw plugin output to validate
 * @param graphNodeIds - Array of valid node IDs from the graph
 * @returns Validation result with errors and sanitized output
 *
 * @example
 * ```typescript
 * const result = validatePluginOutput(pluginOutput, ['node-1', 'node-2', 'node-3']);
 * if (!result.valid) {
 *   console.warn('Plugin output validation errors:', result.errors);
 * }
 * // Use result.sanitized which is always safe to use
 * applyOverlays(result.sanitized.overlays);
 * ```
 */
export function validatePluginOutput(
  output: unknown,
  graphNodeIds: string[]
): ValidationResult {
  const errors: string[] = [];
  const nodeIdSet = new Set(graphNodeIds);

  // Ensure output is an object
  if (!output || typeof output !== 'object') {
    return {
      valid: false,
      errors: ['Plugin output must be an object'],
      sanitized: { overlays: [], suggestions: [], softActions: [] },
    };
  }

  const raw = output as Record<string, unknown>;

  // Validate overlays
  const overlays: LensOverlay[] = [];
  if (raw.overlays !== undefined) {
    if (!Array.isArray(raw.overlays)) {
      errors.push('overlays must be an array');
    } else {
      for (let i = 0; i < raw.overlays.length; i++) {
        const result = validateOverlay(raw.overlays[i], nodeIdSet);
        if (result.errors.length > 0) {
          errors.push(
            ...result.errors.map((e) => `overlays[${i}]: ${e}`)
          );
        }
        if (result.sanitized) {
          overlays.push(result.sanitized);
        }
      }
    }
  }

  // Validate suggestions
  const suggestions: LensSuggestion[] = [];
  if (raw.suggestions !== undefined) {
    if (!Array.isArray(raw.suggestions)) {
      errors.push('suggestions must be an array');
    } else {
      for (let i = 0; i < raw.suggestions.length; i++) {
        const result = validateSuggestion(raw.suggestions[i], nodeIdSet);
        if (result.errors.length > 0) {
          errors.push(
            ...result.errors.map((e) => `suggestions[${i}]: ${e}`)
          );
        }
        if (result.sanitized) {
          suggestions.push(result.sanitized);
        }
      }
    }
  }

  // Validate softActions
  const softActions: LensSoftAction[] = [];
  if (raw.softActions !== undefined) {
    if (!Array.isArray(raw.softActions)) {
      errors.push('softActions must be an array');
    } else {
      for (let i = 0; i < raw.softActions.length; i++) {
        const result = validateSoftAction(raw.softActions[i], nodeIdSet);
        if (result.errors.length > 0) {
          errors.push(
            ...result.errors.map((e) => `softActions[${i}]: ${e}`)
          );
        }
        if (result.sanitized) {
          softActions.push(result.sanitized);
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitized: { overlays, suggestions, softActions },
  };
}

/**
 * Check if output is empty (no overlays, suggestions, or soft actions).
 */
export function isEmptyOutput(output: LensPluginOutput): boolean {
  return (
    output.overlays.length === 0 &&
    output.suggestions.length === 0 &&
    (!output.softActions || output.softActions.length === 0)
  );
}
