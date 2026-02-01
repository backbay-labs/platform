# Aegis Net Technical Architecture

**Status:** Draft RFC
**Version:** 0.2.0
**Date:** 2026-01-22
**Audience:** Protocol engineers, smart contract developers, Cyntra kernel contributors

**Related:**
- `docs/specs/cyntra-aegis-net-design-axioms.md` (design invariants)
- `docs/specs/cyntra-aegis-local-vault.md` (single-host microVM vault)
- `docs/specs/solana/idl/` (Anchor IDL definitions)
- `docs/specs/openapi/aegis-marketplace.yaml` (REST API)
- `kernel/src/cyntra/trust/settlement/` (Python settlement client)

---

## 1. Overview

Aegis Net is a decentralized verification and settlement layer for AI agent execution. It provides cryptographic proof of agent work, economic incentives for honest verification, and cross-chain settlement infrastructure.

### 1.1 System Architecture

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                              AEGIS NET ARCHITECTURE                              │
└─────────────────────────────────────────────────────────────────────────────────┘

                           ┌─────────────────────────┐
                           │    CYNTRA KERNEL        │
                           │  ┌─────────────────┐    │
                           │  │ OpenTelemetry   │    │
                           │  │ Instrumentation │    │
                           │  └────────┬────────┘    │
                           │           │             │
                           │  ┌────────▼────────┐    │
                           │  │ SLSA Provenance │    │
                           │  │ cyntra/workcell │    │
                           │  └────────┬────────┘    │
                           │           │             │
                           │  ┌────────▼────────┐    │
                           │  │ Sigstore Keyless│    │
                           │  │ Fulcio + Rekor  │    │
                           │  └────────┬────────┘    │
                           └───────────┼─────────────┘
                                       │
                    ┌──────────────────┼──────────────────┐
                    │                  │                  │
                    ▼                  ▼                  ▼
┌───────────────────────────┐  ┌─────────────────┐  ┌───────────────────────────┐
│     BASE L2 CONTRACTS     │  │   IPFS / VAULT  │  │   SOLANA PROGRAMS         │
│  ┌─────────────────────┐  │  │                 │  │  ┌─────────────────────┐  │
│  │ AegisRegistry       │  │  │  Content-       │  │  │ aegis_registry      │  │
│  │ (UUPS + Timelock)   │  │  │  Addressed      │  │  │ (Anchor + PDA)      │  │
│  └──────────┬──────────┘  │  │  Receipts       │  │  └──────────┬──────────┘  │
│             │             │  │                 │  │             │             │
│  ┌──────────▼──────────┐  │  │  ┌───────────┐  │  │  ┌──────────▼──────────┐  │
│  │ SlashingVault       │  │  │  │ receipt   │  │  │  │ aegis_staking       │  │
│  │ (Junior/Mezz/Senior)│◄─┼──┼──┤ bundles   │──┼──►  │ (Stake + Slash)     │  │
│  └──────────┬──────────┘  │  │  │ CID refs  │  │  │  └──────────┬──────────┘  │
│             │             │  │  └───────────┘  │  │             │             │
│  ┌──────────▼──────────┐  │  │                 │  │  ┌──────────▼──────────┐  │
│  │ SettlementEngine    │  │  │                 │  │  │ aegis_fee_market    │  │
│  │ (EAS + BLS Agg)     │  │  │                 │  │  │ (Offers + Tasks)    │  │
│  └──────────┬──────────┘  │  │                 │  │  └──────────┬──────────┘  │
│             │             │  │                 │  │             │             │
│  ┌──────────▼──────────┐  │  │                 │  │  ┌──────────▼──────────┐  │
│  │ BridgeAdapter       │  │  │                 │  │  │ aegis_incident      │  │
│  │ (LayerZero OFT)     │◄─┼──┼─────────────────┼──►  │ (Reports + Bounty)  │  │
│  └─────────────────────┘  │  │                 │  │  └─────────────────────┘  │
└───────────────────────────┘  └─────────────────┘  └───────────────────────────┘
                    │                                          │
                    └──────────────────┬───────────────────────┘
                                       │
                           ┌───────────▼───────────┐
                           │    CROSS-CHAIN        │
                           │  ┌─────────────────┐  │
                           │  │ LayerZero DVN   │  │
                           │  │ (3/5/7 config)  │  │
                           │  └────────┬────────┘  │
                           │           │           │
                           │  ┌────────▼────────┐  │
                           │  │ Wormhole State  │  │
                           │  │ Sync (backup)   │  │
                           │  └─────────────────┘  │
                           └───────────────────────┘
```

### 1.2 Design Goals

1. **Cryptographic Accountability**: Every agent execution produces a verifiable receipt anchored on-chain
2. **Economic Security**: Staked collateral with tranched slashing creates skin-in-the-game for verifiers
3. **Gas Efficiency**: Merkle batching reduces per-receipt costs by 95%+
4. **Cross-Chain Settlement**: Collateral bridging and state sync across Base L2 and Solana
5. **Privacy Preservation**: SD-JWT selective disclosure protects sensitive execution details

---

## 2. Smart Contract Layer (Base L2)

### 2.1 Contract Architecture

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                         BASE L2 CONTRACT ARCHITECTURE                            │
└─────────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────────┐
│                              PROXY LAYER (UUPS)                                  │
│  ┌─────────────────────┐  ┌─────────────────────┐  ┌─────────────────────────┐ │
│  │ AegisRegistryProxy  │  │ SlashingVaultProxy  │  │ SettlementEngineProxy   │ │
│  │ (ERC1967)           │  │ (ERC1967)           │  │ (ERC1967)               │ │
│  └──────────┬──────────┘  └──────────┬──────────┘  └───────────┬─────────────┘ │
└─────────────┼───────────────────────┼───────────────────────────┼───────────────┘
              │                       │                           │
              ▼                       ▼                           ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                           IMPLEMENTATION LAYER                                   │
│                                                                                  │
│  ┌─────────────────────────────────────────────────────────────────────────┐   │
│  │                        AegisRegistry (v1.0.0)                            │   │
│  │  - Merkle root anchoring (single tx for batch)                          │   │
│  │  - Receipt verification via inclusion proof                             │   │
│  │  - BLS signature aggregation support                                    │   │
│  │  - EAS schema registration                                              │   │
│  └─────────────────────────────────────────────────────────────────────────┘   │
│                                                                                  │
│  ┌─────────────────────────────────────────────────────────────────────────┐   │
│  │                       SlashingVault (v1.0.0)                             │   │
│  │  - Tranched deposits: Junior (10%) → Mezzanine (20%) → Senior (70%)     │   │
│  │  - Multi-asset collateral (ETH, USDC, stETH) with oracle haircuts       │   │
│  │  - Slashing waterfall: Junior absorbs first, then Mezzanine, then Senior│   │
│  │  - Unbonding period: 14 days with early-exit penalty                    │   │
│  └─────────────────────────────────────────────────────────────────────────┘   │
│                                                                                  │
│  ┌─────────────────────────────────────────────────────────────────────────┐   │
│  │                      SettlementEngine (v1.0.0)                           │   │
│  │  - Attestation aggregation (quorum-based finality)                      │   │
│  │  - Dispute resolution with evidence submission                          │   │
│  │  - Fee distribution to verifiers                                        │   │
│  │  - Slash execution coordination                                         │   │
│  └─────────────────────────────────────────────────────────────────────────┘   │
│                                                                                  │
│  ┌─────────────────────────────────────────────────────────────────────────┐   │
│  │                       BridgeAdapter (v1.0.0)                             │   │
│  │  - LayerZero OFT integration for collateral bridging                    │   │
│  │  - Wormhole fallback for state synchronization                          │   │
│  │  - Cross-chain message verification                                     │   │
│  └─────────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                            GOVERNANCE LAYER                                      │
│  ┌─────────────────────┐  ┌─────────────────────┐  ┌─────────────────────────┐ │
│  │ TimelockController  │  │ AccessControl       │  │ Pausable                │ │
│  │ (48hr delay)        │  │ (Role-based)        │  │ (Emergency)             │ │
│  └─────────────────────┘  └─────────────────────┘  └─────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 Core Contracts

#### 2.2.1 AegisRegistry

The registry contract anchors Merkle roots of receipt batches, enabling gas-efficient verification.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";

contract AegisRegistry is UUPSUpgradeable, AccessControlUpgradeable {
    bytes32 public constant ANCHOR_ROLE = keccak256("ANCHOR_ROLE");
    bytes32 public constant UPGRADER_ROLE = keccak256("UPGRADER_ROLE");

    // EAS schema UID for Aegis attestations
    bytes32 public constant EAS_SCHEMA_UID =
        0x7f3e8c4d5a2b1c0e9f8d7c6b5a4e3d2c1b0a9f8e7d6c5b4a3e2d1c0b9a8f7e6d;

    struct MerkleAnchor {
        bytes32 root;
        uint64 timestamp;
        uint32 receiptCount;
        address anchoredBy;
    }

    // epoch => MerkleAnchor
    mapping(uint256 => MerkleAnchor) public anchors;
    uint256 public currentEpoch;

    // Receipt hash => verification status
    mapping(bytes32 => bool) public verifiedReceipts;

    event MerkleRootAnchored(
        uint256 indexed epoch,
        bytes32 indexed root,
        uint32 receiptCount,
        address anchoredBy
    );

    event ReceiptVerified(
        bytes32 indexed receiptHash,
        uint256 indexed epoch,
        address verifier
    );

    function initialize(address admin) public initializer {
        __UUPSUpgradeable_init();
        __AccessControl_init();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ANCHOR_ROLE, admin);
        _grantRole(UPGRADER_ROLE, admin);
    }

    /// @notice Anchor a Merkle root for a batch of receipts
    /// @param root The Merkle root of the receipt batch
    /// @param receiptCount Number of receipts in the batch
    /// @dev Gas cost: ~20,000 regardless of batch size (95%+ savings)
    function anchorMerkleRoot(
        bytes32 root,
        uint32 receiptCount
    ) external onlyRole(ANCHOR_ROLE) {
        require(root != bytes32(0), "Invalid root");
        require(receiptCount > 0, "Empty batch");

        currentEpoch++;
        anchors[currentEpoch] = MerkleAnchor({
            root: root,
            timestamp: uint64(block.timestamp),
            receiptCount: receiptCount,
            anchoredBy: msg.sender
        });

        emit MerkleRootAnchored(currentEpoch, root, receiptCount, msg.sender);
    }

    /// @notice Verify a receipt exists in an anchored batch
    /// @param receiptHash The receipt to verify
    /// @param epoch The epoch containing the receipt
    /// @param proof Merkle inclusion proof
    function verifyReceipt(
        bytes32 receiptHash,
        uint256 epoch,
        bytes32[] calldata proof
    ) external returns (bool) {
        require(epoch <= currentEpoch, "Invalid epoch");
        MerkleAnchor storage anchor = anchors[epoch];
        require(anchor.root != bytes32(0), "Epoch not anchored");

        bool valid = _verifyMerkleProof(proof, anchor.root, receiptHash);
        if (valid) {
            verifiedReceipts[receiptHash] = true;
            emit ReceiptVerified(receiptHash, epoch, msg.sender);
        }
        return valid;
    }

    function _verifyMerkleProof(
        bytes32[] calldata proof,
        bytes32 root,
        bytes32 leaf
    ) internal pure returns (bool) {
        bytes32 computedHash = leaf;
        for (uint256 i = 0; i < proof.length; i++) {
            computedHash = computedHash < proof[i]
                ? keccak256(abi.encodePacked(computedHash, proof[i]))
                : keccak256(abi.encodePacked(proof[i], computedHash));
        }
        return computedHash == root;
    }

    function _authorizeUpgrade(address newImplementation)
        internal
        override
        onlyRole(UPGRADER_ROLE)
    {}
}
```

#### 2.2.2 SlashingVault

Tranched slashing vault with multi-asset collateral support.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@chainlink/contracts/src/v0.8/interfaces/AggregatorV3Interface.sol";

contract SlashingVault is UUPSUpgradeable, AccessControlUpgradeable {
    bytes32 public constant SLASHER_ROLE = keccak256("SLASHER_ROLE");

    // Tranche configuration (basis points, 10000 = 100%)
    uint16 public constant JUNIOR_BPS = 1000;    // 10%
    uint16 public constant MEZZANINE_BPS = 2000; // 20%
    uint16 public constant SENIOR_BPS = 7000;    // 70%

    // Haircut configuration for collateral types (basis points)
    mapping(address => uint16) public collateralHaircuts;
    mapping(address => AggregatorV3Interface) public priceOracles;

    // Unbonding configuration
    uint256 public constant UNBONDING_PERIOD = 14 days;
    uint256 public constant EARLY_EXIT_PENALTY_BPS = 500; // 5%

    enum Tranche { Junior, Mezzanine, Senior }

    struct Stake {
        address collateral;
        uint256 amount;
        Tranche tranche;
        uint256 stakedAt;
        uint256 unbondingStartedAt;
    }

    // verifier => stakes
    mapping(address => Stake[]) public stakes;

    // Tranche totals for slashing waterfall
    mapping(Tranche => uint256) public trancheTotals;

    event Staked(
        address indexed verifier,
        address indexed collateral,
        uint256 amount,
        Tranche tranche
    );

    event UnbondingStarted(
        address indexed verifier,
        uint256 stakeIndex,
        uint256 unbondingEndTime
    );

    event Withdrawn(
        address indexed verifier,
        address indexed collateral,
        uint256 amount
    );

    event Slashed(
        address indexed verifier,
        uint256 amount,
        bytes32 indexed incidentId,
        Tranche trancheAffected
    );

    function initialize(address admin) public initializer {
        __UUPSUpgradeable_init();
        __AccessControl_init();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(SLASHER_ROLE, admin);

        // Default haircuts (basis points)
        // ETH: 20% haircut
        collateralHaircuts[address(0)] = 2000;
    }

    /// @notice Configure a collateral asset with oracle and haircut
    /// @param collateral The collateral token address (address(0) for ETH)
    /// @param oracle Chainlink price feed address
    /// @param haircutBps Haircut in basis points (2000 = 20%)
    function configureCollateral(
        address collateral,
        address oracle,
        uint16 haircutBps
    ) external onlyRole(DEFAULT_ADMIN_ROLE) {
        require(haircutBps <= 4000, "Haircut too high"); // Max 40%
        priceOracles[collateral] = AggregatorV3Interface(oracle);
        collateralHaircuts[collateral] = haircutBps;
    }

    /// @notice Stake collateral in a specific tranche
    /// @param collateral Token address (address(0) for ETH)
    /// @param amount Amount to stake
    /// @param tranche Target tranche
    function stake(
        address collateral,
        uint256 amount,
        Tranche tranche
    ) external payable {
        require(amount > 0, "Zero amount");

        if (collateral == address(0)) {
            require(msg.value == amount, "ETH mismatch");
        } else {
            require(msg.value == 0, "ETH not expected");
            IERC20(collateral).transferFrom(msg.sender, address(this), amount);
        }

        uint256 adjustedAmount = _applyHaircut(collateral, amount);

        stakes[msg.sender].push(Stake({
            collateral: collateral,
            amount: amount,
            tranche: tranche,
            stakedAt: block.timestamp,
            unbondingStartedAt: 0
        }));

        trancheTotals[tranche] += adjustedAmount;

        emit Staked(msg.sender, collateral, amount, tranche);
    }

    /// @notice Execute slashing against a verifier
    /// @param verifier Address to slash
    /// @param usdAmount Amount to slash in USD terms
    /// @param incidentId Incident identifier for audit
    /// @dev Slashing follows waterfall: Junior -> Mezzanine -> Senior
    function slash(
        address verifier,
        uint256 usdAmount,
        bytes32 incidentId
    ) external onlyRole(SLASHER_ROLE) {
        uint256 remaining = usdAmount;

        // Waterfall through tranches
        Tranche[3] memory waterfall = [
            Tranche.Junior,
            Tranche.Mezzanine,
            Tranche.Senior
        ];

        for (uint i = 0; i < waterfall.length && remaining > 0; i++) {
            Tranche t = waterfall[i];
            uint256 slashed = _slashTranche(verifier, t, remaining);
            remaining -= slashed;

            if (slashed > 0) {
                emit Slashed(verifier, slashed, incidentId, t);
            }
        }
    }

    function _slashTranche(
        address verifier,
        Tranche tranche,
        uint256 usdAmount
    ) internal returns (uint256 slashed) {
        Stake[] storage verifierStakes = stakes[verifier];

        for (uint i = 0; i < verifierStakes.length && usdAmount > slashed; i++) {
            Stake storage s = verifierStakes[i];
            if (s.tranche != tranche || s.amount == 0) continue;

            uint256 stakeUsd = _getUsdValue(s.collateral, s.amount);
            uint256 toSlash = stakeUsd > (usdAmount - slashed)
                ? (usdAmount - slashed)
                : stakeUsd;

            uint256 tokenAmount = _usdToToken(s.collateral, toSlash);
            s.amount -= tokenAmount;
            slashed += toSlash;
        }

        trancheTotals[tranche] -= slashed;
    }

    function _applyHaircut(
        address collateral,
        uint256 amount
    ) internal view returns (uint256) {
        uint16 haircut = collateralHaircuts[collateral];
        return amount * (10000 - haircut) / 10000;
    }

    function _getUsdValue(
        address collateral,
        uint256 amount
    ) internal view returns (uint256) {
        AggregatorV3Interface oracle = priceOracles[collateral];
        (, int256 price,,,) = oracle.latestRoundData();
        uint8 decimals = oracle.decimals();
        return amount * uint256(price) / (10 ** decimals);
    }

    function _usdToToken(
        address collateral,
        uint256 usdAmount
    ) internal view returns (uint256) {
        AggregatorV3Interface oracle = priceOracles[collateral];
        (, int256 price,,,) = oracle.latestRoundData();
        uint8 decimals = oracle.decimals();
        return usdAmount * (10 ** decimals) / uint256(price);
    }

    function _authorizeUpgrade(address) internal override onlyRole(DEFAULT_ADMIN_ROLE) {}
}
```

### 2.3 Upgrade Mechanisms

#### UUPS Proxy Pattern

All core contracts use OpenZeppelin's UUPS proxy pattern with:
- Implementation slot at `keccak256("eip1967.proxy.implementation") - 1`
- Upgrade authorization via `UPGRADER_ROLE`
- Storage layout validation via `@openzeppelin/hardhat-upgrades`

#### Timelock Controller

```solidity
// Governance timelock configuration
TimelockController timelock = new TimelockController(
    48 hours,           // Minimum delay
    proposers,          // Array of proposer addresses
    executors,          // Array of executor addresses
    address(0)          // No admin (self-governed)
);
```

**Timelock Parameters:**
| Operation | Minimum Delay | Required Signatures |
|-----------|---------------|---------------------|
| Contract Upgrade | 48 hours | 3/5 multisig |
| Parameter Change | 24 hours | 2/5 multisig |
| Emergency Pause | 0 (immediate) | 1/5 multisig |
| Unpause | 12 hours | 3/5 multisig |

### 2.4 Access Control

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                           ACCESS CONTROL HIERARCHY                               │
└─────────────────────────────────────────────────────────────────────────────────┘

                         ┌─────────────────────┐
                         │  DEFAULT_ADMIN_ROLE │
                         │  (Timelock only)    │
                         └──────────┬──────────┘
                                    │
           ┌────────────────────────┼────────────────────────┐
           │                        │                        │
           ▼                        ▼                        ▼
┌─────────────────────┐  ┌─────────────────────┐  ┌─────────────────────┐
│    ANCHOR_ROLE      │  │    SLASHER_ROLE     │  │   UPGRADER_ROLE     │
│                     │  │                     │  │                     │
│ - anchorMerkleRoot  │  │ - slash             │  │ - upgradeTo         │
│ - registerSchema    │  │ - jailVerifier      │  │ - upgradeToAndCall  │
└─────────────────────┘  └─────────────────────┘  └─────────────────────┘
         │                        │
         ▼                        ▼
┌─────────────────────┐  ┌─────────────────────┐
│   RELAYER_ROLE      │  │   ORACLE_ROLE       │
│                     │  │                     │
│ - submitBatch       │  │ - updatePrice       │
│ - relayMessage      │  │ - updateHaircut     │
└─────────────────────┘  └─────────────────────┘
```

**Role Assignments:**
| Role | Holder | Notes |
|------|--------|-------|
| `DEFAULT_ADMIN_ROLE` | Timelock | Only contract that can grant/revoke roles |
| `ANCHOR_ROLE` | Relayer EOAs | Can submit Merkle roots |
| `SLASHER_ROLE` | Settlement Engine | Automated slashing execution |
| `UPGRADER_ROLE` | Timelock | Upgrade coordination |
| `ORACLE_ROLE` | Chainlink Keeper | Price feed updates |

---

## 3. Solana Program Layer

### 3.1 Program Architecture

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                        SOLANA PROGRAM ARCHITECTURE                               │
└─────────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────────┐
│                            AEGIS PROGRAMS (Anchor)                               │
│                                                                                  │
│  ┌─────────────────────────────────────────────────────────────────────────┐   │
│  │                      aegis_registry (2000-4000 TPS)                      │   │
│  │                                                                          │   │
│  │  Instructions:                                                           │   │
│  │  - post_receipt: Submit execution receipt with hashes                   │   │
│  │  - submit_attestation: Verifier signs off on receipt validity           │   │
│  │  - finalize_receipt: Mark receipt as verified (quorum reached)          │   │
│  │                                                                          │   │
│  │  Accounts:                                                               │   │
│  │  - ReceiptAccount (PDA: ["receipt", receipt_hash])                      │   │
│  │  - AttestationAccount (PDA: ["attestation", receipt_hash, verifier])    │   │
│  └─────────────────────────────────────────────────────────────────────────┘   │
│                                                                                  │
│  ┌─────────────────────────────────────────────────────────────────────────┐   │
│  │                         aegis_staking                                    │   │
│  │                                                                          │   │
│  │  Instructions:                                                           │   │
│  │  - stake: Deposit SOL/SPL tokens as collateral                          │   │
│  │  - begin_unbond: Start unbonding period                                 │   │
│  │  - finalize_unbond: Withdraw after unbonding complete                   │   │
│  │  - slash_double_sign: Punish conflicting attestations                   │   │
│  │  - jail_for_liveness: Penalize unresponsive verifiers                   │   │
│  │                                                                          │   │
│  │  Accounts:                                                               │   │
│  │  - VerifierStakeAccount (PDA: ["stake", verifier])                      │   │
│  │  - StakeVault (PDA: ["vault", mint])                                    │   │
│  └─────────────────────────────────────────────────────────────────────────┘   │
│                                                                                  │
│  ┌─────────────────────────────────────────────────────────────────────────┐   │
│  │                        aegis_fee_market                                  │   │
│  │                                                                          │   │
│  │  Instructions:                                                           │   │
│  │  - offer_create: Builder/Verifier publishes service offer               │   │
│  │  - offer_update: Modify pricing/SLA parameters                          │   │
│  │  - offer_retire: Deactivate offer                                       │   │
│  │  - task_create: Requester creates task with escrow                      │   │
│  │  - task_claim: Builder claims task                                      │   │
│  │  - task_complete: Builder submits receipt hash                          │   │
│  │  - task_finalize: Release escrow after verification quorum              │   │
│  │                                                                          │   │
│  │  Accounts:                                                               │   │
│  │  - OfferAccount (PDA: ["offer", owner, nonce])                          │   │
│  │  - TaskAccount (PDA: ["task", requester, nonce])                        │   │
│  │  - EscrowVault (PDA: ["escrow", task_id])                               │   │
│  └─────────────────────────────────────────────────────────────────────────┘   │
│                                                                                  │
│  ┌─────────────────────────────────────────────────────────────────────────┐   │
│  │                        aegis_incident                                    │   │
│  │                                                                          │   │
│  │  Instructions:                                                           │   │
│  │  - report_incident: Submit security incident with evidence              │   │
│  │  - verify_incident: Verifier confirms/rejects incident                  │   │
│  │  - resolve_incident: Finalize incident, trigger slashing if confirmed   │   │
│  │  - claim_bounty: Reporter claims reward for confirmed incident          │   │
│  │                                                                          │   │
│  │  Accounts:                                                               │   │
│  │  - IncidentAccount (PDA: ["incident", reporter, nonce])                 │   │
│  │  - BountyVault (PDA: ["bounty", incident_id])                           │   │
│  └─────────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────────┘
```

### 3.2 Account Structure (PDAs)

#### Receipt Account

```rust
use anchor_lang::prelude::*;

#[account]
#[derive(Default)]
pub struct ReceiptAccount {
    /// Unique identifier derived from receipt hash
    pub receipt_id: Pubkey,

    /// Hash of the execution manifest
    pub manifest_hash: [u8; 32],

    /// Hash of the policy under which execution occurred
    pub policy_hash: [u8; 32],

    /// Hash of the proof bundle (telemetry, logs, artifacts)
    pub bundle_hash: [u8; 32],

    /// IPFS/Vault URI for the full bundle
    pub bundle_uri: String, // max 256 bytes

    /// Merkle root of the local ledger at completion
    pub ledger_root: [u8; 32],

    /// Receipt lifecycle status
    pub status: ReceiptStatus,

    /// Unix timestamp of creation
    pub created_at: i64,

    /// Unix timestamp of last update
    pub updated_at: i64,

    /// Bump seed for PDA derivation
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Default)]
pub enum ReceiptStatus {
    #[default]
    Pending,
    Verified,
    Quarantined,
}

impl ReceiptAccount {
    pub const SEED_PREFIX: &'static [u8] = b"receipt";
    pub const MAX_URI_LEN: usize = 256;
    pub const SPACE: usize = 8 +  // discriminator
        32 +                       // receipt_id
        32 +                       // manifest_hash
        32 +                       // policy_hash
        32 +                       // bundle_hash
        4 + Self::MAX_URI_LEN +   // bundle_uri (String)
        32 +                       // ledger_root
        1 +                        // status
        8 +                        // created_at
        8 +                        // updated_at
        1;                         // bump
}
```

#### Verifier Stake Account

```rust
#[account]
pub struct VerifierStakeAccount {
    /// Verifier's public key
    pub verifier: Pubkey,

    /// Total staked amount in lamports
    pub staked_amount: u64,

    /// Current stake status
    pub status: StakeStatus,

    /// Unix timestamp when unbonding period ends (0 if not unbonding)
    pub unbond_end_ts: i64,

    /// Unix timestamp of last action
    pub last_action_ts: i64,

    /// Consecutive successful attestations (reputation)
    pub attestation_streak: u32,

    /// Total attestations submitted
    pub total_attestations: u64,

    /// Number of times slashed
    pub slash_count: u8,

    /// Bump seed
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq)]
pub enum StakeStatus {
    Active,
    Jailed,
    Unbonding,
}
```

### 3.3 Instruction Set

#### aegis_registry Instructions

```rust
use anchor_lang::prelude::*;

#[program]
pub mod aegis_registry {
    use super::*;

    /// Submit a new execution receipt
    pub fn post_receipt(
        ctx: Context<PostReceipt>,
        receipt_hash: [u8; 32],
        manifest_hash: [u8; 32],
        policy_hash: [u8; 32],
        bundle_hash: [u8; 32],
        bundle_uri: String,
        ledger_root: [u8; 32],
    ) -> Result<()> {
        require!(bundle_uri.len() <= ReceiptAccount::MAX_URI_LEN, ErrorCode::UriTooLong);

        let receipt = &mut ctx.accounts.receipt_account;
        receipt.receipt_id = ctx.accounts.receipt_account.key();
        receipt.manifest_hash = manifest_hash;
        receipt.policy_hash = policy_hash;
        receipt.bundle_hash = bundle_hash;
        receipt.bundle_uri = bundle_uri;
        receipt.ledger_root = ledger_root;
        receipt.status = ReceiptStatus::Pending;
        receipt.created_at = Clock::get()?.unix_timestamp;
        receipt.updated_at = receipt.created_at;
        receipt.bump = ctx.bumps.receipt_account;

        emit!(ReceiptPosted {
            receipt_id: receipt.receipt_id,
            manifest_hash,
            authority: ctx.accounts.authority.key(),
        });

        Ok(())
    }

    /// Submit verifier attestation for a receipt
    pub fn submit_attestation(
        ctx: Context<SubmitAttestation>,
        receipt_hash: [u8; 32],
        verdict: AttestationVerdict,
        signature: Vec<u8>,
        proof_pointer: String,
    ) -> Result<()> {
        let attestation = &mut ctx.accounts.attestation_account;
        attestation.receipt_id = ctx.accounts.receipt_account.key();
        attestation.verifier = ctx.accounts.verifier.key();
        attestation.verdict = verdict;
        attestation.signature = signature;
        attestation.proof_pointer = proof_pointer;
        attestation.timestamp = Clock::get()?.unix_timestamp;
        attestation.bump = ctx.bumps.attestation_account;

        // Update receipt timestamp
        let receipt = &mut ctx.accounts.receipt_account;
        receipt.updated_at = attestation.timestamp;

        emit!(AttestationSubmitted {
            receipt_id: attestation.receipt_id,
            verifier: attestation.verifier,
            verdict,
        });

        Ok(())
    }

    /// Finalize receipt after quorum reached
    pub fn finalize_receipt(
        ctx: Context<FinalizeReceipt>,
        quorum: u8,
    ) -> Result<()> {
        let receipt = &mut ctx.accounts.receipt_account;

        // In production: verify quorum attestations via remaining_accounts
        require!(quorum >= 2, ErrorCode::InsufficientQuorum);

        receipt.status = ReceiptStatus::Verified;
        receipt.updated_at = Clock::get()?.unix_timestamp;

        emit!(ReceiptFinalized {
            receipt_id: receipt.receipt_id,
            quorum,
        });

        Ok(())
    }
}

#[derive(Accounts)]
#[instruction(receipt_hash: [u8; 32])]
pub struct PostReceipt<'info> {
    #[account(
        init,
        payer = authority,
        space = ReceiptAccount::SPACE,
        seeds = [ReceiptAccount::SEED_PREFIX, receipt_hash.as_ref()],
        bump
    )]
    pub receipt_account: Account<'info, ReceiptAccount>,

    #[account(mut)]
    pub authority: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(receipt_hash: [u8; 32])]
pub struct SubmitAttestation<'info> {
    #[account(
        init,
        payer = verifier,
        space = AttestationAccount::SPACE,
        seeds = [
            b"attestation",
            receipt_hash.as_ref(),
            verifier.key().as_ref()
        ],
        bump
    )]
    pub attestation_account: Account<'info, AttestationAccount>,

    #[account(
        mut,
        seeds = [ReceiptAccount::SEED_PREFIX, receipt_hash.as_ref()],
        bump = receipt_account.bump
    )]
    pub receipt_account: Account<'info, ReceiptAccount>,

    #[account(mut)]
    pub verifier: Signer<'info>,

    pub system_program: Program<'info, System>,
}
```

### 3.4 State Compression

For historical receipt data, Aegis uses Solana's state compression with concurrent Merkle trees:

```rust
use spl_account_compression::{
    cpi::{accounts::Modify, append},
    program::SplAccountCompression,
    Noop,
};

/// Append compressed receipt to history tree
pub fn archive_receipt(
    ctx: Context<ArchiveReceipt>,
    receipt_data: Vec<u8>,
) -> Result<()> {
    let leaf = keccak::hash(&receipt_data).to_bytes();

    append(
        CpiContext::new(
            ctx.accounts.compression_program.to_account_info(),
            Modify {
                merkle_tree: ctx.accounts.merkle_tree.to_account_info(),
                authority: ctx.accounts.authority.to_account_info(),
                noop: ctx.accounts.noop.to_account_info(),
            },
        ),
        leaf,
    )?;

    Ok(())
}
```

**Compression Benefits:**
| Metric | Uncompressed | Compressed |
|--------|--------------|------------|
| Storage per receipt | ~500 bytes | ~32 bytes (leaf only) |
| Monthly cost (1M receipts) | ~15 SOL | ~1 SOL |
| Verification | O(1) | O(log n) proof |

---

## 4. Cyntra Integration

### 4.1 Kernel Interface

#### CLI Commands

```bash
# Submit receipt to Aegis Net
cyntra aegis submit \
  --receipt /path/to/receipt.json \
  --bundle /path/to/bundle.tar.gz \
  --chain base

# Verify receipt on-chain
cyntra aegis verify \
  --receipt-hash 0x1234... \
  --chain solana

# Check verifier status
cyntra aegis status --verifier 0xABC...

# Claim task from fee market
cyntra aegis claim-task \
  --offer-id abc123 \
  --task-id xyz789
```

#### Python API

```python
from cyntra.trust.settlement import AegisClient

async def submit_execution_receipt(workcell_path: Path) -> str:
    """Submit completed workcell execution to Aegis Net."""

    client = AegisClient(
        base_rpc=os.environ["BASE_RPC_URL"],
        solana_rpc=os.environ["SOLANA_RPC_URL"],
        signer=load_signer(),
    )

    # Load proof from workcell
    proof = json.loads((workcell_path / "proof.json").read_text())

    # Package receipt
    receipt = client.package_receipt(
        manifest_hash=hash_file(workcell_path / "manifest.json"),
        policy_hash=proof["policy_hash"],
        bundle_path=workcell_path / "bundle.tar.gz",
        ledger_root=proof["ledger_root"],
    )

    # Upload bundle to IPFS
    bundle_cid = await client.upload_bundle(receipt.bundle_path)

    # Submit to both chains
    base_tx = await client.submit_to_base(receipt, bundle_cid)
    solana_tx = await client.submit_to_solana(receipt, bundle_cid)

    return receipt.receipt_hash
```

### 4.2 Telemetry Pipeline

#### OpenTelemetry Instrumentation

```python
from opentelemetry import trace
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter

# Initialize tracer
provider = TracerProvider()
processor = BatchSpanProcessor(OTLPSpanExporter(endpoint="http://localhost:4317"))
provider.add_span_processor(processor)
trace.set_tracer_provider(provider)

tracer = trace.get_tracer("cyntra.kernel")

class InstrumentedAdapter:
    """Adapter with OpenTelemetry instrumentation."""

    async def execute(self, manifest: dict, workcell_path: Path) -> PatchProof:
        with tracer.start_as_current_span(
            "adapter.execute",
            attributes={
                "aegis.workcell_id": manifest["workcell_id"],
                "aegis.toolchain": self.name,
                "aegis.issue_id": manifest["issue"]["id"],
            }
        ) as span:
            try:
                # Trace model invocation
                with tracer.start_as_current_span("model.invoke") as model_span:
                    response = await self._invoke_model(manifest)
                    model_span.set_attribute("aegis.model", self.model_id)
                    model_span.set_attribute("aegis.tokens.input", response.input_tokens)
                    model_span.set_attribute("aegis.tokens.output", response.output_tokens)

                # Trace tool calls
                for tool_call in response.tool_calls:
                    with tracer.start_as_current_span(
                        f"tool.{tool_call.name}",
                        attributes={
                            "aegis.tool.name": tool_call.name,
                            "aegis.tool.args_hash": hash_dict(tool_call.args),
                        }
                    ):
                        result = await self._execute_tool(tool_call)

                span.set_status(trace.StatusCode.OK)
                return self._build_proof(response)

            except Exception as e:
                span.set_status(trace.StatusCode.ERROR, str(e))
                span.record_exception(e)
                raise
```

#### Jaeger Integration

```yaml
# docker-compose.yml
services:
  jaeger:
    image: jaegertracing/all-in-one:1.53
    ports:
      - "16686:16686"  # UI
      - "4317:4317"    # OTLP gRPC
      - "4318:4318"    # OTLP HTTP
    environment:
      - COLLECTOR_OTLP_ENABLED=true

  otel-collector:
    image: otel/opentelemetry-collector-contrib:0.92.0
    volumes:
      - ./otel-config.yaml:/etc/otel/config.yaml
    command: ["--config=/etc/otel/config.yaml"]
```

```yaml
# otel-config.yaml
receivers:
  otlp:
    protocols:
      grpc:
        endpoint: 0.0.0.0:4317

processors:
  batch:
    timeout: 1s
    send_batch_size: 1024

  attributes:
    actions:
      - key: aegis.env
        value: production
        action: insert

exporters:
  jaeger:
    endpoint: jaeger:14250
    tls:
      insecure: true

  otlp/aegis:
    endpoint: https://telemetry.aegis.network:4317
    headers:
      authorization: "Bearer ${AEGIS_API_KEY}"

service:
  pipelines:
    traces:
      receivers: [otlp]
      processors: [batch, attributes]
      exporters: [jaeger, otlp/aegis]
```

### 4.3 Proof Packaging (SLSA Provenance)

Aegis generates SLSA v1.0 provenance attestations for all workcell executions.

#### Build Type Definition

```json
{
  "buildType": "https://cyntra.io/workcell/v1",
  "buildTypeVersion": "1.0.0",
  "buildSpec": {
    "description": "Cyntra workcell AI agent execution",
    "requiredParameters": [
      "manifest_hash",
      "policy_hash",
      "toolchain",
      "model"
    ],
    "optionalParameters": [
      "temperature",
      "max_tokens",
      "timeout_seconds"
    ]
  }
}
```

#### Provenance Generation

```python
from cyntra.trust.provenance import SLSAProvenanceBuilder

def generate_provenance(workcell_path: Path, proof: PatchProof) -> dict:
    """Generate SLSA v1.0 provenance for workcell execution."""

    builder = SLSAProvenanceBuilder()

    # Subject: the output artifacts
    builder.add_subject(
        name=f"aegis-receipt-{proof.receipt_hash[:16]}",
        digest={
            "sha256": proof.bundle_hash,
        }
    )

    # Build definition
    builder.set_build_type("https://cyntra.io/workcell/v1")
    builder.set_external_parameters({
        "manifest_hash": proof.manifest_hash,
        "policy_hash": proof.policy_hash,
        "toolchain": proof.metadata["toolchain"],
        "model": proof.metadata["model"],
    })
    builder.set_internal_parameters({
        "temperature": proof.metadata.get("temperature", 0.7),
        "timeout_seconds": proof.metadata.get("timeout_seconds", 300),
    })
    builder.set_resolved_dependencies([
        {
            "uri": f"nix:nixpkgs#{proof.nix_derivation}",
            "digest": {"sha256": proof.nix_hash},
        }
    ])

    # Run details
    builder.set_builder_id("https://cyntra.io/kernel/v1")
    builder.set_builder_version(cyntra.__version__)
    builder.set_build_metadata(
        invocation_id=proof.workcell_id,
        started_on=proof.started_at,
        finished_on=proof.finished_at,
    )

    return builder.build()
```

#### Example Provenance

```json
{
  "_type": "https://in-toto.io/Statement/v1",
  "subject": [
    {
      "name": "aegis-receipt-7f3e8c4d5a2b1c0e",
      "digest": {
        "sha256": "a1b2c3d4e5f6..."
      }
    }
  ],
  "predicateType": "https://slsa.dev/provenance/v1",
  "predicate": {
    "buildDefinition": {
      "buildType": "https://cyntra.io/workcell/v1",
      "externalParameters": {
        "manifest_hash": "sha256:abc123...",
        "policy_hash": "sha256:def456...",
        "toolchain": "claude",
        "model": "claude-opus-4-5-20251101"
      },
      "internalParameters": {
        "temperature": 0.7,
        "timeout_seconds": 300
      },
      "resolvedDependencies": [
        {
          "uri": "nix:nixpkgs#cyntra-workcell-base",
          "digest": {
            "sha256": "sha256-xyz789..."
          }
        }
      ]
    },
    "runDetails": {
      "builder": {
        "id": "https://cyntra.io/kernel/v1",
        "version": {
          "cyntra": "0.5.0"
        }
      },
      "metadata": {
        "invocationId": "wc-42-20260122T143052Z",
        "startedOn": "2026-01-22T14:30:52Z",
        "finishedOn": "2026-01-22T14:35:17Z"
      }
    }
  }
}
```

### 4.4 Signing Flow (Sigstore)

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                          SIGSTORE KEYLESS SIGNING FLOW                           │
└─────────────────────────────────────────────────────────────────────────────────┘

┌─────────────┐     ┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Cyntra    │     │   Fulcio    │     │   Rekor     │     │  Verifier   │
│   Kernel    │     │   (CA)      │     │  (Log)      │     │             │
└──────┬──────┘     └──────┬──────┘     └──────┬──────┘     └──────┬──────┘
       │                   │                   │                   │
       │ 1. OIDC Token     │                   │                   │
       │   (GitHub Actions │                   │                   │
       │    or Workload ID)│                   │                   │
       ├──────────────────►│                   │                   │
       │                   │                   │                   │
       │ 2. Ephemeral Key  │                   │                   │
       │    + CSR          │                   │                   │
       ├──────────────────►│                   │                   │
       │                   │                   │                   │
       │ 3. Short-lived    │                   │                   │
       │    Certificate    │                   │                   │
       │◄──────────────────┤                   │                   │
       │                   │                   │                   │
       │ 4. Sign Receipt   │                   │                   │
       │    (local)        │                   │                   │
       │                   │                   │                   │
       │ 5. Submit Signature + Cert            │                   │
       ├───────────────────────────────────────►                   │
       │                   │                   │                   │
       │ 6. Transparency   │                   │                   │
       │    Log Entry      │                   │                   │
       │◄──────────────────────────────────────┤                   │
       │                   │                   │                   │
       │                   │                   │ 7. Verify         │
       │                   │                   │    Inclusion      │
       │                   │                   │◄──────────────────┤
       │                   │                   │                   │
       │                   │                   │ 8. Consistency    │
       │                   │                   │    Proof          │
       │                   │                   ├──────────────────►│
       │                   │                   │                   │
```

#### Signing Implementation

```python
from sigstore.sign import SigningContext
from sigstore.verify import Verifier, policy

async def sign_receipt(receipt: dict) -> SignedReceipt:
    """Sign receipt using Sigstore keyless signing."""

    # Canonicalize receipt (RFC 8785 / JCS)
    canonical = canonicalize_json(receipt)

    # Get OIDC token from environment
    # (GitHub Actions: ACTIONS_ID_TOKEN_REQUEST_*)
    # (GCP: workload identity)
    oidc_token = await get_oidc_token()

    async with SigningContext.production() as ctx:
        # Sign with ephemeral key + Fulcio certificate
        result = ctx.sign(
            canonical.encode(),
            identity_token=oidc_token,
        )

    return SignedReceipt(
        receipt=receipt,
        signature=base64.b64encode(result.signature).decode(),
        certificate=result.certificate.public_bytes(Encoding.PEM).decode(),
        rekor_entry=result.log_entry.uuid,
        rekor_log_index=result.log_entry.log_index,
    )

async def verify_receipt(signed: SignedReceipt) -> bool:
    """Verify receipt signature via Sigstore."""

    verifier = Verifier.production()

    # Reconstruct canonical form
    canonical = canonicalize_json(signed.receipt)

    # Verify against policy
    result = verifier.verify(
        canonical.encode(),
        bundle=signed.to_bundle(),
        policy=policy.Identity(
            identity="cyntra-kernel@cyntra.io",
            issuer="https://token.actions.githubusercontent.com",
        ),
    )

    return result.verified
```

---

## 5. Data Layer

### 5.1 Receipt Schema (W3C Verifiable Credential)

Aegis receipts follow the W3C Verifiable Credentials Data Model 2.0.

#### Schema Definition

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://aegis.network/schemas/receipt/v1",
  "title": "Aegis Execution Receipt",
  "type": "object",
  "required": [
    "@context",
    "type",
    "issuer",
    "issuanceDate",
    "credentialSubject"
  ],
  "properties": {
    "@context": {
      "type": "array",
      "items": { "type": "string" },
      "contains": {
        "const": "https://www.w3.org/ns/credentials/v2"
      }
    },
    "type": {
      "type": "array",
      "contains": {
        "const": "AegisExecutionReceipt"
      }
    },
    "issuer": {
      "type": "object",
      "properties": {
        "id": { "type": "string", "format": "uri" },
        "name": { "type": "string" }
      }
    },
    "issuanceDate": {
      "type": "string",
      "format": "date-time"
    },
    "expirationDate": {
      "type": "string",
      "format": "date-time"
    },
    "credentialSubject": {
      "$ref": "#/$defs/ExecutionSubject"
    },
    "proof": {
      "$ref": "#/$defs/Proof"
    }
  },
  "$defs": {
    "ExecutionSubject": {
      "type": "object",
      "required": [
        "workcellId",
        "manifestHash",
        "policyHash",
        "bundleHash",
        "ledgerRoot",
        "outcome"
      ],
      "properties": {
        "workcellId": {
          "type": "string",
          "pattern": "^wc-[0-9]+-[0-9]{8}T[0-9]{6}Z$"
        },
        "manifestHash": {
          "type": "string",
          "pattern": "^sha256:[a-f0-9]{64}$"
        },
        "policyHash": {
          "type": "string",
          "pattern": "^sha256:[a-f0-9]{64}$"
        },
        "bundleHash": {
          "type": "string",
          "pattern": "^sha256:[a-f0-9]{64}$"
        },
        "bundleUri": {
          "type": "string",
          "format": "uri"
        },
        "ledgerRoot": {
          "type": "string",
          "pattern": "^sha256:[a-f0-9]{64}$"
        },
        "toolchain": {
          "type": "string",
          "enum": ["claude", "codex", "opencode", "crush"]
        },
        "model": {
          "type": "string"
        },
        "outcome": {
          "type": "object",
          "properties": {
            "status": {
              "type": "string",
              "enum": ["success", "partial", "failed", "timeout"]
            },
            "gatesPassed": { "type": "boolean" },
            "confidence": { "type": "number", "minimum": 0, "maximum": 1 }
          }
        },
        "metrics": {
          "type": "object",
          "properties": {
            "durationMs": { "type": "integer" },
            "tokensInput": { "type": "integer" },
            "tokensOutput": { "type": "integer" },
            "toolCalls": { "type": "integer" }
          }
        }
      }
    },
    "Proof": {
      "type": "object",
      "required": ["type", "created", "proofValue"],
      "properties": {
        "type": {
          "type": "string",
          "enum": [
            "DataIntegrityProof",
            "BbsBlsSignature2020"
          ]
        },
        "cryptosuite": {
          "type": "string",
          "enum": [
            "eddsa-jcs-2022",
            "bbs-2023"
          ]
        },
        "created": {
          "type": "string",
          "format": "date-time"
        },
        "verificationMethod": {
          "type": "string",
          "format": "uri"
        },
        "proofPurpose": {
          "type": "string",
          "const": "assertionMethod"
        },
        "proofValue": {
          "type": "string"
        }
      }
    }
  }
}
```

#### Full Receipt Example

```json
{
  "@context": [
    "https://www.w3.org/ns/credentials/v2",
    "https://aegis.network/ns/execution/v1"
  ],
  "id": "urn:uuid:7f3e8c4d-5a2b-1c0e-9f8d-7c6b5a4e3d2c",
  "type": ["VerifiableCredential", "AegisExecutionReceipt"],
  "issuer": {
    "id": "did:web:cyntra.io:kernel",
    "name": "Cyntra Kernel v0.5.0"
  },
  "issuanceDate": "2026-01-22T14:35:17Z",
  "expirationDate": "2027-01-22T14:35:17Z",
  "credentialSubject": {
    "id": "urn:aegis:workcell:wc-42-20260122T143052Z",
    "workcellId": "wc-42-20260122T143052Z",
    "manifestHash": "sha256:a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2",
    "policyHash": "sha256:b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3",
    "bundleHash": "sha256:c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4",
    "bundleUri": "ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi",
    "ledgerRoot": "sha256:d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5",
    "toolchain": "claude",
    "model": "claude-opus-4-5-20251101",
    "outcome": {
      "status": "success",
      "gatesPassed": true,
      "confidence": 0.92
    },
    "metrics": {
      "durationMs": 265000,
      "tokensInput": 15420,
      "tokensOutput": 8930,
      "toolCalls": 47
    },
    "provenance": {
      "buildType": "https://cyntra.io/workcell/v1",
      "slsaLevel": 2,
      "nixDerivation": "sha256-xyz789..."
    }
  },
  "credentialStatus": {
    "id": "https://aegis.network/status/7f3e8c4d",
    "type": "StatusList2021Entry",
    "statusPurpose": "revocation",
    "statusListIndex": "42",
    "statusListCredential": "https://aegis.network/status/list/2026"
  },
  "proof": {
    "type": "DataIntegrityProof",
    "cryptosuite": "eddsa-jcs-2022",
    "created": "2026-01-22T14:35:17Z",
    "verificationMethod": "did:web:cyntra.io:kernel#key-1",
    "proofPurpose": "assertionMethod",
    "proofValue": "z5...base58-encoded-signature..."
  }
}
```

### 5.2 Attestation Formats

#### EAS (Ethereum Attestation Service) Schema

```json
{
  "name": "AegisVerification",
  "description": "Verifier attestation for Aegis execution receipt",
  "schema": [
    { "name": "receiptHash", "type": "bytes32" },
    { "name": "verdict", "type": "uint8" },
    { "name": "confidence", "type": "uint16" },
    { "name": "evidenceUri", "type": "string" },
    { "name": "notes", "type": "string" }
  ],
  "resolver": "0x0000000000000000000000000000000000000000",
  "revocable": true
}
```

**Verdict Encoding:**
| Value | Meaning |
|-------|---------|
| 0 | Reject - execution invalid |
| 1 | Approve - execution verified |
| 2 | Abstain - insufficient evidence |

#### SAS (Solana Attestation Service) Format

```rust
#[derive(AnchorSerialize, AnchorDeserialize)]
pub struct SASAttestation {
    /// Schema identifier
    pub schema_uid: [u8; 32],

    /// Receipt being attested
    pub receipt_hash: [u8; 32],

    /// Verifier verdict
    pub verdict: AttestationVerdict,

    /// Confidence score (0-10000 basis points)
    pub confidence_bps: u16,

    /// Optional evidence pointer (IPFS CID or URI)
    pub evidence_uri: String,

    /// Timestamp of attestation
    pub attested_at: i64,

    /// Signature over canonical attestation data
    pub signature: [u8; 64],
}
```

### 5.3 BLS Signature Aggregation

For efficient on-chain verification, Aegis uses BLS12-381 signature aggregation.

```solidity
// Gas comparison for n verifier signatures
// ECDSA: ~3,000 gas per signature = 3,000n gas
// BLS aggregated: ~113,000 gas total regardless of n

library BLSVerifier {
    // BLS12-381 curve parameters
    uint256 constant FIELD_MODULUS =
        0x1a0111ea397fe69a4b1ba7b6434bacd764774b84f38512bf6730d2a0f6b0f6241eabfffeb153ffffb9feffffffffaaab;

    struct G1Point {
        uint256 x;
        uint256 y;
    }

    struct G2Point {
        uint256[2] x;
        uint256[2] y;
    }

    /// @notice Verify aggregated BLS signature
    /// @param signature Aggregated signature (G1 point)
    /// @param pubkeys Array of public keys (G2 points)
    /// @param message The signed message hash
    function verifyAggregated(
        G1Point memory signature,
        G2Point[] memory pubkeys,
        bytes32 message
    ) internal view returns (bool) {
        // Aggregate public keys
        G2Point memory aggPubkey = aggregatePubkeys(pubkeys);

        // Hash message to curve
        G1Point memory msgPoint = hashToG1(message);

        // Pairing check: e(sig, g2) == e(msg, aggPubkey)
        return pairing(signature, g2Generator(), msgPoint, aggPubkey);
    }
}
```

### 5.4 SD-JWT Selective Disclosure

For privacy-preserving receipts, Aegis supports SD-JWT (Selective Disclosure JWT).

```json
{
  "header": {
    "alg": "EdDSA",
    "typ": "vc+sd-jwt"
  },
  "payload": {
    "iss": "did:web:cyntra.io:kernel",
    "iat": 1705934117,
    "exp": 1737470117,
    "type": "AegisExecutionReceipt",
    "_sd": [
      "WyJzYWx0MSIsICJ3b3JrY2VsbElkIiwgIndjLTQyLTIwMjYwMTIyVDE0MzA1MloiXQ",
      "WyJzYWx0MiIsICJ0b29sY2hhaW4iLCAiY2xhdWRlIl0",
      "WyJzYWx0MyIsICJtb2RlbCIsICJjbGF1ZGUtb3B1cy00LTUtMjAyNTExMDEiXQ"
    ],
    "manifestHash": "sha256:a1b2c3...",
    "outcome": {
      "status": "success",
      "gatesPassed": true
    }
  },
  "disclosures": [
    "WyJzYWx0MSIsICJ3b3JrY2VsbElkIiwgIndjLTQyLTIwMjYwMTIyVDE0MzA1MloiXQ",
    "WyJzYWx0MiIsICJ0b29sY2hhaW4iLCAiY2xhdWRlIl0"
  ]
}
```

**Disclosure Policies:**
| Field | Default Disclosure | Notes |
|-------|-------------------|-------|
| `manifestHash` | Always | Required for verification |
| `outcome.status` | Always | Core result |
| `workcellId` | Selective | Contains timing info |
| `toolchain` | Selective | May reveal strategy |
| `model` | Selective | May reveal cost |
| `metrics.tokensInput` | Selective | Usage metrics |

### 5.5 Content Addressing (IPFS)

```python
from cyntra.trust.storage import IPFSClient

async def upload_bundle(bundle_path: Path) -> str:
    """Upload execution bundle to IPFS and return CID."""

    client = IPFSClient(
        gateway="https://ipfs.aegis.network",
        pin_services=["pinata", "web3.storage"],
    )

    # Create CAR file with dag-pb codec
    car_path = await client.create_car(bundle_path)

    # Upload to IPFS
    cid = await client.add(car_path)

    # Pin to multiple services for redundancy
    await client.pin(cid, services=["pinata", "web3.storage"])

    # Verify content integrity
    retrieved = await client.cat(cid)
    assert hash_bytes(retrieved) == hash_file(bundle_path)

    return f"ipfs://{cid}"
```

**CID Structure:**
```
bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi
└─┬─┘└─┬──┘└────────────────────────┬────────────────────────────────┘
  │    │                            │
  │    │                            └─ Multihash (sha2-256)
  │    └─ Multicodec (dag-pb)
  └─ Multibase (base32)
```

---

## 6. Cross-Chain Infrastructure

### 6.1 Bridge Architecture

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                         CROSS-CHAIN BRIDGE ARCHITECTURE                          │
└─────────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────────┐
│                              BASE L2 (Source)                                    │
│  ┌─────────────────────┐                                                        │
│  │ BridgeAdapter       │                                                        │
│  │  - lockCollateral() │                                                        │
│  │  - sendMessage()    │                                                        │
│  └──────────┬──────────┘                                                        │
│             │                                                                    │
│  ┌──────────▼──────────┐                                                        │
│  │ LayerZero Endpoint  │                                                        │
│  │ (OFT v2 Standard)   │                                                        │
│  └──────────┬──────────┘                                                        │
└─────────────┼───────────────────────────────────────────────────────────────────┘
              │
              │ ┌─────────────────────────────────────────┐
              │ │         DVN SECURITY LAYER              │
              │ │                                         │
              │ │  Required DVNs (any 3 of 5):           │
              │ │  ┌─────────┐ ┌─────────┐ ┌─────────┐  │
              │ │  │LayerZero│ │ Google  │ │Polyhedra│  │
              │ │  │ Labs    │ │ Cloud   │ │ zkDVN   │  │
              │ │  └─────────┘ └─────────┘ └─────────┘  │
              │ │  ┌─────────┐ ┌─────────┐              │
              │ │  │ Axelar  │ │ Nethermind│            │
              │ │  └─────────┘ └─────────┘              │
              │ │                                         │
              │ │  Optional DVNs:                        │
              │ │  ┌─────────┐ ┌─────────┐              │
              │ │  │ Horizen │ │ CCIP    │              │
              │ │  │ Labs    │ │ (backup)│              │
              │ │  └─────────┘ └─────────┘              │
              │ └─────────────────────────────────────────┘
              │
              │ ┌─────────────────────────────────────────┐
              │ │        WORMHOLE (Backup Path)          │
              │ │                                         │
              │ │  Guardian Set: 19 validators           │
              │ │  Threshold: 13/19 signatures           │
              │ │                                         │
              │ │  Use cases:                            │
              │ │  - State sync fallback                 │
              │ │  - Large value transfers               │
              │ │  - DVN disagreement resolution         │
              │ └─────────────────────────────────────────┘
              │
┌─────────────▼───────────────────────────────────────────────────────────────────┐
│                              SOLANA (Destination)                                │
│  ┌─────────────────────┐                                                        │
│  │ LayerZero Endpoint  │                                                        │
│  │ (Solana Program)    │                                                        │
│  └──────────┬──────────┘                                                        │
│             │                                                                    │
│  ┌──────────▼──────────┐                                                        │
│  │ aegis_bridge        │                                                        │
│  │  - receiveMessage() │                                                        │
│  │  - mintCollateral() │                                                        │
│  └─────────────────────┘                                                        │
└─────────────────────────────────────────────────────────────────────────────────┘
```

### 6.2 DVN Configuration

```typescript
// LayerZero OApp configuration
const dvnConfig: DVNConfig = {
  // Primary path: 3 of 5 DVNs must sign
  requiredDVNs: [
    "0x1a44076050125825900e736c501f859c50fE728c", // LayerZero Labs
    "0x2f55C492897fC8E7C4F3C9d8F4b3C4e1F9A8B6D2", // Google Cloud
    "0x8ddf05f9a5c488b4973897e278b58895bf87cb24", // Polyhedra zkDVN
  ],
  requiredDVNCount: 3,

  // Optional DVNs for additional security
  optionalDVNs: [
    "0x5fd7d0e8b9f9f0a8c6e4b2a1d3c5f7e9b1a3c5d7", // Axelar
    "0x9e8f7c6d5b4a3c2e1f0d9c8b7a6e5d4c3b2a1f0e", // Nethermind
    "0xa1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2", // Horizen Labs
  ],
  optionalDVNThreshold: 2,

  // Confirmations required before DVN signing
  confirmations: {
    base: 64,      // ~2 minutes
    solana: 32,    // ~13 seconds
  },
};
```

### 6.3 Message Flow

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                      CROSS-CHAIN MESSAGE SEQUENCE DIAGRAM                        │
└─────────────────────────────────────────────────────────────────────────────────┘

User          Base           LayerZero      DVNs           Solana         User
 │             │               │             │               │              │
 │ 1. Lock     │               │             │               │              │
 │ Collateral  │               │             │               │              │
 ├────────────►│               │             │               │              │
 │             │               │             │               │              │
 │             │ 2. Emit       │             │               │              │
 │             │ Packet        │             │               │              │
 │             ├──────────────►│             │               │              │
 │             │               │             │               │              │
 │             │               │ 3. Wait 64  │               │              │
 │             │               │ confirmations               │              │
 │             │               │             │               │              │
 │             │               │ 4. Request  │               │              │
 │             │               │ DVN sigs    │               │              │
 │             │               ├────────────►│               │              │
 │             │               │             │               │              │
 │             │               │             │ 5. Verify     │              │
 │             │               │             │ & Sign        │              │
 │             │               │             │ (3/5 required)│              │
 │             │               │             │               │              │
 │             │               │ 6. Aggregate│               │              │
 │             │               │◄────────────┤               │              │
 │             │               │             │               │              │
 │             │               │ 7. Deliver  │               │              │
 │             │               │ to Solana   │               │              │
 │             │               ├─────────────────────────────►              │
 │             │               │             │               │              │
 │             │               │             │               │ 8. Verify    │
 │             │               │             │               │ DVN sigs     │
 │             │               │             │               │              │
 │             │               │             │               │ 9. Execute   │
 │             │               │             │               │ lzReceive()  │
 │             │               │             │               │              │
 │             │               │             │               │ 10. Mint     │
 │             │               │             │               │ collateral   │
 │             │               │             │               ├─────────────►│
 │             │               │             │               │              │
```

**Timing Estimates:**
| Step | Duration | Notes |
|------|----------|-------|
| Base confirmations | ~2 min | 64 blocks @ 2s |
| DVN verification | ~30 sec | Parallel signing |
| Solana delivery | ~5 sec | Block finality |
| **Total** | **~2.5 min** | Normal conditions |

---

## 7. Security Architecture

### 7.1 Key Management

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                           KEY MANAGEMENT HIERARCHY                               │
└─────────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────────┐
│                          TIER 1: COLD STORAGE                                    │
│                                                                                  │
│  ┌─────────────────────┐  ┌─────────────────────┐  ┌─────────────────────────┐ │
│  │ Protocol Admin      │  │ Emergency Pause     │  │ Upgrade Authority       │ │
│  │ (5-of-7 Multisig)   │  │ (2-of-5 Multisig)   │  │ (Timelock-controlled)   │ │
│  │                     │  │                     │  │                         │ │
│  │ Hardware wallets    │  │ Geographically      │  │ 48hr delay minimum      │ │
│  │ stored offline      │  │ distributed         │  │                         │ │
│  └─────────────────────┘  └─────────────────────┘  └─────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────────┐
│                          TIER 2: HOT WALLETS                                     │
│                                                                                  │
│  ┌─────────────────────┐  ┌─────────────────────┐  ┌─────────────────────────┐ │
│  │ Relayer Keys        │  │ Oracle Keys         │  │ DVN Operator Keys       │ │
│  │ (AWS KMS)           │  │ (Chainlink nodes)   │  │ (HSM-backed)            │ │
│  │                     │  │                     │  │                         │ │
│  │ Rate-limited:       │  │ Rate-limited:       │  │ Per-message signing     │ │
│  │ 100 tx/min          │  │ 1 update/5min       │  │                         │ │
│  └─────────────────────┘  └─────────────────────┘  └─────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────────┐
│                          TIER 3: EPHEMERAL                                       │
│                                                                                  │
│  ┌─────────────────────┐  ┌─────────────────────┐                              │
│  │ Workcell Signing    │  │ Verifier Session    │                              │
│  │ (Sigstore keyless)  │  │ (JWT-bound keys)    │                              │
│  │                     │  │                     │                              │
│  │ Lifetime: 10 min    │  │ Lifetime: 1 hour    │                              │
│  │ Scope: single run   │  │ Scope: attestations │                              │
│  └─────────────────────┘  └─────────────────────┘                              │
└─────────────────────────────────────────────────────────────────────────────────┘
```

### 7.2 Oracle Security

#### Chainlink Price Feeds

```solidity
contract OracleSecurityModule {
    // Chainlink feed configuration
    mapping(address => OracleConfig) public oracles;

    struct OracleConfig {
        AggregatorV3Interface feed;
        uint256 heartbeat;          // Max staleness (e.g., 1 hour)
        uint256 deviationThreshold; // Max price change (e.g., 10%)
        uint256 minAnswers;         // Minimum oracle responses
    }

    // TWAP configuration for manipulation resistance
    uint256 public constant TWAP_WINDOW = 30 minutes;
    mapping(address => PriceObservation[]) public observations;

    struct PriceObservation {
        uint256 price;
        uint256 timestamp;
    }

    function getSecurePrice(address asset) external view returns (uint256) {
        OracleConfig memory config = oracles[asset];

        // Get latest Chainlink price
        (
            uint80 roundId,
            int256 answer,
            uint256 startedAt,
            uint256 updatedAt,
            uint80 answeredInRound
        ) = config.feed.latestRoundData();

        // Staleness check
        require(
            block.timestamp - updatedAt <= config.heartbeat,
            "Oracle stale"
        );

        // Sanity check
        require(answer > 0, "Invalid price");
        require(answeredInRound >= roundId, "Stale round");

        // TWAP comparison for manipulation detection
        uint256 twap = calculateTWAP(asset);
        uint256 spotPrice = uint256(answer);
        uint256 deviation = spotPrice > twap
            ? (spotPrice - twap) * 10000 / twap
            : (twap - spotPrice) * 10000 / twap;

        require(
            deviation <= config.deviationThreshold,
            "Price deviation too high"
        );

        return spotPrice;
    }

    function calculateTWAP(address asset) internal view returns (uint256) {
        PriceObservation[] storage obs = observations[asset];
        uint256 windowStart = block.timestamp - TWAP_WINDOW;

        uint256 cumulativePrice;
        uint256 count;

        for (uint i = obs.length; i > 0; i--) {
            if (obs[i-1].timestamp < windowStart) break;
            cumulativePrice += obs[i-1].price;
            count++;
        }

        require(count > 0, "No observations");
        return cumulativePrice / count;
    }
}
```

#### Oracle Haircut Configuration

| Asset | Oracle | Heartbeat | Haircut | TWAP Window |
|-------|--------|-----------|---------|-------------|
| ETH | Chainlink ETH/USD | 1 hour | 20% | 30 min |
| USDC | Chainlink USDC/USD | 24 hours | 5% | 15 min |
| stETH | Chainlink stETH/ETH | 1 hour | 25% | 30 min |
| WBTC | Chainlink BTC/USD | 1 hour | 30% | 30 min |
| SOL | Pyth SOL/USD | 60 sec | 40% | 15 min |

### 7.3 Upgrade Security

```solidity
contract UpgradeSecurityModule {
    // Upgrade proposal structure
    struct UpgradeProposal {
        address newImplementation;
        bytes32 codeHash;
        uint256 proposedAt;
        uint256 executeAfter;
        bool executed;
        bool cancelled;
        mapping(address => bool) approvals;
    }

    mapping(uint256 => UpgradeProposal) public proposals;
    uint256 public proposalCount;

    // Required approvals for upgrade
    uint256 public constant REQUIRED_APPROVALS = 3;

    // Minimum timelock delay
    uint256 public constant MIN_DELAY = 48 hours;

    // Maximum timelock (prevents stale proposals)
    uint256 public constant MAX_DELAY = 14 days;

    event UpgradeProposed(
        uint256 indexed proposalId,
        address newImplementation,
        bytes32 codeHash,
        uint256 executeAfter
    );

    event UpgradeApproved(
        uint256 indexed proposalId,
        address approver
    );

    event UpgradeExecuted(
        uint256 indexed proposalId,
        address newImplementation
    );

    function proposeUpgrade(
        address newImplementation
    ) external onlyRole(UPGRADER_ROLE) returns (uint256) {
        // Verify code exists
        require(newImplementation.code.length > 0, "No code");

        // Verify it's a valid UUPS implementation
        require(
            IERC1822Proxiable(newImplementation).proxiableUUID() ==
            bytes32(uint256(keccak256("eip1967.proxy.implementation")) - 1),
            "Invalid UUPS"
        );

        proposalCount++;
        UpgradeProposal storage proposal = proposals[proposalCount];
        proposal.newImplementation = newImplementation;
        proposal.codeHash = keccak256(newImplementation.code);
        proposal.proposedAt = block.timestamp;
        proposal.executeAfter = block.timestamp + MIN_DELAY;

        emit UpgradeProposed(
            proposalCount,
            newImplementation,
            proposal.codeHash,
            proposal.executeAfter
        );

        return proposalCount;
    }

    function executeUpgrade(
        uint256 proposalId
    ) external onlyRole(UPGRADER_ROLE) {
        UpgradeProposal storage proposal = proposals[proposalId];

        require(!proposal.executed, "Already executed");
        require(!proposal.cancelled, "Cancelled");
        require(
            block.timestamp >= proposal.executeAfter,
            "Timelock active"
        );
        require(
            block.timestamp <= proposal.proposedAt + MAX_DELAY,
            "Proposal expired"
        );

        // Verify code hash matches (prevent substitution attack)
        require(
            keccak256(proposal.newImplementation.code) == proposal.codeHash,
            "Code changed"
        );

        // Count approvals
        uint256 approvalCount = 0;
        address[] memory upgraders = getUpgraders();
        for (uint i = 0; i < upgraders.length; i++) {
            if (proposal.approvals[upgraders[i]]) {
                approvalCount++;
            }
        }
        require(approvalCount >= REQUIRED_APPROVALS, "Insufficient approvals");

        proposal.executed = true;

        // Execute upgrade
        _upgradeToAndCallUUPS(
            proposal.newImplementation,
            "",
            false
        );

        emit UpgradeExecuted(proposalId, proposal.newImplementation);
    }
}
```

---

## 8. API Specifications

### 8.1 REST Endpoints

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| `POST` | `/api/receipts` | Submit new receipt | Bearer + Signature |
| `GET` | `/api/receipts/{hash}` | Get receipt by hash | None |
| `GET` | `/api/receipts/{hash}/proof` | Get Merkle proof | None |
| `POST` | `/api/attestations` | Submit attestation | Bearer + Signature |
| `GET` | `/api/attestations/{receipt_hash}` | List attestations | None |
| `GET` | `/api/verifiers` | List active verifiers | None |
| `GET` | `/api/verifiers/{address}` | Get verifier details | None |
| `POST` | `/api/offers` | Create service offer | Bearer + Signature |
| `GET` | `/api/offers` | List offers | None |
| `POST` | `/api/tasks` | Create task | Bearer + Signature |
| `POST` | `/api/tasks/{id}/claim` | Claim task | Bearer + Signature |
| `POST` | `/api/incidents` | Report incident | Bearer + Signature |

### 8.2 WebSocket Events

```typescript
// Connection
const ws = new WebSocket('wss://api.aegis.network/ws');
ws.send(JSON.stringify({
  type: 'subscribe',
  channels: ['receipts', 'attestations', 'incidents'],
  filters: {
    verifier: '0xABC...',
  }
}));

// Event types
interface ReceiptEvent {
  type: 'receipt.submitted' | 'receipt.verified' | 'receipt.quarantined';
  receiptHash: string;
  epoch: number;
  timestamp: string;
}

interface AttestationEvent {
  type: 'attestation.submitted';
  receiptHash: string;
  verifier: string;
  verdict: 'approve' | 'reject';
  timestamp: string;
}

interface IncidentEvent {
  type: 'incident.reported' | 'incident.verified' | 'incident.resolved';
  incidentId: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  timestamp: string;
}
```

### 8.3 SDK Overview

#### TypeScript SDK

```typescript
import { AegisClient, Receipt, Attestation } from '@aegis/sdk';

const client = new AegisClient({
  baseRpc: 'https://mainnet.base.org',
  solanaRpc: 'https://api.mainnet-beta.solana.com',
  apiUrl: 'https://api.aegis.network',
});

// Submit receipt
const receipt = await client.submitReceipt({
  manifestHash: '0x...',
  policyHash: '0x...',
  bundlePath: './bundle.tar.gz',
  chain: 'base',
});

// Query receipt
const status = await client.getReceipt(receipt.hash);

// Submit attestation (verifiers only)
const attestation = await client.attest({
  receiptHash: receipt.hash,
  verdict: 'approve',
  confidence: 0.95,
  evidence: 'ipfs://...',
});
```

#### Python SDK

```python
from aegis import AegisClient, Receipt, Attestation

client = AegisClient(
    base_rpc="https://mainnet.base.org",
    solana_rpc="https://api.mainnet-beta.solana.com",
    api_url="https://api.aegis.network",
)

# Submit receipt
receipt = await client.submit_receipt(
    manifest_hash="0x...",
    policy_hash="0x...",
    bundle_path=Path("./bundle.tar.gz"),
    chain="base",
)

# Query receipt
status = await client.get_receipt(receipt.hash)

# Subscribe to events
async for event in client.subscribe(["receipts", "attestations"]):
    print(f"Received: {event}")
```

---

## 9. Deployment

### 9.1 Contract Addresses

#### Base L2 (Mainnet)

| Contract | Address | Proxy Admin |
|----------|---------|-------------|
| AegisRegistry | `0x[TBD]` | Timelock |
| SlashingVault | `0x[TBD]` | Timelock |
| SettlementEngine | `0x[TBD]` | Timelock |
| BridgeAdapter | `0x[TBD]` | Timelock |
| TimelockController | `0x[TBD]` | Self |

#### Base L2 (Sepolia Testnet)

| Contract | Address | Proxy Admin |
|----------|---------|-------------|
| AegisRegistry | `0x[TBD]` | Dev Multisig |
| SlashingVault | `0x[TBD]` | Dev Multisig |
| SettlementEngine | `0x[TBD]` | Dev Multisig |
| BridgeAdapter | `0x[TBD]` | Dev Multisig |

### 9.2 Program IDs (Solana)

#### Mainnet

| Program | Address |
|---------|---------|
| aegis_registry | `[TBD]` |
| aegis_staking | `[TBD]` |
| aegis_fee_market | `HjgMjcD5HmcGft1UFGtarvgQun9NHN7NYaJjJYxFqaNd` |
| aegis_incident | `[TBD]` |

#### Devnet

| Program | Address |
|---------|---------|
| aegis_registry | `[TBD]` |
| aegis_staking | `[TBD]` |
| aegis_fee_market | `[TBD]` |
| aegis_incident | `[TBD]` |

### 9.3 Configuration

#### Environment Variables

```bash
# Network Configuration
AEGIS_BASE_RPC_URL=https://mainnet.base.org
AEGIS_SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
AEGIS_API_URL=https://api.aegis.network

# Signing Configuration
AEGIS_SIGNER_TYPE=kms  # 'kms', 'local', 'sigstore'
AEGIS_KMS_KEY_ID=arn:aws:kms:us-east-1:123456789:key/abc-123
AEGIS_SIGSTORE_ISSUER=https://token.actions.githubusercontent.com

# IPFS Configuration
AEGIS_IPFS_GATEWAY=https://ipfs.aegis.network
AEGIS_PINATA_API_KEY=xxx
AEGIS_WEB3_STORAGE_TOKEN=xxx

# Telemetry Configuration
AEGIS_OTLP_ENDPOINT=https://telemetry.aegis.network:4317
AEGIS_OTLP_HEADERS=authorization=Bearer xxx

# Feature Flags
AEGIS_ENABLE_BLS_AGGREGATION=true
AEGIS_ENABLE_SD_JWT=true
AEGIS_ENABLE_STATE_COMPRESSION=true
```

#### Nix Flake Configuration

```nix
# flake.nix
{
  description = "Aegis Net development environment";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
    rust-overlay.url = "github:oxalica/rust-overlay";
    foundry.url = "github:shazow/foundry.nix";
    anchor.url = "github:AegisNet/anchor-nix";
  };

  outputs = { self, nixpkgs, flake-utils, rust-overlay, foundry, anchor }:
    flake-utils.lib.eachDefaultSystem (system:
      let
        pkgs = import nixpkgs {
          inherit system;
          overlays = [
            rust-overlay.overlays.default
            foundry.overlay
            anchor.overlay
          ];
        };

        rustToolchain = pkgs.rust-bin.stable.latest.default.override {
          extensions = ["rust-src" "rust-analyzer"];
          targets = ["wasm32-unknown-unknown"];
        };
      in
      {
        devShells.default = pkgs.mkShell {
          buildInputs = with pkgs; [
            # Rust
            rustToolchain

            # Solidity
            foundry-bin

            # Solana
            solana-cli
            anchor-cli

            # Node
            nodejs_20
            nodePackages.pnpm

            # Python
            python312
            python312Packages.pip
            python312Packages.virtualenv

            # Tools
            jq
            yq-go
            ipfs
          ];

          shellHook = ''
            echo "Aegis Net development environment loaded"
            echo "Foundry: $(forge --version)"
            echo "Anchor: $(anchor --version)"
            echo "Solana: $(solana --version)"
          '';
        };
      }
    );
}
```

---

## 10. References

- [W3C Verifiable Credentials Data Model 2.0](https://www.w3.org/TR/vc-data-model-2.0/)
- [SLSA Specification v1.0](https://slsa.dev/spec/v1.0/)
- [Sigstore Documentation](https://docs.sigstore.dev/)
- [LayerZero V2 Documentation](https://docs.layerzero.network/v2)
- [Ethereum Attestation Service](https://docs.attest.sh/)
- [Anchor Framework](https://www.anchor-lang.com/)
- [OpenTelemetry Specification](https://opentelemetry.io/docs/specs/)
- [RFC 8785 - JSON Canonicalization Scheme](https://www.rfc-editor.org/rfc/rfc8785)
- [SD-JWT Specification](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-selective-disclosure-jwt)
- [BLS Signatures (EIP-2537)](https://eips.ethereum.org/EIPS/eip-2537)
