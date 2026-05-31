-- AlterTable
ALTER TABLE "inspirations" ADD COLUMN     "notes" TEXT,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'generated';
