-- AlterTable
ALTER TABLE "foreshadowings" ADD COLUMN     "chapterId" TEXT,
ADD COLUMN     "characterId" TEXT,
ADD COLUMN     "position" JSONB,
ADD COLUMN     "selectedText" TEXT,
ALTER COLUMN "status" SET DEFAULT 'pending';

-- AddForeignKey
ALTER TABLE "foreshadowings" ADD CONSTRAINT "foreshadowings_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "chapters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "foreshadowings" ADD CONSTRAINT "foreshadowings_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "characters"("id") ON DELETE SET NULL ON UPDATE CASCADE;
