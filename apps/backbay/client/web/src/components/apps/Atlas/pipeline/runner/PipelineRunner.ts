/**
 * Pipeline Runner
 *
 * Execution engine for pipelines with support for real agent invocation.
 * Handles data flow, node execution, and state updates.
 */

import type { Node, Edge } from '@xyflow/react';
import { invokeAgent, type AgentInvocationResult } from '@/lib/api/marketplace';

// =============================================================================
// Types
// =============================================================================

export type NodeStatus = 'idle' | 'running' | 'error' | 'success';

export interface PipelineState {
  status: 'idle' | 'running' | 'paused' | 'error' | 'completed';
  nodeStates: Map<string, NodeStatus>;
  dataFlow: Map<string, unknown>;
  errors: PipelineError[];
  metrics: PipelineMetrics;
  startTime?: number;
  endTime?: number;
}

export interface PipelineError {
  nodeId: string;
  message: string;
  timestamp: number;
}

export interface PipelineMetrics {
  signalsGenerated: number;
  ordersStaged: number;
  alertsTriggered: number;
  computeCost: number;
  runtime: number;
}

export interface PipelineRunnerOptions {
  onNodeStateChange?: (nodeId: string, status: NodeStatus) => void;
  onDataFlow?: (fromNode: string, toNode: string, data: unknown) => void;
  onSignal?: (signal: PipelineSignal) => void;
  onOrder?: (order: StagedOrder) => void;
  onAlert?: (alert: PipelineAlert) => void;
  onError?: (error: PipelineError) => void;
  onComplete?: (metrics: PipelineMetrics) => void;
  onAgentInvocation?: (result: AgentInvocationResult) => void;
  simulationDelay?: number; // ms between node executions
  useRealAgents?: boolean; // if true, call actual marketplace API for agent nodes
}

export interface PipelineSignal {
  id: string;
  type: string;
  value: unknown;
  timestamp: number;
  sourceNode: string;
}

export interface StagedOrder {
  id: string;
  instrument: string;
  side: 'buy' | 'sell';
  quantity: number;
  orderType: 'market' | 'limit';
  price?: number;
  sourceNode: string;
  timestamp: number;
}

export interface PipelineAlert {
  id: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  sourceNode: string;
  timestamp: number;
}

// =============================================================================
// Pipeline Runner Class
// =============================================================================

export class PipelineRunner {
  private nodes: Node[];
  private edges: Edge[];
  private options: PipelineRunnerOptions;
  private state: PipelineState;
  private executionOrder: string[];
  private abortController: AbortController | null = null;

  constructor(
    nodes: Node[],
    edges: Edge[],
    options: PipelineRunnerOptions = {}
  ) {
    this.nodes = nodes;
    this.edges = edges;
    this.options = {
      simulationDelay: 500,
      ...options,
    };
    this.state = this.createInitialState();
    this.executionOrder = this.computeExecutionOrder();
  }

  // ---------------------------------------------------------------------------
  // Public Methods
  // ---------------------------------------------------------------------------

  /**
   * Start pipeline execution
   */
  async run(): Promise<PipelineMetrics> {
    this.abortController = new AbortController();
    this.state.status = 'running';
    this.state.startTime = Date.now();

    try {
      for (const nodeId of this.executionOrder) {
        if (this.abortController.signal.aborted) {
          throw new Error('Pipeline aborted');
        }

        await this.executeNode(nodeId);

        // Simulate processing time
        if (this.options.simulationDelay) {
          await this.delay(this.options.simulationDelay);
        }
      }

      this.state.status = 'completed';
      this.state.endTime = Date.now();
      this.state.metrics.runtime = this.state.endTime - this.state.startTime;

      this.options.onComplete?.(this.state.metrics);
      return this.state.metrics;
    } catch (error) {
      this.state.status = 'error';
      this.state.endTime = Date.now();
      throw error;
    }
  }

  /**
   * Stop pipeline execution
   */
  stop(): void {
    this.abortController?.abort();
    this.state.status = 'paused';
  }

  /**
   * Get current pipeline state
   */
  getState(): PipelineState {
    return { ...this.state };
  }

  /**
   * Reset pipeline to initial state
   */
  reset(): void {
    this.state = this.createInitialState();
    this.abortController = null;
  }

  // ---------------------------------------------------------------------------
  // Private Methods
  // ---------------------------------------------------------------------------

  private createInitialState(): PipelineState {
    return {
      status: 'idle',
      nodeStates: new Map(),
      dataFlow: new Map(),
      errors: [],
      metrics: {
        signalsGenerated: 0,
        ordersStaged: 0,
        alertsTriggered: 0,
        computeCost: 0,
        runtime: 0,
      },
    };
  }

  /**
   * Compute topological execution order
   */
  private computeExecutionOrder(): string[] {
    const order: string[] = [];
    const visited = new Set<string>();
    const visiting = new Set<string>();

    const visit = (nodeId: string) => {
      if (visited.has(nodeId)) return;
      if (visiting.has(nodeId)) {
        throw new Error(`Cycle detected at node ${nodeId}`);
      }

      visiting.add(nodeId);

      // Visit all nodes that this node depends on (incoming edges)
      const incomingEdges = this.edges.filter((e) => e.target === nodeId);
      for (const edge of incomingEdges) {
        visit(edge.source);
      }

      visiting.delete(nodeId);
      visited.add(nodeId);
      order.push(nodeId);
    };

    // Start from sink nodes (no outgoing edges)
    const sinkNodes = this.nodes.filter((node) => {
      return !this.edges.some((e) => e.source === node.id);
    });

    // Also include any disconnected nodes
    for (const node of this.nodes) {
      if (!visited.has(node.id)) {
        visit(node.id);
      }
    }

    return order;
  }

  /**
   * Execute a single node
   */
  private async executeNode(nodeId: string): Promise<void> {
    const node = this.nodes.find((n) => n.id === nodeId);
    if (!node) return;

    this.setNodeState(nodeId, 'running');

    try {
      // Get input data from connected nodes
      const inputs = this.getNodeInputs(nodeId);

      // Execute based on node type
      const nodeType = (node.data as { type?: string }).type;
      let output: unknown;

      switch (nodeType) {
        case 'source':
          output = await this.executeSourceNode(node, inputs);
          break;
        case 'agent':
          output = await this.executeAgentNode(node, inputs);
          break;
        case 'transform':
          output = await this.executeTransformNode(node, inputs);
          break;
        case 'sink':
          output = await this.executeSinkNode(node, inputs);
          break;
        default:
          output = inputs;
      }

      // Store output for downstream nodes
      this.state.dataFlow.set(nodeId, output);

      // Notify data flow to downstream nodes
      const outgoingEdges = this.edges.filter((e) => e.source === nodeId);
      for (const edge of outgoingEdges) {
        this.options.onDataFlow?.(nodeId, edge.target, output);
      }

      this.setNodeState(nodeId, 'success');
    } catch (error) {
      const pipelineError: PipelineError = {
        nodeId,
        message: error instanceof Error ? error.message : 'Unknown error',
        timestamp: Date.now(),
      };
      this.state.errors.push(pipelineError);
      this.options.onError?.(pipelineError);
      this.setNodeState(nodeId, 'error');
    }
  }

  /**
   * Get inputs for a node from connected upstream nodes
   */
  private getNodeInputs(nodeId: string): Map<string, unknown> {
    const inputs = new Map<string, unknown>();
    const incomingEdges = this.edges.filter((e) => e.target === nodeId);

    for (const edge of incomingEdges) {
      const sourceData = this.state.dataFlow.get(edge.source);
      const handleId = edge.sourceHandle || 'output';
      inputs.set(`${edge.source}:${handleId}`, sourceData);
    }

    return inputs;
  }

  /**
   * Execute a source node (generates data)
   */
  private async executeSourceNode(
    node: Node,
    _inputs: Map<string, unknown>
  ): Promise<unknown> {
    const data = node.data as Record<string, unknown>;

    // Simulate fetching data from source
    return {
      type: 'source',
      instrument: data.instrument || 'UNKNOWN',
      price: Math.random() * 1000 + 100,
      volume: Math.random() * 1000000,
      timestamp: Date.now(),
    };
  }

  /**
   * Execute an agent node (processes data)
   */
  private async executeAgentNode(
    node: Node,
    inputs: Map<string, unknown>
  ): Promise<unknown> {
    const data = node.data as Record<string, unknown>;
    const providerId = (data.provider as string) || 'FAB-042';
    const agentType = (data.agentType as string) || 'AGT-SENT';
    const cost = (data.cost as number) || 10;

    const inputArray = Array.from(inputs.values());
    const combinedInput = inputArray.length > 0 ? inputArray[0] : {};

    // Use real agent invocation if enabled
    if (this.options.useRealAgents) {
      try {
        const invocationResult = await invokeAgent({
          provider_id: providerId,
          agent_type: agentType,
          input: combinedInput,
          config: data.config as Record<string, unknown>,
        });

        this.options.onAgentInvocation?.(invocationResult);

        // Accumulate real compute cost
        this.state.metrics.computeCost += invocationResult.cost;

        // Extract result
        const resultData = invocationResult.result as Record<string, unknown> | undefined;
        const confidence = (resultData?.confidence as number) ?? Math.random();

        // Generate signal from real invocation
        const signal: PipelineSignal = {
          id: invocationResult.invocation_id,
          type: agentType,
          value: confidence,
          timestamp: Date.now(),
          sourceNode: node.id,
        };

        this.state.metrics.signalsGenerated++;
        this.options.onSignal?.(signal);

        return {
          type: 'processed',
          input: combinedInput,
          output: invocationResult.result,
          confidence,
          invocationId: invocationResult.invocation_id,
          computeTime: invocationResult.compute_time_ms,
        };
      } catch (error) {
        // Fall back to simulation on error
        console.warn('[PipelineRunner] Real agent invocation failed, falling back to simulation:', error);
      }
    }

    // Simulated agent processing (default/fallback)
    this.state.metrics.computeCost += cost;

    const signal: PipelineSignal = {
      id: `sig-${Date.now()}`,
      type: agentType,
      value: Math.random(),
      timestamp: Date.now(),
      sourceNode: node.id,
    };

    this.state.metrics.signalsGenerated++;
    this.options.onSignal?.(signal);

    return {
      type: 'processed',
      input: combinedInput,
      output: signal,
      confidence: signal.value,
    };
  }

  /**
   * Execute a transform node (filters/transforms data)
   */
  private async executeTransformNode(
    node: Node,
    inputs: Map<string, unknown>
  ): Promise<unknown> {
    const data = node.data as Record<string, unknown>;
    const config = data.config as Record<string, unknown> | undefined;
    const threshold = (config?.threshold as number) ?? 0.5;
    const operator = (config?.operator as string) ?? '>';

    // Get first input value
    const inputArray = Array.from(inputs.values());
    const input = inputArray[0] as Record<string, unknown> | undefined;
    const value = (input?.confidence as number) ?? (input?.value as number) ?? Math.random();

    // Apply transform logic
    let passes = false;
    switch (operator) {
      case '>':
        passes = value > threshold;
        break;
      case '<':
        passes = value < threshold;
        break;
      case '>=':
        passes = value >= threshold;
        break;
      case '<=':
        passes = value <= threshold;
        break;
      case '==':
        passes = value === threshold;
        break;
      case '!=':
        passes = value !== threshold;
        break;
    }

    return {
      type: 'filtered',
      input,
      value,
      passes,
      threshold,
      operator,
    };
  }

  /**
   * Execute a sink node (produces output/action)
   */
  private async executeSinkNode(
    node: Node,
    inputs: Map<string, unknown>
  ): Promise<unknown> {
    const data = node.data as Record<string, unknown>;
    const sinkType = data.sinkType as string;
    const config = data.config as Record<string, unknown> | undefined;

    const inputArray = Array.from(inputs.values());
    const input = inputArray[0] as Record<string, unknown> | undefined;
    const passes = (input?.passes as boolean) ?? true;

    if (!passes) {
      return { type: 'sink', triggered: false, reason: 'filter_blocked' };
    }

    switch (sinkType) {
      case 'alert': {
        const alert: PipelineAlert = {
          id: `alert-${Date.now()}`,
          message: (config?.template as string) || 'Pipeline alert triggered',
          severity: 'info',
          sourceNode: node.id,
          timestamp: Date.now(),
        };
        this.state.metrics.alertsTriggered++;
        this.options.onAlert?.(alert);
        return { type: 'sink', triggered: true, alert };
      }

      case 'order': {
        const order: StagedOrder = {
          id: `order-${Date.now()}`,
          instrument: (config?.instrument as string) || 'UNKNOWN',
          side: (config?.side as 'buy' | 'sell') || 'buy',
          quantity: (config?.quantity as number) || 1,
          orderType: (config?.orderType as 'market' | 'limit') || 'market',
          price: config?.price as number | undefined,
          sourceNode: node.id,
          timestamp: Date.now(),
        };
        this.state.metrics.ordersStaged++;
        this.options.onOrder?.(order);
        return { type: 'sink', triggered: true, order };
      }

      case 'publish': {
        const signal: PipelineSignal = {
          id: `pub-${Date.now()}`,
          type: 'published',
          value: input,
          timestamp: Date.now(),
          sourceNode: node.id,
        };
        this.state.metrics.signalsGenerated++;
        this.options.onSignal?.(signal);
        return { type: 'sink', triggered: true, signal };
      }

      case 'log':
      default:
        return { type: 'sink', triggered: true, logged: input };
    }
  }

  private setNodeState(nodeId: string, status: NodeStatus): void {
    this.state.nodeStates.set(nodeId, status);
    this.options.onNodeStateChange?.(nodeId, status);
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

// =============================================================================
// Factory Function
// =============================================================================

export function createPipelineRunner(
  nodes: Node[],
  edges: Edge[],
  options?: PipelineRunnerOptions
): PipelineRunner {
  return new PipelineRunner(nodes, edges, options);
}
