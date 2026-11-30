-- Group chat: invite codes, read markers and a message stream per group.
-- Existing rows are preserved:
--   * study_groups.createdAt  -> existing groups get the migration time (no older timestamp exists),
--                                except when an older group_entries row proves an earlier activity.
--   * study_groups.inviteCode -> NULL for existing groups; the API generates one on demand.
--   * group_members.joinedAt  -> migration time; lastReadAt -> NULL (old messages count as unread).
--   * every group_entries row  -> one group_messages row (POST becomes TEXT), same createdAt, entryId set.

-- AlterTable
ALTER TABLE "study_groups" ADD COLUMN "inviteCode" VARCHAR(16),
ADD COLUMN "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "group_members" ADD COLUMN "lastReadAt" TIMESTAMPTZ(3),
ADD COLUMN "joinedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "group_messages" (
    "id" UUID NOT NULL,
    "groupId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "body" VARCHAR(4000) NOT NULL,
    "documentId" UUID,
    "quizId" UUID,
    "entryId" UUID,
    "replyToId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "group_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "study_groups_inviteCode_key" ON "study_groups"("inviteCode");

-- CreateIndex
CREATE INDEX "group_messages_groupId_createdAt_idx" ON "group_messages"("groupId", "createdAt");

-- CreateIndex
CREATE INDEX "group_messages_entryId_idx" ON "group_messages"("entryId");

-- AddForeignKey
ALTER TABLE "group_messages" ADD CONSTRAINT "group_messages_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "study_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_messages" ADD CONSTRAINT "group_messages_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_messages" ADD CONSTRAINT "group_messages_quizId_fkey" FOREIGN KEY ("quizId") REFERENCES "quizzes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_messages" ADD CONSTRAINT "group_messages_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "group_entries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_messages" ADD CONSTRAINT "group_messages_replyToId_fkey" FOREIGN KEY ("replyToId") REFERENCES "group_messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill: existing groups/members started no later than their first entry.
-- group_entries."createdAt" is TIMESTAMP(3) without zone, written by Prisma in UTC.
UPDATE "study_groups" AS g SET "createdAt" = first."at"
FROM (
    SELECT "groupId", MIN("createdAt") AT TIME ZONE 'UTC' AS "at"
    FROM "group_entries" GROUP BY "groupId"
) AS first
WHERE first."groupId" = g."id" AND first."at" < g."createdAt";

UPDATE "group_members" AS m SET "joinedAt" = g."createdAt"
FROM "study_groups" AS g
WHERE g."id" = m."groupId" AND g."createdAt" < m."joinedAt";

-- Backfill: one message per existing group entry.
INSERT INTO "group_messages" ("id", "groupId", "authorId", "kind", "body", "entryId", "createdAt")
SELECT
    gen_random_uuid(),
    e."groupId",
    e."authorId",
    CASE e."kind" WHEN 'POST' THEN 'TEXT' WHEN 'EVENT' THEN 'EVENT' WHEN 'TASK' THEN 'TASK' ELSE 'TEXT' END,
    LEFT(
        CASE
            WHEN btrim(e."details") = '' THEN e."title"
            WHEN btrim(e."title") = '' THEN e."details"
            ELSE e."title" || E'\n' || e."details"
        END,
        4000
    ),
    e."id",
    e."createdAt" AT TIME ZONE 'UTC'
FROM "group_entries" AS e;
