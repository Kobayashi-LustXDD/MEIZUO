/*
  Warnings:

  - You are about to drop the column `method` on the `foreshadowings` table. All the data in the column will be lost.
  - You are about to drop the column `relatedCharacterNames` on the `foreshadowings` table. All the data in the column will be lost.
  - You are about to drop the column `suggestedResolution` on the `foreshadowings` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "foreshadowings" DROP COLUMN "method",
DROP COLUMN "relatedCharacterNames",
DROP COLUMN "suggestedResolution",
ADD COLUMN     "futureResolution" TEXT,
ADD COLUMN     "purpose" TEXT,
ADD COLUMN     "relatedPlotNode" TEXT;
