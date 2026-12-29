-- CreateTable
CREATE TABLE "PriceForecast" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "horizonDays" INTEGER NOT NULL,
    "predictedPrice" DOUBLE PRECISION NOT NULL,
    "lowerBound" DOUBLE PRECISION NOT NULL,
    "upperBound" DOUBLE PRECISION NOT NULL,
    "method" TEXT NOT NULL,
    "dataPointsUsed" INTEGER NOT NULL,
    "confidenceLevel" TEXT NOT NULL,
    "mae" DOUBLE PRECISION,
    "rmse" DOUBLE PRECISION,
    "mape" DOUBLE PRECISION,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceForecast_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceLowEvent" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "previousLow" DOUBLE PRECISION,
    "newLow" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "dedupeKey" TEXT NOT NULL,
    "detectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceLowEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIAnalysisCache" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "priceSnapshot" DOUBLE PRECISION,
    "historyCount" INTEGER NOT NULL DEFAULT 0,
    "recommendation" TEXT NOT NULL,
    "confidence" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AIAnalysisCache_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminAuditLog" (
    "id" TEXT NOT NULL,
    "adminUserId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "targetType" TEXT,
    "targetId" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PriceForecast_productId_horizonDays_idx" ON "PriceForecast"("productId", "horizonDays");
CREATE INDEX "PriceForecast_generatedAt_idx" ON "PriceForecast"("generatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PriceLowEvent_dedupeKey_key" ON "PriceLowEvent"("dedupeKey");
CREATE INDEX "PriceLowEvent_productId_detectedAt_idx" ON "PriceLowEvent"("productId", "detectedAt");

-- CreateIndex
CREATE INDEX "AIAnalysisCache_productId_expiresAt_idx" ON "AIAnalysisCache"("productId", "expiresAt");

-- CreateIndex
CREATE INDEX "AdminAuditLog_adminUserId_createdAt_idx" ON "AdminAuditLog"("adminUserId", "createdAt");
CREATE INDEX "AdminAuditLog_action_idx" ON "AdminAuditLog"("action");

-- AddForeignKey
ALTER TABLE "PriceForecast" ADD CONSTRAINT "PriceForecast_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PriceLowEvent" ADD CONSTRAINT "PriceLowEvent_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AIAnalysisCache" ADD CONSTRAINT "AIAnalysisCache_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AdminAuditLog" ADD CONSTRAINT "AdminAuditLog_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
