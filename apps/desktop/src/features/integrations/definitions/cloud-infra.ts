/**
 * Cloud Infrastructure Integration Definitions
 */

import type { IntegrationDefinition } from '../types';

export const supabaseIntegration: IntegrationDefinition = {
  id: 'supabase',
  name: 'Supabase',
  description: 'Database, storage, and authentication',
  category: 'cloud_infra',
  icon: 'SB',
  color: '#3ECF8E',
  website: 'https://supabase.com',
  docsUrl: 'https://supabase.com/docs',
  authMethods: ['api_key'],
  primaryAuthMethod: 'api_key',
  configFields: [
    {
      key: 'projectUrl',
      label: 'Project URL',
      type: 'text',
      placeholder: 'https://xxx.supabase.co',
      required: true,
    },
    {
      key: 'anonKey',
      label: 'Anon (Public) Key',
      type: 'password',
      placeholder: 'eyJ...',
      description: 'Safe for client-side use',
      required: true,
    },
    {
      key: 'serviceKey',
      label: 'Service Role Key',
      type: 'password',
      placeholder: 'eyJ...',
      description: 'Server-side only, bypasses RLS',
    },
  ],
  capabilities: ['storage', 'database', 'auth'],
  features: { usageTracking: true, healthCheck: true },
  envVars: [
    { key: 'projectUrl', envVar: 'SUPABASE_URL' },
    { key: 'anonKey', envVar: 'SUPABASE_ANON_KEY' },
    { key: 'serviceKey', envVar: 'SUPABASE_SERVICE_KEY' },
  ],
};

export const vercelIntegration: IntegrationDefinition = {
  id: 'vercel',
  name: 'Vercel',
  description: 'Frontend deployment platform',
  category: 'cloud_infra',
  icon: 'VL',
  color: '#000000',
  website: 'https://vercel.com',
  docsUrl: 'https://vercel.com/docs',
  authMethods: ['oauth', 'token'],
  primaryAuthMethod: 'oauth',
  configFields: [
    {
      key: 'token',
      label: 'Access Token',
      type: 'password',
      description: 'For API access without OAuth',
    },
    {
      key: 'teamId',
      label: 'Team ID',
      type: 'text',
      description: 'Optional team scope',
    },
  ],
  oauth: {
    authUrl: 'https://vercel.com/oauth/authorize',
    tokenUrl: 'https://vercel.com/oauth/access_token',
    scopes: ['read', 'write'],
    pkce: false,
  },
  capabilities: ['deployment'],
  features: { usageTracking: true, healthCheck: true },
  envVars: [{ key: 'token', envVar: 'VERCEL_TOKEN' }],
};

export const awsIntegration: IntegrationDefinition = {
  id: 'aws',
  name: 'Amazon Web Services',
  description: 'S3, EC2, Lambda, SageMaker, and more',
  category: 'cloud_infra',
  icon: 'AWS',
  color: '#FF9900',
  website: 'https://aws.amazon.com',
  docsUrl: 'https://docs.aws.amazon.com',
  authMethods: ['api_key'],
  primaryAuthMethod: 'api_key',
  configFields: [
    {
      key: 'accessKeyId',
      label: 'Access Key ID',
      type: 'password',
      placeholder: 'AKIA...',
      required: true,
    },
    {
      key: 'secretAccessKey',
      label: 'Secret Access Key',
      type: 'password',
      required: true,
    },
    {
      key: 'region',
      label: 'Default Region',
      type: 'select',
      default: 'us-east-1',
      options: [
        { value: 'us-east-1', label: 'US East (N. Virginia)' },
        { value: 'us-west-2', label: 'US West (Oregon)' },
        { value: 'eu-west-1', label: 'EU (Ireland)' },
        { value: 'ap-northeast-1', label: 'Asia Pacific (Tokyo)' },
      ],
    },
  ],
  capabilities: ['storage', 'gpu_compute', 'deployment'],
  features: { usageTracking: true, healthCheck: true },
  envVars: [
    { key: 'accessKeyId', envVar: 'AWS_ACCESS_KEY_ID' },
    { key: 'secretAccessKey', envVar: 'AWS_SECRET_ACCESS_KEY' },
    { key: 'region', envVar: 'AWS_REGION' },
  ],
};

export const gcpIntegration: IntegrationDefinition = {
  id: 'gcp',
  name: 'Google Cloud Platform',
  description: 'GCS, Compute, Vertex AI',
  category: 'cloud_infra',
  icon: 'GCP',
  color: '#4285F4',
  website: 'https://cloud.google.com',
  docsUrl: 'https://cloud.google.com/docs',
  authMethods: ['oauth', 'api_key'],
  primaryAuthMethod: 'oauth',
  configFields: [
    {
      key: 'projectId',
      label: 'Project ID',
      type: 'text',
      required: true,
    },
    {
      key: 'serviceAccountKey',
      label: 'Service Account JSON',
      type: 'password',
      description: 'Paste JSON or leave empty for OAuth',
    },
  ],
  oauth: {
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scopes: ['https://www.googleapis.com/auth/cloud-platform'],
    pkce: true,
  },
  capabilities: ['storage', 'gpu_compute', 'deployment'],
  features: { usageTracking: true, healthCheck: true },
  envVars: [
    { key: 'projectId', envVar: 'GOOGLE_CLOUD_PROJECT' },
    { key: 'serviceAccountKey', envVar: 'GOOGLE_APPLICATION_CREDENTIALS' },
  ],
};

export const azureIntegration: IntegrationDefinition = {
  id: 'azure',
  name: 'Microsoft Azure',
  description: 'Blob Storage, VMs, Azure OpenAI',
  category: 'cloud_infra',
  icon: 'AZ',
  color: '#0078D4',
  website: 'https://azure.microsoft.com',
  docsUrl: 'https://docs.microsoft.com/azure',
  authMethods: ['oauth', 'api_key'],
  primaryAuthMethod: 'oauth',
  configFields: [
    {
      key: 'tenantId',
      label: 'Tenant ID',
      type: 'text',
    },
    {
      key: 'clientId',
      label: 'Client (Application) ID',
      type: 'text',
    },
    {
      key: 'clientSecret',
      label: 'Client Secret',
      type: 'password',
    },
    {
      key: 'subscriptionId',
      label: 'Subscription ID',
      type: 'text',
    },
  ],
  oauth: {
    authUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    scopes: ['https://management.azure.com/.default'],
    pkce: true,
  },
  capabilities: ['storage', 'gpu_compute', 'deployment'],
  features: { healthCheck: true },
  envVars: [
    { key: 'tenantId', envVar: 'AZURE_TENANT_ID' },
    { key: 'clientId', envVar: 'AZURE_CLIENT_ID' },
    { key: 'clientSecret', envVar: 'AZURE_CLIENT_SECRET' },
  ],
};

export const cloudflareIntegration: IntegrationDefinition = {
  id: 'cloudflare',
  name: 'Cloudflare',
  description: 'R2 storage, Workers, Pages',
  category: 'cloud_infra',
  icon: 'CF',
  color: '#F38020',
  website: 'https://cloudflare.com',
  docsUrl: 'https://developers.cloudflare.com',
  authMethods: ['api_key'],
  primaryAuthMethod: 'api_key',
  configFields: [
    {
      key: 'apiToken',
      label: 'API Token',
      type: 'password',
      required: true,
    },
    {
      key: 'accountId',
      label: 'Account ID',
      type: 'text',
      required: true,
    },
  ],
  capabilities: ['storage', 'deployment'],
  features: { healthCheck: true },
  envVars: [
    { key: 'apiToken', envVar: 'CLOUDFLARE_API_TOKEN' },
    { key: 'accountId', envVar: 'CLOUDFLARE_ACCOUNT_ID' },
  ],
};

export const railwayIntegration: IntegrationDefinition = {
  id: 'railway',
  name: 'Railway',
  description: 'Instant app deployment',
  category: 'cloud_infra',
  icon: 'RW',
  color: '#0B0D0E',
  website: 'https://railway.app',
  docsUrl: 'https://docs.railway.app',
  authMethods: ['token'],
  primaryAuthMethod: 'token',
  configFields: [
    {
      key: 'token',
      label: 'API Token',
      type: 'password',
      required: true,
    },
    {
      key: 'projectId',
      label: 'Default Project ID',
      type: 'text',
    },
  ],
  capabilities: ['deployment', 'database'],
  features: { healthCheck: true },
  envVars: [{ key: 'token', envVar: 'RAILWAY_TOKEN' }],
};

export const flyIntegration: IntegrationDefinition = {
  id: 'fly',
  name: 'Fly.io',
  description: 'Edge deployment platform',
  category: 'cloud_infra',
  icon: 'FY',
  color: '#7C3AED',
  website: 'https://fly.io',
  docsUrl: 'https://fly.io/docs',
  authMethods: ['token'],
  primaryAuthMethod: 'token',
  configFields: [
    {
      key: 'token',
      label: 'Access Token',
      type: 'password',
      required: true,
    },
    {
      key: 'organization',
      label: 'Organization',
      type: 'text',
      description: 'Org slug for team deployments',
    },
  ],
  capabilities: ['deployment'],
  features: { healthCheck: true },
  envVars: [{ key: 'token', envVar: 'FLY_API_TOKEN' }],
};

export const cloudInfra: IntegrationDefinition[] = [
  supabaseIntegration,
  vercelIntegration,
  awsIntegration,
  gcpIntegration,
  azureIntegration,
  cloudflareIntegration,
  railwayIntegration,
  flyIntegration,
];
