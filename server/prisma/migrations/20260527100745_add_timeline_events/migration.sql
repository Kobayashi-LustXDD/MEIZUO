-- AlterTable
ALTER TABLE "characters" ADD COLUMN     "age" INTEGER,
ADD COLUMN     "birthDate" TEXT,
ADD COLUMN     "dynamicLog" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "gender" TEXT,
ADD COLUMN     "role" TEXT DEFAULT 'supporting';

-- CreateTable
CREATE TABLE "timeline_events" (
    "id" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "timeMarker" TEXT,
    "chapterId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "timeline_events_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "timeline_events" ADD CONSTRAINT "timeline_events_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "chapters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timeline_events" ADD CONSTRAINT "timeline_events_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
