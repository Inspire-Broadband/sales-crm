-- Lead.source: enum -> free text (admin-editable "LeadSource" reference
-- list, matching the existing Area/BoothLocation pattern), preserving
-- every existing row's value, translated from the enum's member-name
-- text (e.g. "SALES_BOOTH") to the human-readable display text the app
-- has always shown for it (e.g. "Sales Booth") — the value the new
-- LeadSource reference table's `name` column, and every "current source"
-- comparison in the app going forward, actually use.

-- AlterTable: add the new text column alongside the old enum column so
-- both exist simultaneously long enough to migrate the data across.
ALTER TABLE "Lead" ADD COLUMN "source_text" TEXT;

UPDATE "Lead" SET "source_text" = CASE "source"
  WHEN 'FACEBOOK'     THEN 'Facebook'
  WHEN 'REFERRAL'     THEN 'Referral'
  WHEN 'WALK_IN'      THEN 'Walk-in'
  WHEN 'PHONE_CALL'   THEN 'Phone Call'
  WHEN 'WEBSITE'      THEN 'Website'
  WHEN 'VISIT'        THEN 'Visit'
  WHEN 'SALES_BOOTH'  THEN 'Sales Booth'
  WHEN 'OTHER'        THEN 'Other'
END;

-- Every existing row must have translated cleanly — fail loudly instead of
-- silently dropping a lead's source if some future enum value was ever
-- added without updating this migration.
DO $$
DECLARE untranslated_count integer;
BEGIN
  SELECT COUNT(*) INTO untranslated_count FROM "Lead" WHERE "source_text" IS NULL;
  IF untranslated_count > 0 THEN
    RAISE EXCEPTION 'dynamic_lead_source_and_package: % Lead row(s) had a source value with no translation', untranslated_count;
  END IF;
END $$;

ALTER TABLE "Lead" DROP COLUMN "source";
ALTER TABLE "Lead" RENAME COLUMN "source_text" TO "source";
ALTER TABLE "Lead" ALTER COLUMN "source" SET NOT NULL;

-- DropEnum
DROP TYPE "LeadSource";

-- CreateTable
CREATE TABLE "LeadSource" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "LeadSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Package" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Package_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LeadSource_name_key" ON "LeadSource"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Package_name_key" ON "Package"("name");
