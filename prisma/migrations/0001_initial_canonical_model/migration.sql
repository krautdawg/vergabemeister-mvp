-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "WorkflowState" AS ENUM ('intake_draft', 'intake_complete', 'qualification_review', 'bid_decision_pending', 'response_preparation', 'submission_ready', 'submitted', 'closed_won', 'closed_lost', 'closed_no_bid', 'closed_cancelled');

-- CreateEnum
CREATE TYPE "Channel" AS ENUM ('web', 'chat', 'system');

-- CreateEnum
CREATE TYPE "CaseFieldName" AS ENUM ('tenderReference', 'issuingAuthority', 'publicationDate', 'submissionDeadline', 'tenderNoticeUrl', 'sourceDocument');

-- CreateEnum
CREATE TYPE "ProvenanceKind" AS ENUM ('web_form', 'chat_message', 'file_upload', 'scraper_fallback', 'system_generated');

-- CreateEnum
CREATE TYPE "ArtifactRole" AS ENUM ('source_document', 'notice_snapshot', 'response_attachment', 'submission_evidence', 'outcome_evidence');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('pending', 'verified', 'rejected');

-- CreateEnum
CREATE TYPE "EventType" AS ENUM ('case_created', 'case_intake_data_saved', 'case_artifact_attached', 'case_artifact_verified', 'case_channel_handoff', 'case_intake_submitted', 'case_qualification_started', 'case_qualification_completed', 'case_bid_decision_go', 'case_bid_decision_no_bid', 'case_submission_ready', 'case_submitted', 'case_closed_won', 'case_closed_lost', 'case_closed_cancelled');

-- CreateEnum
CREATE TYPE "CommandType" AS ENUM ('create_or_open_case', 'save_intake_data', 'attach_artifact', 'verify_artifact', 'handoff_channel', 'transition_case');

-- CreateEnum
CREATE TYPE "CommandStatus" AS ENUM ('accepted', 'rejected');

-- CreateTable
CREATE TABLE "Case" (
    "id" TEXT NOT NULL,
    "caseNumber" TEXT NOT NULL,
    "tenderIdentityKey" TEXT NOT NULL,
    "tenderReference" TEXT NOT NULL,
    "issuingAuthority" TEXT NOT NULL,
    "publicationDate" DATE NOT NULL,
    "submissionDeadline" TIMESTAMP(3) NOT NULL,
    "tenderNoticeUrl" TEXT,
    "qualificationAuthorityId" TEXT,
    "workflowState" "WorkflowState" NOT NULL DEFAULT 'intake_draft',
    "version" INTEGER NOT NULL DEFAULT 0,
    "workflowStateChangedAt" TIMESTAMP(3) NOT NULL,
    "lastInteractionChannel" "Channel",
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Case_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CaseFieldProvenance" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "fieldName" "CaseFieldName" NOT NULL,
    "provenanceKind" "ProvenanceKind" NOT NULL,
    "sourceChannel" "Channel",
    "sourceEventId" TEXT,
    "artifactId" TEXT,
    "isVerified" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CaseFieldProvenance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CaseArtifact" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "role" "ArtifactRole" NOT NULL,
    "provenanceKind" "ProvenanceKind" NOT NULL,
    "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'pending',
    "storageKey" TEXT NOT NULL,
    "originalFileName" TEXT,
    "contentType" TEXT,
    "checksum" TEXT,
    "attachedAt" TIMESTAMP(3) NOT NULL,
    "verifiedAt" TIMESTAMP(3),
    "metadata" JSONB,

    CONSTRAINT "CaseArtifact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CaseEvent" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "caseVersion" INTEGER NOT NULL,
    "type" "EventType" NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "actorId" TEXT,
    "originChannel" "Channel",
    "fromState" "WorkflowState",
    "toState" "WorkflowState",
    "payload" JSONB NOT NULL,

    CONSTRAINT "CaseEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowCommandReceipt" (
    "id" TEXT NOT NULL,
    "commandKey" TEXT NOT NULL,
    "caseId" TEXT,
    "commandType" "CommandType" NOT NULL,
    "status" "CommandStatus" NOT NULL,
    "actorId" TEXT,
    "requestHash" TEXT NOT NULL,
    "resultingCaseVersion" INTEGER,
    "resultingEventId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkflowCommandReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "case_number_sequence" (
    "year" INTEGER NOT NULL,
    "lastNumber" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "case_number_sequence_pkey" PRIMARY KEY ("year")
);

-- CreateIndex
CREATE UNIQUE INDEX "Case_caseNumber_key" ON "Case"("caseNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Case_tenderIdentityKey_key" ON "Case"("tenderIdentityKey");

-- CreateIndex
CREATE INDEX "Case_workflowState_idx" ON "Case"("workflowState");

-- CreateIndex
CREATE UNIQUE INDEX "CaseFieldProvenance_caseId_fieldName_key" ON "CaseFieldProvenance"("caseId", "fieldName");

-- CreateIndex
CREATE INDEX "CaseArtifact_caseId_role_idx" ON "CaseArtifact"("caseId", "role");

-- CreateIndex
CREATE INDEX "CaseEvent_caseId_occurredAt_idx" ON "CaseEvent"("caseId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "CaseEvent_caseId_caseVersion_key" ON "CaseEvent"("caseId", "caseVersion");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowCommandReceipt_commandKey_key" ON "WorkflowCommandReceipt"("commandKey");

-- CreateIndex
CREATE INDEX "WorkflowCommandReceipt_caseId_createdAt_idx" ON "WorkflowCommandReceipt"("caseId", "createdAt");

-- AddForeignKey
ALTER TABLE "CaseFieldProvenance" ADD CONSTRAINT "CaseFieldProvenance_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseArtifact" ADD CONSTRAINT "CaseArtifact_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseEvent" ADD CONSTRAINT "CaseEvent_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowCommandReceipt" ADD CONSTRAINT "WorkflowCommandReceipt_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE CASCADE ON UPDATE CASCADE;
