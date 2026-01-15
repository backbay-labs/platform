/**
 * 3D & Asset Generation Integration Definitions
 */

import type { IntegrationDefinition } from '../types';

export const meshyIntegration: IntegrationDefinition = {
  id: 'meshy',
  name: 'Meshy',
  description: 'AI-powered 3D model generation',
  category: '3d_generation',
  icon: 'MY',
  color: '#7C3AED',
  website: 'https://meshy.ai',
  docsUrl: 'https://docs.meshy.ai',
  authMethods: ['api_key'],
  primaryAuthMethod: 'api_key',
  configFields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      required: true,
    },
    {
      key: 'defaultFormat',
      label: 'Default Export Format',
      type: 'select',
      default: 'glb',
      options: [
        { value: 'glb', label: 'GLB' },
        { value: 'fbx', label: 'FBX' },
        { value: 'obj', label: 'OBJ' },
        { value: 'usdz', label: 'USDZ' },
      ],
    },
  ],
  capabilities: ['3d_gen'],
  features: { usageTracking: true, healthCheck: true },
  envVars: [{ key: 'apiKey', envVar: 'MESHY_API_KEY' }],
};

export const tripo3dIntegration: IntegrationDefinition = {
  id: 'tripo3d',
  name: 'Tripo3D',
  description: 'Fast 3D model generation from images',
  category: '3d_generation',
  icon: 'T3',
  color: '#EC4899',
  website: 'https://tripo3d.ai',
  docsUrl: 'https://tripo3d.ai/docs',
  authMethods: ['api_key'],
  primaryAuthMethod: 'api_key',
  configFields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      required: true,
    },
  ],
  capabilities: ['3d_gen'],
  features: { healthCheck: true },
  envVars: [{ key: 'apiKey', envVar: 'TRIPO3D_API_KEY' }],
};

export const lumaIntegration: IntegrationDefinition = {
  id: 'luma',
  name: 'Luma AI',
  description: 'NeRF capture and 3D reconstruction',
  category: '3d_generation',
  icon: 'LM',
  color: '#8B5CF6',
  website: 'https://lumalabs.ai',
  docsUrl: 'https://docs.lumalabs.ai',
  authMethods: ['api_key'],
  primaryAuthMethod: 'api_key',
  configFields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      required: true,
    },
  ],
  capabilities: ['3d_gen'],
  features: { healthCheck: true },
  envVars: [{ key: 'apiKey', envVar: 'LUMA_API_KEY' }],
};

export const stabilityIntegration: IntegrationDefinition = {
  id: 'stability',
  name: 'Stability AI',
  description: 'Stable Diffusion for textures and images',
  category: '3d_generation',
  icon: 'SD',
  color: '#A855F7',
  website: 'https://stability.ai',
  docsUrl: 'https://platform.stability.ai/docs',
  authMethods: ['api_key'],
  primaryAuthMethod: 'api_key',
  configFields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      placeholder: 'sk-...',
      required: true,
    },
    {
      key: 'defaultEngine',
      label: 'Default Engine',
      type: 'select',
      default: 'stable-diffusion-xl-1024-v1-0',
      options: [
        { value: 'stable-diffusion-xl-1024-v1-0', label: 'SDXL 1.0' },
        { value: 'stable-diffusion-v1-6', label: 'SD 1.6' },
        { value: 'stable-diffusion-3', label: 'SD3' },
      ],
    },
  ],
  capabilities: ['image_gen'],
  features: { usageTracking: true, healthCheck: true },
  envVars: [{ key: 'apiKey', envVar: 'STABILITY_API_KEY' }],
};

export const runpodIntegration: IntegrationDefinition = {
  id: 'runpod',
  name: 'RunPod',
  description: 'GPU cloud for rendering and inference',
  category: '3d_generation',
  icon: 'RP',
  color: '#9333EA',
  website: 'https://runpod.io',
  docsUrl: 'https://docs.runpod.io',
  authMethods: ['api_key'],
  primaryAuthMethod: 'api_key',
  configFields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      required: true,
    },
    {
      key: 'defaultGpu',
      label: 'Default GPU Type',
      type: 'select',
      default: 'NVIDIA RTX A4000',
      options: [
        { value: 'NVIDIA RTX A4000', label: 'RTX A4000 (16GB)' },
        { value: 'NVIDIA RTX A5000', label: 'RTX A5000 (24GB)' },
        { value: 'NVIDIA RTX A6000', label: 'RTX A6000 (48GB)' },
        { value: 'NVIDIA A100 80GB PCIe', label: 'A100 (80GB)' },
        { value: 'NVIDIA H100 PCIe', label: 'H100 (80GB)' },
      ],
    },
    {
      key: 'maxSpend',
      label: 'Max Hourly Spend ($)',
      type: 'number',
      default: 5,
      validation: { min: 0.1, max: 100 },
    },
  ],
  capabilities: ['gpu_compute', 'rendering'],
  features: { usageTracking: true, healthCheck: true },
  envVars: [{ key: 'apiKey', envVar: 'RUNPOD_API_KEY' }],
};

export const blenderIntegration: IntegrationDefinition = {
  id: 'blender',
  name: 'Blender',
  description: 'Local Blender installation for rendering',
  category: '3d_generation',
  icon: 'BL',
  color: '#E87D0D',
  website: 'https://blender.org',
  docsUrl: 'https://docs.blender.org',
  authMethods: ['local_path'],
  primaryAuthMethod: 'local_path',
  configFields: [
    {
      key: 'executablePath',
      label: 'Blender Executable',
      type: 'path',
      placeholder: '/Applications/Blender.app/Contents/MacOS/Blender',
      description: 'Path to Blender executable',
      required: true,
    },
    {
      key: 'version',
      label: 'Version',
      type: 'text',
      placeholder: 'Auto-detected',
      description: 'Detected automatically',
    },
    {
      key: 'renderDevice',
      label: 'Render Device',
      type: 'select',
      default: 'CPU',
      options: [
        { value: 'CPU', label: 'CPU' },
        { value: 'GPU', label: 'GPU (CUDA/Metal)' },
      ],
    },
  ],
  capabilities: ['rendering'],
  features: { healthCheck: true },
  envVars: [{ key: 'executablePath', envVar: 'BLENDER_PATH' }],
};

export const godotIntegration: IntegrationDefinition = {
  id: 'godot',
  name: 'Godot Engine',
  description: 'Local Godot installation for game export',
  category: '3d_generation',
  icon: 'GD',
  color: '#478CBF',
  website: 'https://godotengine.org',
  docsUrl: 'https://docs.godotengine.org',
  authMethods: ['local_path'],
  primaryAuthMethod: 'local_path',
  configFields: [
    {
      key: 'executablePath',
      label: 'Godot Executable',
      type: 'path',
      placeholder: '/Applications/Godot.app/Contents/MacOS/Godot',
      description: 'Path to Godot 4.x executable',
      required: true,
    },
    {
      key: 'version',
      label: 'Version',
      type: 'text',
      placeholder: 'Auto-detected',
    },
    {
      key: 'exportTemplatesPath',
      label: 'Export Templates',
      type: 'path',
      description: 'Path to export templates (optional)',
    },
  ],
  capabilities: ['rendering'],
  features: { healthCheck: true },
  envVars: [{ key: 'executablePath', envVar: 'GODOT_PATH' }],
};

export const threeGeneration: IntegrationDefinition[] = [
  meshyIntegration,
  tripo3dIntegration,
  lumaIntegration,
  stabilityIntegration,
  runpodIntegration,
  blenderIntegration,
  godotIntegration,
];
