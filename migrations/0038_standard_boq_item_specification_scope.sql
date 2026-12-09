-- Adds an optional "Specification & Scope" field to Standard BOQ master items.
-- Additive and nullable: existing standard_boq_items rows keep their IDs and values,
-- and read back with specificationScope = NULL. No data is rewritten or removed.
-- Brand / Make already exists as "brandMake" (0001_init.sql), so it needs no schema change.
ALTER TABLE "standard_boq_items" ADD COLUMN "specificationScope" TEXT;
