import { useCallback } from 'react';
import { useProcessStore } from '@/state/processStore';
import {
  HELP_TEXT,
  STATUS_TEXT,
  ABOUT_TEXT,
  CONTACT_TEXT,
  PROJECT_DOSSIERS,
} from '@/content/terminal/responses';
import { SECRET_COMMANDS, UNKNOWN_COMMAND } from '@/content/terminal/secrets';

export type OutputLine = {
  type: 'input' | 'output' | 'error' | 'system';
  content: string;
};

export function useCommandInterpreter() {
  const openProcess = useProcessStore((state) => state.open);

  const processCommand = useCallback(
    (input: string): OutputLine[] => {
      const trimmed = input.trim().toLowerCase();
      const parts = trimmed.split(/\s+/);
      const cmd = parts[0];
      const args = parts.slice(1);

      // Check for secret commands first (exact match on full input)
      if (SECRET_COMMANDS[trimmed]) {
        return [{ type: 'output', content: SECRET_COMMANDS[trimmed] }];
      }

      // Handle standard commands
      switch (cmd) {
        case '':
          return [];

        case 'help':
        case '?':
          return [{ type: 'output', content: HELP_TEXT }];

        case 'status':
          return [{ type: 'output', content: STATUS_TEXT }];

        case 'about':
          return [{ type: 'output', content: ABOUT_TEXT }];

        case 'contact':
          return [{ type: 'output', content: CONTACT_TEXT }];

        case 'clear':
        case 'cls':
          return [{ type: 'system', content: '__CLEAR__' }];

        // Project commands
        case 'origin':
        case 'medica':
        case 'imperium':
        case 'cod3x':
        case 'glia':
        case 'aegis':
          return [{ type: 'output', content: PROJECT_DOSSIERS[cmd] || PROJECT_DOSSIERS.aegis }];

        // Open command
        case 'open': {
          const target = args[0];
          if (!target) {
            return [
              {
                type: 'error',
                content: '  Usage: open <target>\n  Targets: terminal, musicae, baia, play, origin, medica, imperium, cod3x, glia, aegis',
              },
            ];
          }

          // Map target to process
          const processMap: Record<string, { processId: string; args?: Record<string, unknown> }> = {
            terminal: { processId: 'terminal' },
            musicae: { processId: 'musicae' },
            music: { processId: 'musicae' },
            baia: { processId: 'baia' },
            play: { processId: 'play' },
            game: { processId: 'play' },
            origin: { processId: 'dossier', args: { documentId: 'origin' } },
            medica: { processId: 'dossier', args: { documentId: 'medica' } },
            imperium: { processId: 'dossier', args: { documentId: 'imperium' } },
            cod3x: { processId: 'dossier', args: { documentId: 'cod3x' } },
            glia: { processId: 'dossier', args: { documentId: 'glia' } },
            aegis: { processId: 'dossier', args: { documentId: 'aegis' } },
          };

          const mapping = processMap[target];
          if (mapping) {
            openProcess(mapping.processId, mapping.args);
            return [{ type: 'system', content: `  Opening ${target}...` }];
          }

          return [{ type: 'error', content: `  Unknown target: ${target}` }];
        }

        // Music control (placeholder)
        case 'music': {
          const action = args[0];
          if (!action) {
            return [
              {
                type: 'output',
                content: '  Usage: music [play|pause|next|prev]\n\n  Note: Open Musicae first with "open musicae"',
              },
            ];
          }
          return [
            {
              type: 'system',
              content: `  Musicae: ${action.toUpperCase()} command sent.\n  (Full audio integration pending)`,
            },
          ];
        }

        // Echo command
        case 'echo':
          return [{ type: 'output', content: `  ${args.join(' ')}` }];

        // Date/time
        case 'date': {
          const now = new Date();
          return [
            {
              type: 'output',
              content: `  ${now.toLocaleDateString('en-US', {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}\n  ${now.toLocaleTimeString()}`,
            },
          ];
        }

        // Whoami
        case 'whoami':
          return [{ type: 'output', content: '  user@sanctum\n  Clearance: VISITOR' }];

        // PWD
        case 'pwd':
          return [{ type: 'output', content: '  /sanctum/guest' }];

        // LS
        case 'ls':
        case 'dir':
          return [
            {
              type: 'output',
              content: `  drw-r--r--  projects/
  drw-r--r--  archives/
  -rw-r--r--  README.md
  -rw-r--r--  manifest.json`,
            },
          ];

        // Cat README
        case 'cat':
          if (args[0] === 'readme.md' || args[0] === 'readme') {
            return [
              {
                type: 'output',
                content: `  # SANCTUM TERMINAL

  Welcome to the Backbay Industries terminal interface.

  This is a guest-access terminal with limited permissions.
  Type 'help' for available commands.

  For full access, contact your system administrator.`,
              },
            ];
          }
          return [{ type: 'error', content: `  cat: ${args[0] || 'no file specified'}: Permission denied or not found` }];

        // Version
        case 'version':
        case '-v':
        case '--version':
          return [
            {
              type: 'output',
              content: '  Sanctum Terminal v0.1.0\n  BackbayOS Core v0.1.0\n  Machine Spirit: AWAKENED',
            },
          ];

        // History (fake)
        case 'history':
          return [
            {
              type: 'output',
              content: `    1  help
    2  status
    3  about
    4  ${input}`,
            },
          ];

        // Ping
        case 'ping':
          return [
            {
              type: 'output',
              content: `  PING sanctum.backbay.local
  64 bytes: seq=1 ttl=64 time=0.042ms
  64 bytes: seq=2 ttl=64 time=0.038ms
  64 bytes: seq=3 ttl=64 time=0.041ms

  --- sanctum.backbay.local ping statistics ---
  3 packets transmitted, 3 received, 0% packet loss`,
            },
          ];

        default:
          // Check if it's a partial match for secret commands
          for (const secret of Object.keys(SECRET_COMMANDS)) {
            if (secret.startsWith(trimmed) && trimmed.length > 3) {
              return [{ type: 'error', content: '  Continue typing...' }];
            }
          }
          return [{ type: 'error', content: UNKNOWN_COMMAND(cmd) }];
      }
    },
    [openProcess]
  );

  return { processCommand };
}
