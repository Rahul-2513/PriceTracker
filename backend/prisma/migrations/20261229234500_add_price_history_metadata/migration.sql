-- AlterTable: add observation metadata and deduplication key to PriceHistory (backward-compatible)
ALTER TABLE "PriceHistory"
  ADD COLUMN IF NOT EXISTS "currency" TEXT NOT NULL DEFAULT 'INR',
  ADD COLUMN IF NOT EXISTS "platform" TEXT,
  ADD COLUMN IF NOT EXISTS "availabilityStatus" TEXT,
  ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'SCRAPER',
  ADD COLUMN IF NOT EXISTS "observationKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "PriceHistory_observationKey_key" ON "PriceHistory"("observationKey");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "PriceHistory_productId_scrapedAt_idx" ON "PriceHistory"("productId", "scrapedAt");
