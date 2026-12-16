-- Se puede volver a ejecutar. Conserva los giros y las coordenadas ya guardados.
BEGIN;

ALTER TABLE public.wedding_table_positions
  ADD COLUMN IF NOT EXISTS rotation_deg smallint DEFAULT 0
  CHECK (rotation_deg BETWEEN 0 AND 359);

ALTER TABLE public.wedding_table_positions
  ALTER COLUMN rotation_deg SET DEFAULT 0;

UPDATE public.wedding_table_positions
SET rotation_deg = 0
WHERE rotation_deg IS NULL;

ALTER TABLE public.wedding_table_positions
  ALTER COLUMN rotation_deg SET NOT NULL;

NOTIFY pgrst, 'reload schema';
COMMIT;

-- Es normal ver 0 si aún no hay rectángulos girados.
SELECT count(*) FILTER (WHERE rotation_deg <> 0) AS posiciones_con_giro,
       count(*) FILTER (WHERE rotation_deg IS NULL) AS giros_sin_valor
FROM public.wedding_table_positions;
