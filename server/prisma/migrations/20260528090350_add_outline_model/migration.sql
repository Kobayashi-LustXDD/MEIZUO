/*
  Warnings:

  - You are about to drop the column `tags` on the `inspirations` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "foreshadowings" ADD COLUMN     "relatedOutlineIds" JSONB DEFAULT '[]';

-- AlterTable
ALTER TABLE "inspirations" DROP COLUMN "tags",
ADD COLUMN     "isCollect" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "relatedOutlineIds" JSONB DEFAULT '[]';

-- CreateTable
CREATE TABLE "outlines" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "chapterId" TEXT,
    "level" TEXT NOT NULL DEFAULT 'chapter',
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL DEFAULT '',
    "orderNum" INTEGER NOT NULL DEFAULT 0,
    "parentId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'collecting',
    "type" TEXT NOT NULL DEFAULT 'normal',
    "foreshadowingIds" JSONB NOT NULL DEFAULT '[]',
    "inspirationIds" JSONB NOT NULL DEFAULT '[]',
    "tempItems" JSONB NOT NULL DEFAULT '[]',
    "expectedForeshadowCount" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "outlines_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "outlines_projectId_parentId_idx" ON "outlines"("projectId", "parentId");

-- CreateIndex
CREATE INDEX "outlines_projectId_level_idx" ON "outlines"("projectId", "level");

-- AddForeignKey
ALTER TABLE "outlines" ADD CONSTRAINT "outlines_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outlines" ADD CONSTRAINT "outlines_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "chapters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outlines" ADD CONSTRAINT "outlines_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "outlines"("id") ON DELETE SET NULL ON UPDATE CASCADE;
