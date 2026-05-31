-- AlterTable
ALTER TABLE "characters" ADD COLUMN     "abilities" TEXT,
ADD COLUMN     "appearance" TEXT,
ADD COLUMN     "background" TEXT,
ADD COLUMN     "catchphrase" TEXT,
ADD COLUMN     "motivation" TEXT,
ADD COLUMN     "relationships" JSONB NOT NULL DEFAULT '[]';
