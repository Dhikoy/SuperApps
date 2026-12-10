-- Jam pulang semua PT 17:00: shift masuk 09:00 (dipakai semua PT) dan shift mana pun yang pulang 19:00.
-- Shift malam dan BCG 1/3 tidak dipakai saat ini, jadi tidak disentuh.
UPDATE "WorkSchedule"
SET "standardClockOut" = '17:00'
WHERE "standardClockIn" = '09:00' OR "standardClockOut" = '19:00';
