BEGIN;

ALTER TABLE public.wedding_table_positions
  ADD COLUMN IF NOT EXISTS rotation_deg smallint NOT NULL DEFAULT 0
  CHECK (rotation_deg BETWEEN 0 AND 359);

NOTIFY pgrst, 'reload schema';
COMMIT;
