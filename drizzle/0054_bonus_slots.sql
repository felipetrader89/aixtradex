-- 2026-12-09: estratégias de bônus PRA SEMPRE (Vitalícia comprada na oferta de lançamento = +3; lib/offers.ts)
ALTER TABLE "licenses" ADD COLUMN IF NOT EXISTS "bonus_slots" integer DEFAULT 0 NOT NULL;
