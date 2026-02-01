/**
 * Port Type Validation System
 *
 * Defines data types that flow through pipeline connections
 * and validates that connections are compatible.
 */

// =============================================================================
// Types
// =============================================================================

export type PortType =
  | 'price'      // Real-time price data
  | 'volume'     // Volume data
  | 'news'       // News feed
  | 'signal'     // Generic signal
  | 'data'       // Generic data stream
  | 'processed'  // Processed data from agent
  | 'filtered'   // Filtered data from transform
  | 'trigger'    // Trigger event (boolean)
  | 'any';       // Accepts any type

export type NodeType = 'source' | 'agent' | 'transform' | 'sink';

export interface PortDefinition {
  id: string;
  type: PortType;
  label: string;
  multiple?: boolean; // Can accept multiple connections
}

export interface NodePortConfig {
  inputs: PortDefinition[];
  outputs: PortDefinition[];
}

// =============================================================================
// Port Configurations by Node Type
// =============================================================================

export const NODE_PORT_CONFIGS: Record<NodeType, NodePortConfig> = {
  source: {
    inputs: [], // Sources have no inputs
    outputs: [
      { id: 'output', type: 'data', label: 'Data' },
    ],
  },
  agent: {
    inputs: [
      { id: 'input', type: 'data', label: 'Input', multiple: true },
    ],
    outputs: [
      { id: 'processed', type: 'processed', label: 'Processed' },
      { id: 'signal', type: 'signal', label: 'Signal' },
    ],
  },
  transform: {
    inputs: [
      { id: 'input', type: 'any', label: 'Input', multiple: true },
    ],
    outputs: [
      { id: 'output', type: 'filtered', label: 'Filtered' },
      { id: 'pass', type: 'trigger', label: 'Pass' },
      { id: 'fail', type: 'trigger', label: 'Fail' },
    ],
  },
  sink: {
    inputs: [
      { id: 'input', type: 'any', label: 'Input', multiple: true },
      { id: 'trigger', type: 'trigger', label: 'Trigger' },
    ],
    outputs: [], // Sinks have no outputs
  },
};

// =============================================================================
// Type Compatibility Matrix
// =============================================================================

/**
 * Defines which output types can connect to which input types.
 * Key = output type, Value = array of compatible input types
 */
const TYPE_COMPATIBILITY: Record<PortType, PortType[]> = {
  price: ['data', 'any'],
  volume: ['data', 'any'],
  news: ['data', 'any'],
  signal: ['signal', 'trigger', 'any'],
  data: ['data', 'any'],
  processed: ['data', 'signal', 'any'],
  filtered: ['data', 'signal', 'trigger', 'any'],
  trigger: ['trigger', 'any'],
  any: ['any'], // 'any' output only connects to 'any' input
};

/**
 * Input type 'any' accepts everything
 */
const ACCEPTS_ANY: PortType[] = [
  'price',
  'volume',
  'news',
  'signal',
  'data',
  'processed',
  'filtered',
  'trigger',
  'any',
];

// =============================================================================
// Validation Functions
// =============================================================================

/**
 * Check if an output port type can connect to an input port type
 */
export function areTypesCompatible(outputType: PortType, inputType: PortType): boolean {
  // 'any' input accepts everything
  if (inputType === 'any') {
    return true;
  }

  // Check compatibility matrix
  const compatible = TYPE_COMPATIBILITY[outputType];
  return compatible?.includes(inputType) ?? false;
}

/**
 * Validate a connection between two nodes
 */
export function validateConnection(
  sourceNodeType: NodeType,
  targetNodeType: NodeType,
  sourceHandle: string,
  targetHandle: string
): boolean {
  const sourceConfig = NODE_PORT_CONFIGS[sourceNodeType];
  const targetConfig = NODE_PORT_CONFIGS[targetNodeType];

  // Find the output port on source
  const outputPort = sourceConfig.outputs.find((p) => p.id === sourceHandle);
  if (!outputPort) {
    // Check if it's a generic 'output' handle
    if (sourceHandle === 'output') {
      // Allow connection from generic output
    } else {
      return false;
    }
  }

  // Find the input port on target
  const inputPort = targetConfig.inputs.find((p) => p.id === targetHandle);
  if (!inputPort) {
    // Check if it's a generic 'input' handle
    if (targetHandle === 'input') {
      // Allow connection to generic input
    } else {
      return false;
    }
  }

  // Validate type compatibility
  const outputType = outputPort?.type ?? 'data';
  const inputType = inputPort?.type ?? 'any';

  return areTypesCompatible(outputType, inputType);
}

/**
 * Get available output ports for a node type
 */
export function getOutputPorts(nodeType: NodeType): PortDefinition[] {
  return NODE_PORT_CONFIGS[nodeType]?.outputs ?? [];
}

/**
 * Get available input ports for a node type
 */
export function getInputPorts(nodeType: NodeType): PortDefinition[] {
  return NODE_PORT_CONFIGS[nodeType]?.inputs ?? [];
}

/**
 * Get port color for visualization
 */
export function getPortColor(portType: PortType): string {
  switch (portType) {
    case 'price':
      return '#ffd700'; // Gold
    case 'volume':
      return '#3498db'; // Blue
    case 'news':
      return '#9b59b6'; // Purple
    case 'signal':
      return '#e91e63'; // Magenta
    case 'data':
      return '#888888'; // Gray
    case 'processed':
      return '#00bcd4'; // Cyan
    case 'filtered':
      return '#ffffff'; // White
    case 'trigger':
      return '#2ecc71'; // Green
    case 'any':
    default:
      return '#666666';
  }
}
