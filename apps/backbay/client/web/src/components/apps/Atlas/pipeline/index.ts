/**
 * Pipeline Module
 *
 * React Flow-based pipeline composer for Atlas Production Desk.
 */

// Canvas
export { PipelineCanvas, type PipelineNode, type PipelineNodeData, type PipelineEdge, type PipelineCanvasProps } from './PipelineCanvas';

// Nodes
export { SourceNode, type SourceNodeData } from './nodes/SourceNode';
export { AgentNode, type AgentNodeData } from './nodes/AgentNode';
export { TransformNode, type TransformNodeData, type TransformType } from './nodes/TransformNode';
export { SinkNode, type SinkNodeData, type SinkType } from './nodes/SinkNode';

// Edges
export { DataEdge, type DataEdgeData } from './edges/DataEdge';

// Validation
export {
  validateConnection,
  areTypesCompatible,
  getInputPorts,
  getOutputPorts,
  getPortColor,
  NODE_PORT_CONFIGS,
  type PortType,
  type NodeType,
  type PortDefinition,
  type NodePortConfig,
} from './validation/portTypes';

// Runner
export {
  PipelineRunner,
  createPipelineRunner,
  type PipelineState,
  type PipelineMetrics,
  type PipelineError,
  type PipelineRunnerOptions,
  type PipelineSignal,
  type StagedOrder,
  type PipelineAlert,
  type NodeStatus,
} from './runner/PipelineRunner';
