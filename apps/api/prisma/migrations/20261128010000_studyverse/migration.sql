-- CreateEnum
CREATE TYPE "Track" AS ENUM ('PRIMARY', 'MIDDLE', 'HIGH', 'CONTINUING', 'VOCATIONAL', 'UNIVERSITY');

-- CreateEnum
CREATE TYPE "ItemKind" AS ENUM ('CLASS', 'TASK', 'EXAM', 'GOAL', 'NOTE', 'LINK', 'GRADE', 'PRACTICE', 'SKILL', 'INTERNSHIP', 'MILESTONE');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "adult" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "password_hash" TEXT;

-- AlterTable
ALTER TABLE "semesters" ADD COLUMN     "profile_id" UUID;

-- AlterTable
ALTER TABLE "subjects" ADD COLUMN     "completed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "credits" INTEGER;

-- CreateTable
CREATE TABLE "sessions" (
    "token" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "profileId" UUID,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("token")
);

-- CreateTable
CREATE TABLE "study_profiles" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "track" "Track" NOT NULL,
    "grade" INTEGER,
    "archived" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "study_profiles_pkey" PRIMARY KEY ("id")
);

-- Preserve existing coursework in an imported profile for each existing owner.
INSERT INTO "study_profiles" ("id", "userId", "name", "track")
SELECT gen_random_uuid(), "user_id", 'Hồ sơ đã nhập', 'UNIVERSITY'
FROM "semesters" GROUP BY "user_id";

UPDATE "semesters" AS semester SET "profile_id" = profile."id"
FROM "study_profiles" AS profile WHERE profile."userId" = semester."user_id";

ALTER TABLE "semesters" ALTER COLUMN "profile_id" SET NOT NULL;

-- CreateTable
CREATE TABLE "study_items" (
    "id" UUID NOT NULL,
    "profileId" UUID NOT NULL,
    "subjectId" UUID,
    "kind" "ItemKind" NOT NULL,
    "title" TEXT NOT NULL,
    "details" TEXT,
    "date" TEXT,
    "start" TEXT,
    "end" TEXT,
    "repeatTo" TEXT,
    "value" DOUBLE PRECISION,
    "done" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "study_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "occurrence_overrides" (
    "itemId" UUID NOT NULL,
    "originalDate" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "start" TEXT NOT NULL,
    "end" TEXT NOT NULL,

    CONSTRAINT "occurrence_overrides_pkey" PRIMARY KEY ("itemId","originalDate")
);

-- CreateTable
CREATE TABLE "friendships" (
    "senderId" UUID NOT NULL,
    "recipientId" UUID NOT NULL,
    "pair" TEXT NOT NULL,
    "accepted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "friendships_pkey" PRIMARY KEY ("pair")
);

-- CreateTable
CREATE TABLE "study_groups" (
    "id" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,

    CONSTRAINT "study_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "group_members" (
    "groupId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "accepted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "group_members_pkey" PRIMARY KEY ("groupId","userId")
);

-- CreateTable
CREATE TABLE "group_entries" (
    "id" UUID NOT NULL,
    "groupId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "assigneeId" UUID,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "date" TEXT,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "group_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "mediaType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "bytes" BYTEA,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_shares" (
    "documentId" UUID NOT NULL,
    "groupId" UUID NOT NULL,

    CONSTRAINT "document_shares_pkey" PRIMARY KEY ("documentId","groupId")
);

-- CreateTable
CREATE TABLE "quizzes" (
    "id" UUID NOT NULL,
    "profileId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quizzes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quiz_versions" (
    "id" UUID NOT NULL,
    "quizId" UUID NOT NULL,
    "questions" JSONB NOT NULL,
    "approved" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quiz_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quiz_shares" (
    "quizId" UUID NOT NULL,
    "groupId" UUID NOT NULL,

    CONSTRAINT "quiz_shares_pkey" PRIMARY KEY ("quizId","groupId")
);

-- CreateTable
CREATE TABLE "attempts" (
    "id" UUID NOT NULL,
    "versionId" UUID NOT NULL,
    "profileId" UUID NOT NULL,
    "answers" JSONB,
    "score" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "gradedAt" TIMESTAMP(3),

    CONSTRAINT "attempts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "sessions_userId_idx" ON "sessions"("userId");

-- CreateIndex
CREATE INDEX "study_profiles_userId_idx" ON "study_profiles"("userId");

-- CreateIndex
CREATE INDEX "study_items_profileId_date_idx" ON "study_items"("profileId", "date");

-- CreateIndex
CREATE INDEX "friendships_senderId_idx" ON "friendships"("senderId");

-- CreateIndex
CREATE INDEX "friendships_recipientId_idx" ON "friendships"("recipientId");

-- CreateIndex
CREATE INDEX "group_members_userId_idx" ON "group_members"("userId");

-- CreateIndex
CREATE INDEX "group_entries_groupId_createdAt_idx" ON "group_entries"("groupId", "createdAt");

-- CreateIndex
CREATE INDEX "documents_ownerId_idx" ON "documents"("ownerId");

-- CreateIndex
CREATE INDEX "quizzes_profileId_idx" ON "quizzes"("profileId");

-- CreateIndex
CREATE INDEX "quiz_versions_quizId_createdAt_idx" ON "quiz_versions"("quizId", "createdAt");

-- CreateIndex
CREATE INDEX "attempts_profileId_createdAt_idx" ON "attempts"("profileId", "createdAt");

-- CreateIndex
CREATE INDEX "semesters_profile_id_idx" ON "semesters"("profile_id");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "study_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_profiles" ADD CONSTRAINT "study_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "semesters" ADD CONSTRAINT "semesters_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "study_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_items" ADD CONSTRAINT "study_items_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "study_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_items" ADD CONSTRAINT "study_items_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "subjects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "occurrence_overrides" ADD CONSTRAINT "occurrence_overrides_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "study_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_members" ADD CONSTRAINT "group_members_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "study_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_entries" ADD CONSTRAINT "group_entries_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "study_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_shares" ADD CONSTRAINT "document_shares_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_shares" ADD CONSTRAINT "document_shares_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "study_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "study_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_versions" ADD CONSTRAINT "quiz_versions_quizId_fkey" FOREIGN KEY ("quizId") REFERENCES "quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_shares" ADD CONSTRAINT "quiz_shares_quizId_fkey" FOREIGN KEY ("quizId") REFERENCES "quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_shares" ADD CONSTRAINT "quiz_shares_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "study_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "quiz_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "study_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

