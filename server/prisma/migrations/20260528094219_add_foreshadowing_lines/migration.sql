-- AlterTable
ALTER TABLE "foreshadowings" ADD COLUMN     "lineId" TEXT;

-- AlterTable
ALTER TABLE "inspirations" ADD COLUMN     "sourceLineId" TEXT;

-- CreateTable
CREATE TABLE "foreshadowing_lines" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "color" TEXT,
    "itemIds" JSONB NOT NULL DEFAULT '[]',
    "sourceOutlineId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "foreshadowing_lines_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "foreshadowing_lines_projectId_idx" ON "foreshadowing_lines"("projectId");

-- AddForeignKey
ALTER TABLE "foreshadowing_lines" ADD CONSTRAINT "foreshadowing_lines_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
