-- AlterTable
ALTER TABLE "foreshadowings" ADD COLUMN     "attractionLevel" TEXT,
ADD COLUMN     "deprecationReason" TEXT,
ADD COLUMN     "logicIssues" TEXT,
ADD COLUMN     "method" TEXT,
ADD COLUMN     "relatedCharacterNames" JSONB,
ADD COLUMN     "resolvedInChapterId" TEXT,
ADD COLUMN     "suggestedResolution" TEXT,
ADD COLUMN     "type" TEXT;
