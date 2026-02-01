/**
 * Glia Firewall Module
 *
 * The firewall enforces Glia's read-only security model.
 * All capability checks should go through this module.
 */

export {
  // Constants
  ALLOWED_CAPABILITIES,
  DENIED_CAPABILITIES,
  // Errors
  CapabilityDeniedError,
  UnknownCapabilityError,
  // Functions
  isAllowed,
  isDenied,
  isKnownCapability,
  assertCapability,
  checkCapability,
  getCapabilityStatus,
  formatCapabilityModel,
} from "./capabilities"
