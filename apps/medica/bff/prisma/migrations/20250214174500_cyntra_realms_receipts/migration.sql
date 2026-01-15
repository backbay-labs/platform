-- Add receipt fields to cyntra_runs
ALTER TABLE "cyntra_runs" ADD COLUMN "receiptId" TEXT;
ALTER TABLE "cyntra_runs" ADD COLUMN "receiptHash" TEXT;
ALTER TABLE "cyntra_runs" ADD COLUMN "receiptJson" JSONB;
ALTER TABLE "cyntra_runs" ADD COLUMN "attestationUid" TEXT;
ALTER TABLE "cyntra_runs" ADD COLUMN "ipfsCid" TEXT;

-- CreateIndex
CREATE INDEX "cyntra_runs_receiptHash_idx" ON "cyntra_runs"("receiptHash");

-- CreateTable
CREATE TABLE "cyntra_realms" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "projectId" TEXT,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "config" JSONB,
    "isPublic" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP NOT NULL,

    CONSTRAINT "cyntra_realms_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cyntra_realms_ownerId_slug_key" ON "cyntra_realms"("ownerId", "slug");

-- CreateIndex
CREATE INDEX "cyntra_realms_ownerId_isPublic_idx" ON "cyntra_realms"("ownerId", "isPublic");

-- AddForeignKey
ALTER TABLE "cyntra_realms" ADD CONSTRAINT "cyntra_realms_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cyntra_realms" ADD CONSTRAINT "cyntra_realms_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "cyntra_projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;
