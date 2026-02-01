// Terminal command responses

import { ASCII_LOGO, ASCII_SKULL, ASCII_MACHINE_SPIRIT, ASCII_DIVIDER_SHORT } from './ascii';

export const WELCOME_MESSAGE = `
${ASCII_LOGO}
${ASCII_DIVIDER_SHORT}
BACKBAY INDUSTRIES // SANCTUM TERMINAL v0.1.0
${ASCII_DIVIDER_SHORT}
Type 'help' for available commands.
`;

export const HELP_TEXT = `
AVAILABLE COMMANDS
${ASCII_DIVIDER_SHORT}

  SYSTEM
    status        System diagnostics and status
    about         About Backbay Industries
    contact       Communication channels
    clear         Clear terminal output
    help          Show this help message

  PROJECTS — PREMIER PLATFORMS
    origin        Origin platform dossier
    medica        Medica platform dossier
    imperium      Imperium platform dossier

  PROJECTS — OPEN SOURCE
    cod3x         Cod3x toolkit dossier
    glia          Glia framework dossier
    aegis         Aegis Net dossier

  APPLICATIONS
    open <app>    Open application (terminal, musicae, baia, play)
    music         Control Musicae [play|pause|next|prev]

  INTERCEPTS
    intercepts    List recent intercepts
    trace <id>    View intercept details
    clearance     Show operator clearance level
    unlocks       Show unlocked items

  ███████         [REDACTED]

${ASCII_DIVIDER_SHORT}
`;

export const STATUS_TEXT = `
${ASCII_MACHINE_SPIRIT}
SYSTEM DIAGNOSTICS
${ASCII_DIVIDER_SHORT}

  CORE SYSTEMS
    Machine Spirit    AWAKENED
    Neural Bridge     CONNECTED
    Void Shields      NOMINAL
    Plasma Conduits   STABLE

  SUBSYSTEMS
    Cogitator Array   OPERATIONAL [Lv.III]
    Memory Banks      87% CAPACITY
    Sensor Grid       ACTIVE
    Comms Array       STANDBY

  ENVIRONMENT
    Threat Level      LOW
    Sanctity Rating   BLESSED
    Incense Levels    OPTIMAL

${ASCII_DIVIDER_SHORT}
STATUS: ALL SYSTEMS NOMINAL
`;

export const ABOUT_TEXT = `
${ASCII_SKULL}
BACKBAY INDUSTRIES
${ASCII_DIVIDER_SHORT}

Backbay Industries is a holding company for digital ventures,
operating at the intersection of technology and the unknown.

We build platforms that power secure, scalable, and resilient
systems for healthcare, identity, enterprise operations, and
open-source collaboration.

Founded: M.XL (2040)
Headquarters: The Sanctum
Classification: PRIVATE

${ASCII_DIVIDER_SHORT}
"In the darkness of the far future, there is only code."
`;

export const CONTACT_TEXT = `
COMMUNICATION CHANNELS
${ASCII_DIVIDER_SHORT}

  OFFICIAL
    contact@backbay.io

  ENCRYPTED
    Signal: @backbay_sanctum
    Keybase: backbay_industries

  ARCHIVES
    github.com/backbay

  ASTROPATHIC
    [CHANNEL RESTRICTED]

${ASCII_DIVIDER_SHORT}
Response time: 24-48 standard hours.
Urgent matters: Use encrypted channels.
`;

// Project dossier summaries for terminal
export const PROJECT_DOSSIERS: Record<string, string> = {
  origin: `
ORIGIN — PREMIER PLATFORM
${ASCII_DIVIDER_SHORT}

Classification: LEVEL-III
Status: ACTIVE DEVELOPMENT

Identity and authentication infrastructure.
A foundational layer for secure digital interactions.

CAPABILITIES:
  • Decentralized identity verification
  • Zero-knowledge proof authentication
  • Cross-platform credential management
  • Enterprise SSO integration

DEPLOYMENT: Alpha Q2 2026

${ASCII_DIVIDER_SHORT}
Use 'open origin' to view full dossier.
`,

  medica: `
MEDICA — PREMIER PLATFORM
${ASCII_DIVIDER_SHORT}

Classification: LEVEL-II
Status: PRODUCTION

Healthcare technology infrastructure connecting
providers, patients, and systems.

CAPABILITIES:
  • HIPAA-compliant data exchange
  • Clinical decision support
  • Patient engagement platform
  • Provider network management

DEPLOYMENT: 12 Healthcare Networks

${ASCII_DIVIDER_SHORT}
Use 'open medica' to view full dossier.
`,

  imperium: `
IMPERIUM — PREMIER PLATFORM
${ASCII_DIVIDER_SHORT}

Classification: LEVEL-IV
Status: INTERNAL DEPLOYMENT

Strategic command platform for enterprise operations.
Centralized control for distributed systems.

CAPABILITIES:
  • Real-time operational dashboards
  • Automated incident response
  • Resource allocation optimization
  • Compliance monitoring

DEPLOYMENT: Internal Only (Pending External)

${ASCII_DIVIDER_SHORT}
Use 'open imperium' to view full dossier.
`,

  cod3x: `
COD3X — OPEN SOURCE
${ASCII_DIVIDER_SHORT}

Classification: PUBLIC
Status: ACTIVE

Development toolkit for building secure,
auditable applications.

COMPONENTS:
  • Cryptographic primitives library
  • Secure coding linters/analyzers
  • Audit trail generation tools
  • Compliance doc generators

REPOSITORY: github.com/backbay/cod3x

${ASCII_DIVIDER_SHORT}
Use 'open cod3x' to view full dossier.
`,

  glia: `
GLIA — OPEN SOURCE
${ASCII_DIVIDER_SHORT}

Classification: PUBLIC
Status: ACTIVE

Framework for building interconnected AI systems.
Neural bridges for machine collaboration.

COMPONENTS:
  • Agent orchestration framework
  • Inter-model communication protocols
  • Distributed inference coordination
  • Memory and context sharing

REPOSITORY: github.com/backbay/glia

${ASCII_DIVIDER_SHORT}
Use 'open glia' to view full dossier.
`,

  aegis: `
AEGIS NET — OPEN SOURCE
${ASCII_DIVIDER_SHORT}

Classification: PUBLIC
Status: ACTIVE

Security monitoring and threat detection network.
Shields for the digital realm.

COMPONENTS:
  • Distributed threat intelligence
  • Anomaly detection models
  • Incident response automation
  • Security event correlation

REPOSITORY: github.com/backbay/aegis-net

${ASCII_DIVIDER_SHORT}
Use 'open aegis' to view full dossier.
`,
};
