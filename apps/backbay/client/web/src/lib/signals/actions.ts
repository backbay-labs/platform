/**
 * Action Executors
 *
 * Wire lens actions to BFF operations with optimistic update support.
 * See: docs/specs/backbay/lens-console-primitives.md
 */

import { post, patch } from '../api/client';
import type {
  Action,
  ActionType,
  SignalMap,
} from '../../types/primitives';

// -----------------------------------------------------------------------------
// Interfaces
// -----------------------------------------------------------------------------

/** Context provided to action executors */
export interface ActionContext {
  projectId: string;
  /** Current user ID (for annotations) */
  userId?: string;
  /** Additional payload for actions that need it */
  payload?: ActionPayload;
}

/** Action-specific payloads */
export interface ActionPayload {
  /** Content for annotate action */
  content?: string;
  /** Text range for annotate action */
  range?: { start: number; end: number };
  /** Agent ID for rerun action */
  agentId?: string;
  /** Toolchain for rerun action */
  toolchain?: string;
  /** Prompt for rerun action */
  prompt?: string;
  /** Split targets for split action */
  splitTargets?: string[];
  /** Edge type for link action */
  edgeType?: string;
}

/** Result of action execution */
export interface ActionResult {
  /** Whether the action succeeded */
  success: boolean;
  /** Human-readable message */
  message: string;
  /** IDs of any created resources */
  createdIds?: string[];
  /** Optimistic signal updates to apply immediately */
  optimisticUpdate?: Partial<SignalMap>;
}

/** Executor interface for individual action types */
export interface ActionExecutor {
  /** Execute the action against the BFF */
  execute(action: Action, context: ActionContext): Promise<ActionResult>;
  /** Whether this action type supports undo */
  canUndo(action: Action): boolean;
  /** Undo a previously executed action */
  undo(action: Action, context: ActionContext): Promise<void>;
}

// -----------------------------------------------------------------------------
// Action Executor Registry
// -----------------------------------------------------------------------------

type ExecutorMap = Record<ActionType, ActionExecutor>;

// -----------------------------------------------------------------------------
// Client-Side Actions (no BFF call)
// -----------------------------------------------------------------------------

const focusExecutor: ActionExecutor = {
  async execute(action: Action): Promise<ActionResult> {
    return {
      success: true,
      message: `Focused on ${action.targetId}`,
      optimisticUpdate: {
        focus: 1.0,
      },
    };
  },
  canUndo: () => true,
  async undo(): Promise<void> {
    // Focus is transient; decay handles cleanup
  },
};

const pinExecutor: ActionExecutor = {
  async execute(action: Action): Promise<ActionResult> {
    return {
      success: true,
      message: `Pinned ${action.targetId}`,
      optimisticUpdate: {
        focus: 0.8, // Pinned items maintain elevated focus
      },
    };
  },
  canUndo: () => true,
  async undo(): Promise<void> {
    // Unpin is client-side state
  },
};

// -----------------------------------------------------------------------------
// BFF-Backed Actions
// -----------------------------------------------------------------------------

interface RunResponse {
  id: string;
  status: string;
}

const rerunExecutor: ActionExecutor = {
  async execute(action: Action, context: ActionContext): Promise<ActionResult> {
    const { projectId, payload } = context;

    const body = {
      agent_id: payload?.agentId ?? action.targetId,
      toolchain: payload?.toolchain ?? 'claude',
      prompt: payload?.prompt,
      input_artifact_ids: [],
    };

    const run = await post<RunResponse>(`/projects/${projectId}/runs`, body);

    return {
      success: true,
      message: `Started run ${run.id}`,
      createdIds: [run.id],
      optimisticUpdate: {
        urgency: 0.7, // Running task has elevated urgency
        confidence: 0.5, // Confidence resets while running
      },
    };
  },
  canUndo: () => false,
  async undo(): Promise<void> {
    // Cannot undo a run (would need cancel endpoint)
    throw new Error('Rerun action cannot be undone');
  },
};

interface CommentResponse {
  id: string;
  resolved: boolean;
}

const resolveExecutor: ActionExecutor = {
  async execute(action: Action): Promise<ActionResult> {
    await patch<CommentResponse>(`/comments/${action.targetId}`, {
      resolved: true,
    });

    return {
      success: true,
      message: `Resolved comment ${action.targetId}`,
      optimisticUpdate: {
        urgency: 0, // Resolved items drop urgency
        confidence: 1.0, // Confidence restored
      },
    };
  },
  canUndo: () => true,
  async undo(action: Action): Promise<void> {
    await patch<CommentResponse>(`/comments/${action.targetId}`, {
      resolved: false,
    });
  },
};

interface JobResponse {
  id: string;
  priority: string;
}

const deferExecutor: ActionExecutor = {
  async execute(action: Action): Promise<ActionResult> {
    await patch<JobResponse>(`/ops/jobs/${action.targetId}`, {
      priority: 'low',
    });

    return {
      success: true,
      message: `Deferred job ${action.targetId}`,
      optimisticUpdate: {
        urgency: 0.1, // Deferred items have minimal urgency
        effort: 0.2, // Perceived effort reduced
      },
    };
  },
  canUndo: () => true,
  async undo(action: Action): Promise<void> {
    await patch<JobResponse>(`/ops/jobs/${action.targetId}`, {
      priority: 'normal',
    });
  },
};

const annotateExecutor: ActionExecutor = {
  async execute(action: Action, context: ActionContext): Promise<ActionResult> {
    const { projectId, userId, payload } = context;

    if (!payload?.content) {
      return {
        success: false,
        message: 'Annotation content is required',
      };
    }

    const body = {
      node_id: action.targetId,
      content: payload.content,
      user_id: userId,
      range: payload.range,
    };

    const comment = await post<CommentResponse>(
      `/projects/${projectId}/comments`,
      body
    );

    return {
      success: true,
      message: 'Added annotation',
      createdIds: [comment.id],
      optimisticUpdate: {
        drift: 0.1, // Small drift bump to indicate change
      },
    };
  },
  canUndo: () => false, // Would need delete endpoint
  async undo(): Promise<void> {
    throw new Error('Annotate action cannot be undone');
  },
};

const splitExecutor: ActionExecutor = {
  async execute(action: Action, context: ActionContext): Promise<ActionResult> {
    const { payload } = context;

    if (!payload?.splitTargets || payload.splitTargets.length === 0) {
      return {
        success: false,
        message: 'Split targets are required',
      };
    }

    // Create child jobs for each split target
    const createdIds: string[] = [];

    for (const target of payload.splitTargets) {
      const job = await post<JobResponse>('/ops/jobs', {
        parent_id: action.targetId,
        target,
        priority: 'normal',
      });
      createdIds.push(job.id);
    }

    return {
      success: true,
      message: `Split into ${createdIds.length} jobs`,
      createdIds,
      optimisticUpdate: {
        effort: 0.8, // Split increases perceived effort
        confidence: 0.6, // Confidence drops for complex work
      },
    };
  },
  canUndo: () => false,
  async undo(): Promise<void> {
    throw new Error('Split action cannot be undone');
  },
};

interface NodeResponse {
  id: string;
  edges: Array<{ id: string }>;
}

const linkExecutor: ActionExecutor = {
  async execute(action: Action, context: ActionContext): Promise<ActionResult> {
    const { payload } = context;

    if (!action.targetId2) {
      return {
        success: false,
        message: 'Link requires two targets',
      };
    }

    const body = {
      source_id: action.targetId,
      target_id: action.targetId2,
      edge_type: payload?.edgeType ?? 'depends_on',
    };

    const node = await post<NodeResponse>('/nodes', body);
    const edgeId = node.edges?.[0]?.id ?? node.id;

    return {
      success: true,
      message: `Linked ${action.targetId} to ${action.targetId2}`,
      createdIds: [edgeId],
      optimisticUpdate: {
        confidence: 0.7, // Linking indicates structure discovery
      },
    };
  },
  canUndo: () => false, // Would need edge deletion
  async undo(): Promise<void> {
    throw new Error('Link action cannot be undone');
  },
};

// -----------------------------------------------------------------------------
// Executor Registry
// -----------------------------------------------------------------------------

const executors: ExecutorMap = {
  focus: focusExecutor,
  pin: pinExecutor,
  rerun: rerunExecutor,
  resolve: resolveExecutor,
  defer: deferExecutor,
  annotate: annotateExecutor,
  split: splitExecutor,
  link: linkExecutor,
};

// -----------------------------------------------------------------------------
// Action Dispatcher
// -----------------------------------------------------------------------------

/** Dispatch an action to its executor */
export async function executeAction(
  action: Action,
  context: ActionContext
): Promise<ActionResult> {
  const executor = executors[action.type];

  if (!executor) {
    return {
      success: false,
      message: `Unknown action type: ${action.type}`,
    };
  }

  try {
    return await executor.execute(action, context);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Action failed';
    return {
      success: false,
      message,
    };
  }
}

/** Check if an action can be undone */
export function canUndoAction(action: Action): boolean {
  const executor = executors[action.type];
  return executor?.canUndo(action) ?? false;
}

/** Undo a previously executed action */
export async function undoAction(
  action: Action,
  context: ActionContext
): Promise<void> {
  const executor = executors[action.type];

  if (!executor) {
    throw new Error(`Unknown action type: ${action.type}`);
  }

  if (!executor.canUndo(action)) {
    throw new Error(`Action ${action.type} cannot be undone`);
  }

  await executor.undo(action, context);
}

// -----------------------------------------------------------------------------
// Action Factory
// -----------------------------------------------------------------------------

/** Create an action with current timestamp */
export function createAction(
  type: ActionType,
  targetId: string,
  options?: {
    targetId2?: string;
    userId?: string;
  }
): Action {
  return {
    type,
    targetId,
    targetId2: options?.targetId2,
    timestamp: Date.now(),
    userId: options?.userId,
  };
}

// -----------------------------------------------------------------------------
// Default Executor Instance
// -----------------------------------------------------------------------------

/** Default action executor with all handlers */
export const actionExecutor = {
  execute: executeAction,
  canUndo: canUndoAction,
  undo: undoAction,
  create: createAction,
  executors,
};

export default actionExecutor;
