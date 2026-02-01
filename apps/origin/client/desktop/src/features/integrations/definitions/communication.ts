/**
 * Communication Integration Definitions
 */

import type { IntegrationDefinition } from '../types';

export const gmailIntegration: IntegrationDefinition = {
  id: 'gmail',
  name: 'Gmail',
  description: 'Email sending and reading',
  category: 'communication',
  icon: 'GM',
  color: '#EA4335',
  website: 'https://gmail.com',
  docsUrl: 'https://developers.google.com/gmail/api',
  authMethods: ['oauth'],
  primaryAuthMethod: 'oauth',
  configFields: [
    {
      key: 'sendEnabled',
      label: 'Allow Sending',
      type: 'toggle',
      default: false,
      description: 'Enable sending emails on your behalf',
    },
    {
      key: 'labelsToSync',
      label: 'Labels to Sync',
      type: 'text',
      placeholder: 'INBOX, SENT',
      description: 'Comma-separated label names',
    },
  ],
  oauth: {
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scopes: [
      'https://www.googleapis.com/auth/gmail.readonly',
      'https://www.googleapis.com/auth/gmail.send',
    ],
    pkce: true,
  },
  capabilities: ['communication'],
  features: { healthCheck: true },
};

export const googleCalendarIntegration: IntegrationDefinition = {
  id: 'google_calendar',
  name: 'Google Calendar',
  description: 'Events and scheduling',
  category: 'communication',
  icon: 'GC',
  color: '#4285F4',
  website: 'https://calendar.google.com',
  docsUrl: 'https://developers.google.com/calendar',
  authMethods: ['oauth'],
  primaryAuthMethod: 'oauth',
  configFields: [
    {
      key: 'defaultCalendar',
      label: 'Default Calendar',
      type: 'text',
      default: 'primary',
      description: 'Calendar ID to use by default',
    },
  ],
  oauth: {
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scopes: [
      'https://www.googleapis.com/auth/calendar.readonly',
      'https://www.googleapis.com/auth/calendar.events',
    ],
    pkce: true,
  },
  capabilities: ['calendar'],
  features: { healthCheck: true },
};

export const outlookIntegration: IntegrationDefinition = {
  id: 'outlook',
  name: 'Outlook',
  description: 'Microsoft email and calendar',
  category: 'communication',
  icon: 'OL',
  color: '#0078D4',
  website: 'https://outlook.com',
  docsUrl: 'https://docs.microsoft.com/graph',
  authMethods: ['oauth'],
  primaryAuthMethod: 'oauth',
  configFields: [
    {
      key: 'sendEnabled',
      label: 'Allow Sending',
      type: 'toggle',
      default: false,
    },
  ],
  oauth: {
    authUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    scopes: ['Mail.Read', 'Mail.Send', 'Calendars.ReadWrite'],
    pkce: true,
  },
  capabilities: ['communication', 'calendar'],
  features: { healthCheck: true },
};

export const communication: IntegrationDefinition[] = [
  gmailIntegration,
  googleCalendarIntegration,
  outlookIntegration,
];
