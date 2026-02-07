-- AlterTable
ALTER TABLE "PurchaseOrder" ADD COLUMN     "advancePayment" BOOLEAN,
ADD COLUMN     "approvedBy" TEXT,
ADD COLUMN     "budgetYear" INTEGER,
ADD COLUMN     "contactPerson" TEXT,
ADD COLUMN     "costCarrier" TEXT,
ADD COLUMN     "discountDays" INTEGER,
ADD COLUMN     "discountPct" DECIMAL(5,2),
ADD COLUMN     "frameworkContract" TEXT,
ADD COLUMN     "freightRule" TEXT,
ADD COLUMN     "incoterms" TEXT,
ADD COLUMN     "paymentTerms" TEXT;

-- AlterTable
ALTER TABLE "PurchaseOrderLineItem" ADD COLUMN     "countryOfOrigin" TEXT,
ADD COLUMN     "customsTariff" TEXT,
ADD COLUMN     "discountPct" TEXT,
ADD COLUMN     "glAccount" TEXT,
ADD COLUMN     "hazardous" BOOLEAN,
ADD COLUMN     "packagingAllowed" BOOLEAN,
ADD COLUMN     "vatRate" TEXT,
ADD COLUMN     "warehouse" TEXT,
ADD COLUMN     "warrantyMonths" INTEGER;
