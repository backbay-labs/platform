export * from './urgencyHighlighter';
export * from './driftDetector';
export * from './costMonitor';

import { urgencyHighlighterPlugin } from './urgencyHighlighter';
import { driftDetectorPlugin } from './driftDetector';
import { costMonitorPlugin } from './costMonitor';

export const BUILT_IN_PLUGINS = [
  urgencyHighlighterPlugin,
  driftDetectorPlugin,
  costMonitorPlugin,
];
