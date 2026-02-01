-- CreateEnum
CREATE TYPE "TrustTier" AS ENUM ('bronze', 'silver', 'gold');

-- CreateEnum
CREATE TYPE "NodeStatus" AS ENUM ('online', 'offline', 'degraded');

-- CreateEnum
CREATE TYPE "NodeType" AS ENUM ('operator', 'fab', 'verifier', 'relay');

-- CreateEnum
CREATE TYPE "EventCategory" AS ENUM ('MARKET', 'OPS', 'VERIFY', 'SECURITY', 'PLAY');

-- CreateEnum
CREATE TYPE "EventSeverity" AS ENUM ('info', 'warn', 'critical');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('queued', 'running', 'completed', 'blocked', 'quarantine');

-- CreateEnum
CREATE TYPE "JobType" AS ENUM ('render', 'verify', 'anchor', 'export', 'generate');

-- CreateEnum
CREATE TYPE "JobPriority" AS ENUM ('low', 'normal', 'high');

-- CreateEnum
CREATE TYPE "StepStatus" AS ENUM ('pending', 'running', 'completed', 'failed');

-- CreateEnum
CREATE TYPE "GateStatus" AS ENUM ('pass', 'fail', 'pending');

-- CreateEnum
CREATE TYPE "ReceiptStatus" AS ENUM ('pending', 'passed', 'failed');

-- CreateEnum
CREATE TYPE "DisputeStatus" AS ENUM ('pending', 'resolved', 'rejected');

-- CreateEnum
CREATE TYPE "OfferType" AS ENUM ('builder', 'verifier', 'responder');

-- CreateEnum
CREATE TYPE "PriceModel" AS ENUM ('fixed', 'per_minute', 'per_artifact');

-- CreateEnum
CREATE TYPE "OfferStatus" AS ENUM ('active', 'paused', 'retired');

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('open', 'claimed', 'running', 'completed', 'verified', 'settled');

-- CreateEnum
CREATE TYPE "AttestationVerdict" AS ENUM ('approve', 'reject');

-- CreateEnum
CREATE TYPE "ProvidenceListingType" AS ENUM ('sentinel', 'ward', 'responder', 'verifier', 'bounty');

-- CreateEnum
CREATE TYPE "ProvidenceListingStatus" AS ENUM ('draft', 'pending_review', 'active', 'sold', 'delisted');

-- CreateEnum
CREATE TYPE "ProvidenceNodeTrustTier" AS ENUM ('unverified', 'verified', 'staked', 'audited');

-- CreateEnum
CREATE TYPE "ProvidenceAttestationVerdict" AS ENUM ('approve', 'reject');

-- CreateEnum
CREATE TYPE "IncidentSeverity" AS ENUM ('low', 'medium', 'high', 'critical');

-- CreateEnum
CREATE TYPE "IncidentCategory" AS ENUM ('data_exfil', 'policy_violation', 'malicious_patch', 'supply_chain_compromise', 'jailbreak_attempt');

-- CreateEnum
CREATE TYPE "IncidentStatus" AS ENUM ('reported', 'triaged', 'verified', 'resolved', 'paid');

-- CreateEnum
CREATE TYPE "IncidentVerdict" AS ENUM ('confirm', 'reject');

-- CreateEnum
CREATE TYPE "AppType" AS ENUM ('baia', 'musicae', 'canon', 'forge');

-- CreateEnum
CREATE TYPE "CollaboratorRole" AS ENUM ('owner', 'editor', 'reviewer', 'viewer');

-- CreateEnum
CREATE TYPE "ArtifactType" AS ENUM ('image', 'texture', 'sprite_sheet', 'audio', 'stem', 'loop', 'track', 'document', 'script', 'outline', 'component', 'module', 'design_token');

-- CreateEnum
CREATE TYPE "CreatorType" AS ENUM ('human', 'agent');

-- CreateEnum
CREATE TYPE "CreatorRunStatus" AS ENUM ('queued', 'running', 'completed', 'failed', 'cancelled');

-- CreateEnum
CREATE TYPE "ListingType" AS ENUM ('asset', 'blueprint', 'service', 'bundle');

-- CreateEnum
CREATE TYPE "LicenseType" AS ENUM ('personal', 'commercial', 'commercial_resale', 'exclusive', 'custom');

-- CreateEnum
CREATE TYPE "ListingStatus" AS ENUM ('draft', 'pending_review', 'active', 'sold', 'delisted');

-- CreateEnum
CREATE TYPE "VerificationTier" AS ENUM ('L0', 'L1', 'L2', 'L3');

-- CreateEnum
CREATE TYPE "SafetyCheckStatus" AS ENUM ('passed', 'warning', 'failed');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT,
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nodes" (
    "id" TEXT NOT NULL,
    "type" "NodeType" NOT NULL,
    "trustTier" "TrustTier" NOT NULL,
    "status" "NodeStatus" NOT NULL,
    "uptimePercent" DOUBLE PRECISION NOT NULL,
    "joinedAt" TIMESTAMP NOT NULL,
    "runsCompleted" INTEGER NOT NULL,
    "capabilities" TEXT[],
    "policies" TEXT[],
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP NOT NULL,

    CONSTRAINT "nodes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "node_offers" (
    "id" TEXT NOT NULL,
    "nodeId" TEXT NOT NULL,
    "resourceType" TEXT NOT NULL,
    "rate" DOUBLE PRECISION NOT NULL,
    "rateUnit" TEXT NOT NULL,
    "minTerm" TEXT NOT NULL,
    "maxTerm" TEXT NOT NULL,
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP NOT NULL,

    CONSTRAINT "node_offers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "live_events" (
    "eventId" TEXT NOT NULL,
    "category" "EventCategory" NOT NULL,
    "title" TEXT NOT NULL,
    "severity" "EventSeverity" NOT NULL,
    "timestamp" TIMESTAMP NOT NULL,
    "refApp" TEXT NOT NULL,
    "refEntityType" TEXT NOT NULL,
    "refEntityId" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "live_events_pkey" PRIMARY KEY ("eventId")
);

-- CreateTable
CREATE TABLE "receipts" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "nodeId" TEXT NOT NULL,
    "status" "ReceiptStatus" NOT NULL,
    "createdAt" TIMESTAMP NOT NULL,
    "hashes" JSONB NOT NULL,
    "policies" JSONB NOT NULL,
    "gates" JSONB NOT NULL,
    "anchors" JSONB NOT NULL,
    "receiptHash" TEXT,
    "bundleUri" TEXT,
    "ipfsCid" TEXT,
    "easUid" TEXT,
    "canonical" JSONB,
    "updatedAt" TIMESTAMP NOT NULL,

    CONSTRAINT "receipts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "disputes" (
    "id" TEXT NOT NULL,
    "receiptId" TEXT NOT NULL,
    "status" "DisputeStatus" NOT NULL,
    "openedAt" TIMESTAMP NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP NOT NULL,

    CONSTRAINT "disputes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ops_jobs" (
    "id" TEXT NOT NULL,
    "type" "JobType" NOT NULL,
    "status" "JobStatus" NOT NULL,
    "progress" INTEGER NOT NULL,
    "nodeId" TEXT,
    "costEstimate" DOUBLE PRECISION NOT NULL,
    "priority" "JobPriority" NOT NULL,
    "gateStatus" "GateStatus",
    "receiptId" TEXT,
    "kernel_issue_id" TEXT,
    "kernel_run_id" TEXT,
    "kernel_stream_url" TEXT,
    "kernel_ws_url" TEXT,
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP NOT NULL,

    CONSTRAINT "ops_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ops_job_steps" (
    "jobId" TEXT NOT NULL,
    "index" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "status" "StepStatus" NOT NULL,
    "durationMs" INTEGER,
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP NOT NULL,

    CONSTRAINT "ops_job_steps_pkey" PRIMARY KEY ("jobId","index")
);

-- CreateTable
CREATE TABLE "ops_job_logs" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "timestamp" TIMESTAMP NOT NULL,
    "line" TEXT NOT NULL,
    "stream" TEXT,
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ops_job_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "market_offers" (
    "offerId" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "offerType" "OfferType" NOT NULL,
    "capabilitiesHash" TEXT,
    "priceModel" "PriceModel" NOT NULL,
    "price" BIGINT NOT NULL,
    "minStake" BIGINT NOT NULL DEFAULT 0,
    "slaLatencySeconds" INTEGER NOT NULL,
    "maxRuntimeSeconds" INTEGER NOT NULL DEFAULT 3600,
    "policyHashesAllowed" TEXT[],
    "status" "OfferStatus" NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP NOT NULL,

    CONSTRAINT "market_offers_pkey" PRIMARY KEY ("offerId")
);

-- CreateTable
CREATE TABLE "market_tasks" (
    "taskId" TEXT NOT NULL,
    "offerId" TEXT NOT NULL,
    "requester" TEXT NOT NULL,
    "manifestHash" TEXT NOT NULL,
    "policyHash" TEXT NOT NULL,
    "bundleRequirementsHash" TEXT,
    "deadlineTs" BIGINT NOT NULL,
    "escrowAmount" BIGINT NOT NULL,
    "verifierQuorum" INTEGER NOT NULL DEFAULT 2,
    "status" "TaskStatus" NOT NULL DEFAULT 'open',
    "receiptHash" TEXT,
    "bundleUri" TEXT,
    "claimer" TEXT,
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP NOT NULL,

    CONSTRAINT "market_tasks_pkey" PRIMARY KEY ("taskId")
);

-- CreateTable
CREATE TABLE "market_attestations" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "receiptHash" TEXT NOT NULL,
    "verifier" TEXT NOT NULL,
    "verdict" "AttestationVerdict" NOT NULL,
    "proofPointer" TEXT,
    "timestamp" TIMESTAMP NOT NULL,
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "market_attestations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "market_incidents" (
    "incidentId" TEXT NOT NULL,
    "reporter" TEXT NOT NULL,
    "severity" "IncidentSeverity" NOT NULL,
    "category" "IncidentCategory" NOT NULL,
    "policyHash" TEXT,
    "bundleHash" TEXT NOT NULL,
    "bundleUri" TEXT NOT NULL,
    "bounty" BIGINT NOT NULL DEFAULT 0,
    "status" "IncidentStatus" NOT NULL DEFAULT 'reported',
    "envelope" JSONB,
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP NOT NULL,

    CONSTRAINT "market_incidents_pkey" PRIMARY KEY ("incidentId")
);

-- CreateTable
CREATE TABLE "market_incident_verifications" (
    "id" TEXT NOT NULL,
    "incidentId" TEXT NOT NULL,
    "verifier" TEXT,
    "verdict" "IncidentVerdict" NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "market_incident_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "market_decrypt_grants" (
    "id" TEXT NOT NULL,
    "incidentId" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "expiresAt" BIGINT NOT NULL,
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "market_decrypt_grants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspaces" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "universeId" TEXT NOT NULL,
    "spendCapUsd" DOUBLE PRECISION,
    "spendCurrentUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP NOT NULL,

    CONSTRAINT "workspaces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "collaborators" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "CollaboratorRole" NOT NULL,
    "royaltySplitBps" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP NOT NULL,

    CONSTRAINT "collaborators_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projects" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "app" "AppType" NOT NULL,
    "name" TEXT NOT NULL,
    "worldId" TEXT NOT NULL,
    "worldVersion" TEXT NOT NULL DEFAULT '1.0.0',
    "metadata" JSONB,
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP NOT NULL,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "artifacts" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "ArtifactType" NOT NULL,
    "mimeType" TEXT NOT NULL,
    "storageUri" TEXT NOT NULL,
    "sizeBytes" BIGINT NOT NULL,
    "sha256" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "parentId" TEXT,
    "creatorType" "CreatorType" NOT NULL,
    "creatorId" TEXT NOT NULL,
    "creatorName" TEXT NOT NULL,
    "runId" TEXT,
    "mintable" BOOLEAN NOT NULL DEFAULT true,
    "mintedListingId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP NOT NULL,

    CONSTRAINT "artifacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_runs" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "toolchain" TEXT NOT NULL,
    "status" "CreatorRunStatus" NOT NULL,
    "agentId" TEXT NOT NULL,
    "agentName" TEXT NOT NULL,
    "prompt" TEXT,
    "parameters" JSONB,
    "accessScope" TEXT NOT NULL DEFAULT 'project',
    "costUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "receiptHash" TEXT,
    "bundleUri" TEXT,
    "verdict" JSONB,
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP NOT NULL,

    CONSTRAINT "creator_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_run_inputs" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "artifactId" TEXT NOT NULL,

    CONSTRAINT "creator_run_inputs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "listings" (
    "id" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "previewUris" TEXT[],
    "listingType" "ListingType" NOT NULL,
    "licenseType" "LicenseType" NOT NULL,
    "licenseTerms" JSONB,
    "priceAmount" BIGINT NOT NULL,
    "priceCurrency" TEXT NOT NULL,
    "creatorSplits" JSONB NOT NULL,
    "agentProviderBps" INTEGER NOT NULL DEFAULT 0,
    "platformBps" INTEGER NOT NULL DEFAULT 250,
    "resaleRoyaltyBps" INTEGER NOT NULL DEFAULT 0,
    "provenanceSummary" TEXT,
    "provenanceFullUri" TEXT,
    "receiptHash" TEXT,
    "attestationUid" TEXT,
    "solanaPda" TEXT,
    "verificationTier" "VerificationTier" NOT NULL DEFAULT 'L0',
    "createdBy" TEXT NOT NULL,
    "modelsUsed" TEXT[],
    "reproducibility" TEXT,
    "safetyChecks" JSONB,
    "status" "ListingStatus" NOT NULL DEFAULT 'draft',
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP NOT NULL,

    CONSTRAINT "listings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "listing_artifacts" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "artifactId" TEXT NOT NULL,

    CONSTRAINT "listing_artifacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_registry" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "domains" "AppType"[],
    "tasks" TEXT[],
    "priceModel" TEXT NOT NULL,
    "priceUsd" DOUBLE PRECISION NOT NULL,
    "verificationStatus" TEXT NOT NULL DEFAULT 'community',
    "reputationScore" INTEGER NOT NULL DEFAULT 50,
    "reproducibility" TEXT NOT NULL DEFAULT 'non_deterministic',
    "safetyTier" TEXT NOT NULL DEFAULT 'safe',
    "description" TEXT NOT NULL,
    "exampleOutputs" TEXT[],
    "documentationUrl" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP NOT NULL,

    CONSTRAINT "agent_registry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "providence_listings" (
    "id" TEXT NOT NULL,
    "type" "ProvidenceListingType" NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "priceAmount" DECIMAL(18,8) NOT NULL,
    "priceCurrency" TEXT NOT NULL,
    "artifactUri" TEXT NOT NULL,
    "artifactHash" TEXT NOT NULL,
    "metadata" JSONB,
    "status" "ProvidenceListingStatus" NOT NULL DEFAULT 'draft',
    "receiptHash" TEXT,
    "easAttestationId" TEXT,
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP NOT NULL,

    CONSTRAINT "providence_listings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "providence_receipts" (
    "id" TEXT NOT NULL,
    "receiptHash" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "signerNodeId" TEXT NOT NULL,
    "artifactHash" TEXT NOT NULL,
    "metadataHash" TEXT NOT NULL,
    "signature" TEXT NOT NULL,
    "signedAt" TIMESTAMP NOT NULL,
    "merkleSequence" INTEGER NOT NULL,
    "merkleRoot" TEXT,
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "providence_receipts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "providence_nodes" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "publicKey" TEXT NOT NULL,
    "trustTier" "ProvidenceNodeTrustTier" NOT NULL DEFAULT 'unverified',
    "stakeAmount" DECIMAL(18,8),
    "capabilities" TEXT[],
    "revokedAt" TIMESTAMP,
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP NOT NULL,

    CONSTRAINT "providence_nodes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "providence_attestations" (
    "id" TEXT NOT NULL,
    "receiptHash" TEXT NOT NULL,
    "attesterNodeId" TEXT NOT NULL,
    "verdict" "ProvidenceAttestationVerdict" NOT NULL,
    "evidenceHash" TEXT,
    "signature" TEXT NOT NULL,
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "providence_attestations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "providence_artifacts" (
    "id" TEXT NOT NULL,
    "uploaderId" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "sha256" TEXT,
    "expiresAt" TIMESTAMP,
    "uploadedAt" TIMESTAMP,
    "confirmedAt" TIMESTAMP,
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP NOT NULL,

    CONSTRAINT "providence_artifacts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "node_offers_nodeId_idx" ON "node_offers"("nodeId");

-- CreateIndex
CREATE INDEX "live_events_timestamp_idx" ON "live_events"("timestamp");

-- CreateIndex
CREATE INDEX "live_events_category_idx" ON "live_events"("category");

-- CreateIndex
CREATE INDEX "receipts_jobId_idx" ON "receipts"("jobId");

-- CreateIndex
CREATE INDEX "receipts_nodeId_idx" ON "receipts"("nodeId");

-- CreateIndex
CREATE INDEX "receipts_createdAt_idx" ON "receipts"("createdAt");

-- CreateIndex
CREATE INDEX "disputes_receiptId_idx" ON "disputes"("receiptId");

-- CreateIndex
CREATE INDEX "ops_jobs_createdAt_idx" ON "ops_jobs"("createdAt");

-- CreateIndex
CREATE INDEX "ops_jobs_status_idx" ON "ops_jobs"("status");

-- CreateIndex
CREATE INDEX "ops_job_logs_jobId_timestamp_idx" ON "ops_job_logs"("jobId", "timestamp");

-- CreateIndex
CREATE INDEX "market_offers_offerType_idx" ON "market_offers"("offerType");

-- CreateIndex
CREATE INDEX "market_offers_status_idx" ON "market_offers"("status");

-- CreateIndex
CREATE INDEX "market_tasks_offerId_idx" ON "market_tasks"("offerId");

-- CreateIndex
CREATE INDEX "market_tasks_status_idx" ON "market_tasks"("status");

-- CreateIndex
CREATE INDEX "market_attestations_taskId_idx" ON "market_attestations"("taskId");

-- CreateIndex
CREATE INDEX "market_attestations_receiptHash_idx" ON "market_attestations"("receiptHash");

-- CreateIndex
CREATE INDEX "market_incidents_status_idx" ON "market_incidents"("status");

-- CreateIndex
CREATE INDEX "market_incidents_category_idx" ON "market_incidents"("category");

-- CreateIndex
CREATE INDEX "market_incident_verifications_incidentId_idx" ON "market_incident_verifications"("incidentId");

-- CreateIndex
CREATE INDEX "market_decrypt_grants_incidentId_idx" ON "market_decrypt_grants"("incidentId");

-- CreateIndex
CREATE INDEX "workspaces_ownerId_idx" ON "workspaces"("ownerId");

-- CreateIndex
CREATE INDEX "collaborators_workspaceId_idx" ON "collaborators"("workspaceId");

-- CreateIndex
CREATE INDEX "collaborators_userId_idx" ON "collaborators"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "collaborators_workspaceId_userId_key" ON "collaborators"("workspaceId", "userId");

-- CreateIndex
CREATE INDEX "projects_workspaceId_idx" ON "projects"("workspaceId");

-- CreateIndex
CREATE INDEX "projects_app_idx" ON "projects"("app");

-- CreateIndex
CREATE INDEX "artifacts_projectId_idx" ON "artifacts"("projectId");

-- CreateIndex
CREATE INDEX "artifacts_runId_idx" ON "artifacts"("runId");

-- CreateIndex
CREATE INDEX "artifacts_sha256_idx" ON "artifacts"("sha256");

-- CreateIndex
CREATE INDEX "creator_runs_projectId_idx" ON "creator_runs"("projectId");

-- CreateIndex
CREATE INDEX "creator_runs_status_idx" ON "creator_runs"("status");

-- CreateIndex
CREATE INDEX "creator_runs_createdAt_idx" ON "creator_runs"("createdAt");

-- CreateIndex
CREATE INDEX "creator_run_inputs_runId_idx" ON "creator_run_inputs"("runId");

-- CreateIndex
CREATE UNIQUE INDEX "creator_run_inputs_runId_artifactId_key" ON "creator_run_inputs"("runId", "artifactId");

-- CreateIndex
CREATE INDEX "listings_sellerId_idx" ON "listings"("sellerId");

-- CreateIndex
CREATE INDEX "listings_status_idx" ON "listings"("status");

-- CreateIndex
CREATE INDEX "listings_listingType_idx" ON "listings"("listingType");

-- CreateIndex
CREATE INDEX "listing_artifacts_listingId_idx" ON "listing_artifacts"("listingId");

-- CreateIndex
CREATE INDEX "listing_artifacts_artifactId_idx" ON "listing_artifacts"("artifactId");

-- CreateIndex
CREATE UNIQUE INDEX "listing_artifacts_listingId_artifactId_key" ON "listing_artifacts"("listingId", "artifactId");

-- CreateIndex
CREATE INDEX "agent_registry_provider_idx" ON "agent_registry"("provider");

-- CreateIndex
CREATE INDEX "agent_registry_active_idx" ON "agent_registry"("active");

-- CreateIndex
CREATE INDEX "providence_listings_sellerId_idx" ON "providence_listings"("sellerId");

-- CreateIndex
CREATE INDEX "providence_listings_type_idx" ON "providence_listings"("type");

-- CreateIndex
CREATE INDEX "providence_listings_status_idx" ON "providence_listings"("status");

-- CreateIndex
CREATE INDEX "providence_listings_createdAt_idx" ON "providence_listings"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "providence_receipts_receiptHash_key" ON "providence_receipts"("receiptHash");

-- CreateIndex
CREATE UNIQUE INDEX "providence_receipts_merkleSequence_key" ON "providence_receipts"("merkleSequence");

-- CreateIndex
CREATE INDEX "providence_receipts_listingId_idx" ON "providence_receipts"("listingId");

-- CreateIndex
CREATE INDEX "providence_receipts_signerNodeId_idx" ON "providence_receipts"("signerNodeId");

-- CreateIndex
CREATE INDEX "providence_receipts_signedAt_idx" ON "providence_receipts"("signedAt");

-- CreateIndex
CREATE UNIQUE INDEX "providence_nodes_publicKey_key" ON "providence_nodes"("publicKey");

-- CreateIndex
CREATE INDEX "providence_nodes_ownerId_idx" ON "providence_nodes"("ownerId");

-- CreateIndex
CREATE INDEX "providence_nodes_trustTier_idx" ON "providence_nodes"("trustTier");

-- CreateIndex
CREATE INDEX "providence_attestations_receiptHash_idx" ON "providence_attestations"("receiptHash");

-- CreateIndex
CREATE INDEX "providence_attestations_attesterNodeId_idx" ON "providence_attestations"("attesterNodeId");

-- CreateIndex
CREATE INDEX "providence_attestations_verdict_idx" ON "providence_attestations"("verdict");

-- CreateIndex
CREATE INDEX "providence_artifacts_uploaderId_idx" ON "providence_artifacts"("uploaderId");

-- CreateIndex
CREATE INDEX "providence_artifacts_status_idx" ON "providence_artifacts"("status");

-- AddForeignKey
ALTER TABLE "node_offers" ADD CONSTRAINT "node_offers_nodeId_fkey" FOREIGN KEY ("nodeId") REFERENCES "nodes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_receiptId_fkey" FOREIGN KEY ("receiptId") REFERENCES "receipts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ops_job_steps" ADD CONSTRAINT "ops_job_steps_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "ops_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ops_job_logs" ADD CONSTRAINT "ops_job_logs_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "ops_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "market_tasks" ADD CONSTRAINT "market_tasks_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "market_offers"("offerId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "market_attestations" ADD CONSTRAINT "market_attestations_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "market_tasks"("taskId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "market_incident_verifications" ADD CONSTRAINT "market_incident_verifications_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "market_incidents"("incidentId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "market_decrypt_grants" ADD CONSTRAINT "market_decrypt_grants_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "market_incidents"("incidentId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collaborators" ADD CONSTRAINT "collaborators_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "artifacts" ADD CONSTRAINT "artifacts_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "artifacts" ADD CONSTRAINT "artifacts_runId_fkey" FOREIGN KEY ("runId") REFERENCES "creator_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "artifacts" ADD CONSTRAINT "artifacts_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "artifacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_runs" ADD CONSTRAINT "creator_runs_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_run_inputs" ADD CONSTRAINT "creator_run_inputs_runId_fkey" FOREIGN KEY ("runId") REFERENCES "creator_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listing_artifacts" ADD CONSTRAINT "listing_artifacts_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listing_artifacts" ADD CONSTRAINT "listing_artifacts_artifactId_fkey" FOREIGN KEY ("artifactId") REFERENCES "artifacts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "providence_receipts" ADD CONSTRAINT "providence_receipts_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "providence_listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "providence_receipts" ADD CONSTRAINT "providence_receipts_signerNodeId_fkey" FOREIGN KEY ("signerNodeId") REFERENCES "providence_nodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "providence_attestations" ADD CONSTRAINT "providence_attestations_receiptHash_fkey" FOREIGN KEY ("receiptHash") REFERENCES "providence_receipts"("receiptHash") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "providence_attestations" ADD CONSTRAINT "providence_attestations_attesterNodeId_fkey" FOREIGN KEY ("attesterNodeId") REFERENCES "providence_nodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
