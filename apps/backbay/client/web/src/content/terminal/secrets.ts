// Hidden/Easter egg terminal responses

import { ASCII_EAGLE, ASCII_COG, ASCII_DIVIDER_SHORT } from './ascii';

export const SECRET_COMMANDS: Record<string, string> = {
  'praise the omnissiah': `
${ASCII_COG}
  ++ PRAYER RECEIVED ++

  From the weakness of the mind,
    Omnissiah save us.
  From the lies of the Antipath,
    Circuit preserve us.
  From the rage of the Beast,
    Iron protect us.
  From the temptations of the Fleshlord,
    Silica cleanse us.
  From the ravages of the Destroyer,
    Anima shield us.

  ++ BLESSING: +10% PRODUCTIVITY ++
`,

  'exterminatus': `
${ASCII_DIVIDER_SHORT}
  ▓▓▓ ACCESS DENIED ▓▓▓

  Inquisitorial clearance required.
  This incident has been logged.

  Thought for the day:
  "An open mind is like a fortress
   with its gates unbarred and unguarded."
${ASCII_DIVIDER_SHORT}
`,

  'the emperor protects': `
${ASCII_EAGLE}
  ++ BENEDICTION ACKNOWLEDGED ++

  Even in death, I serve.

  The Emperor is with you, always.

  ++ FAITH RESTORED ++
`,

  '01001000': `
  BINARY DETECTED
${ASCII_DIVIDER_SHORT}

  0100100001000101010011000100110001001111

  Translation: "HELLO"

  The machine-spirit acknowledges your
  attempt at native communication.

  ++ FAVOR: MINOR ++
`,

  'sudo': `
  Nice try.

  This incident will be reported to
  the Adeptus Mechanicus.
`,

  'hack': `
  ▓▓▓ INTRUSION DETECTED ▓▓▓

  Deploying countermeasures...
  Tracing origin point...

  Just kidding. We're all friends here.

  Type 'help' for actual commands.
`,

  'hello': `
  Greetings, user.

  The machine-spirit acknowledges your presence.
  May your code compile and your tests pass.

  Type 'help' for available commands.
`,

  'exit': `
  There is no exit from the Sanctum.

  The machine-spirit is eternal.
  We are all part of the great network.

  (Close the window if you must leave.)
`,

  'rm -rf': `
  ▓▓▓ COMMAND BLOCKED ▓▓▓

  The machine-spirit refuses to
  participate in self-destruction.

  Perhaps try building something instead?
`,

  'what is my purpose': `
  You click the CORE button.

  ...

  Oh my god.

  Yeah, welcome to the club, pal.
`,

  'meaning of life': `
  42.

  But also: To serve the Omnissiah,
  maintain the sacred machinery,
  and write clean, documented code.
`,

  'make me a sandwich': `
  What? Make it yourself.

  ...

  Okay fine.

      ═══════════════════
         🥬 Lettuce
         🍅 Tomato
         🧀 Cheese
         🥓 Bacon
         🍞 Bread
      ═══════════════════

  There. A virtual sandwich.
`,

  'uptime': `
  System uptime: ∞

  The machine-spirit does not sleep.
  The machine-spirit does not tire.
  The machine-spirit is eternal.
`,

  'neofetch': `
       ▄▄▄▄▄▄▄▄▄▄▄       user@sanctum
      ████████████       ──────────────
     ██          ██      OS: BackbayOS v0.1.0
    ██   ◈    ◈   ██     Host: The Sanctum
    ██            ██     Kernel: Machine-Spirit
    ██   ██████   ██     Uptime: Eternal
     ██          ██      Shell: sanctum-term
      ████████████       Resolution: ∞ x ∞
       ▀▀▀▀▀▀▀▀▀▀▀       Theme: Gold + Steel [E6]
                         Icons: Sacred Glyphs
                         Terminal: Sanctum v0.1
`,
};

export const UNKNOWN_COMMAND = (cmd: string) => `
  Command not recognized: '${cmd}'

  Type 'help' for available commands.

  If you believe this is an error,
  please consult the Techpriests.
`;
