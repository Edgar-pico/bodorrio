# Bodorrio — Edgar & Brenda

Invitación web para nuestra historia por capítulos:

- Capítulo I — Nuestro primer sí (boda civil)
- Capítulo II — Nuestro sí ante Dios (boda religiosa)

Sitio: <https://bodorrio-edgarbrenda.com/>

## Stack

- Astro 7
- Svelte 5 para la entrada, navegación, contador y RSVP interactivo
- Tailwind CSS 4
- Vercel para el sitio y los endpoints privados
- Supabase Database para invitados, pases, confirmaciones, mesas y asientos
- Supabase Auth para el panel privado del administrador

## Comandos

```bash
npm install
npm run dev
npm run astro -- check
npm run build
```

## Configuración

Los datos públicos de la boda se encuentran en `src/lib/wedding-config.ts`.

El RSVP requiere estas variables privadas:

```text
SUPABASE_URL=
SUPABASE_SECRET_KEY=
SUPABASE_PUBLISHABLE_KEY=
```

Consulta el paso a paso completo en [`docs/RSVP_SETUP.md`](docs/RSVP_SETUP.md).

## Probar el plano de mesas

Descomprime el proyecto y abre en VS Code la carpeta que contiene `package.json`. Usa Node.js 22.12 o posterior. En la terminal de PowerShell o Bash ejecuta:

```bash
npm ci
npm run dev
```

Abre <http://localhost:4321/admin/mesas/demo>. Si Astro indica otro puerto, usa el que aparece en la terminal.

- El plano empieza con diez mesas redondas y diez cuadradas, numeradas del 1 al 20, para un total de 200 sillas.
- Elige una silla libre, busca un invitado de ejemplo y guarda la asignación. Para un pase familiar, escribe el nombre de la persona que lo usará.
- Vuelve a abrir la silla para consultar o quitar la asignación. Cambia la forma de una mesa desde el plano y recarga para comprobar que se guardó.
- La demo usa datos ficticios y guarda sus cambios en ese navegador. Está disponible al ejecutar `npm run dev`.

### Probar con confirmaciones de una base de pruebas

1. Usa un proyecto de Supabase de pruebas con un administrador autorizado. En una base nueva aplica los archivos de `supabase/migrations/` en orden.
2. Si la base de pruebas ya tiene las cuatro migraciones originales, ejecuta solo [`202608110005_reception_seating.sql`](supabase/migrations/202608110005_reception_seating.sql).
3. Copia `.env.example` a `.env`, completa los valores de la base de pruebas y reinicia `npm run dev`.
4. Inicia sesión en <http://localhost:4321/admin/login>, registra y confirma alguna invitación de recepción de prueba y abre **Plano de mesas** desde el panel.

El selector muestra pases confirmados de invitaciones activas de recepción. La asignación de cada pase y los cambios de forma se guardan en Supabase. El plano tiene 200 sillas y el cupo de invitaciones se configura por separado en el panel.

El ZIP de origen no incluía `public/`, donde el sitio espera sus imágenes y otros recursos. Conserva la carpeta `public/` de tu proyecto al integrar la mejora. La demo del plano funciona sin esos archivos.

### Supabase muestra PGRST202 al abrir el plano

Si puedes iniciar sesión en `/admin` y el plano devuelve `PGRST202`, ve al **SQL Editor** del proyecto de Supabase indicado por `SUPABASE_URL` en tu `.env`. Verifica que las dos funciones estén registradas.

```sql
select
  to_regprocedure('public.admin_get_wedding_seating()') as lectura,
  to_regprocedure('public.admin_change_wedding_seating(text,uuid,text,uuid,text,smallint,text,text)') as cambios;
```

Si una columna devuelve `NULL`, ejecuta el archivo completo [202608110005_reception_seating.sql](supabase/migrations/202608110005_reception_seating.sql) y repite la consulta. La migración instala ambas funciones y solicita la recarga de la caché de PostgREST.

Si ambas funciones aparecen y el error continúa, ejecuta `notify pgrst, 'reload schema';` en ese mismo proyecto. Espera unos segundos y recarga `/admin/mesas`. Si cambiaste `SUPABASE_URL`, reinicia `npm run dev` antes de probar.

## Seguridad

- Nunca subas `.env` al repositorio.
- Nunca agregues `PUBLIC_` a la clave secreta de Supabase.
- Los teléfonos de invitados se guardan solo en la base de datos.
- `/admin` requiere una sesión válida de Supabase Auth y autorización en `wedding_admins`.
- La vista pública nunca recibe la clave privada ni el directorio completo de invitados.
