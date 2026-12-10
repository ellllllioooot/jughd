-- spec 003 §1: side lean is its own category
ALTER TYPE "AlertCategory" ADD VALUE 'LEAN';

ALTER TABLE "SessionMinute" ADD COLUMN "leanSec" INTEGER NOT NULL DEFAULT 0;
