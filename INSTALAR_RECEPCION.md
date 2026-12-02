# Mesas de invitados, wedding planner y PDF

## Actualizar el formato del PDF

Si ya descargas el PDF desde la página, extrae esta actualización junto a `package.json` y acepta reemplazar `src/lib/reception-pdf.ts`. En el plano o en `/planner`, pulsa **Descargar PDF de mesas** para ver el nuevo formato. Publica el cambio en Vercel para usarlo en la página en línea.

## Instalación inicial de recepción en BODORRIO-WEB

1. Descomprime esta actualización en la raíz de tu proyecto actual, junto a `package.json`. Combina las carpetas y sustituye los archivos que coincidan. El paquete se aplica al proyecto con el croquis móvil del Salón Alejandra.
2. En el **SQL Editor** de `bodorrio-bd`, ejecuta completo `supabase/migrations/202612020002_recepcion_planner.sql`. Usa las tablas de mesas y las posiciones actuales. Las asignaciones previas ya sirven para las vistas nuevas.
3. En la terminal del proyecto ejecuta `npm ci` y luego `npm run build`. Para probar en tu equipo usa `npm run dev`. La app usa las mismas variables de Supabase que el panel actual.
4. Incluye los cambios de `src`, `package.json`, `package-lock.json` y la migración en tu repositorio y realiza tu despliegue habitual en Vercel. Conserva los recursos de la invitación que ya tienes en `public/`.

## Dar acceso a la wedding planner

1. Usa una cuenta personal de la coordinadora en **Supabase → Authentication → Users**. Si todavía no existe, créala con su correo y una contraseña. La cuenta debe quedar confirmada para entrar.
2. Abre `docs/HABILITAR_WEDDING_PLANNER.sql`, sustituye el correo de ejemplo y ejecuta el archivo en el SQL Editor.
3. Comparte con la coordinadora la ruta `/planner` del sitio. Tras iniciar sesión verá el croquis, el buscador, la lista por silla y la descarga del PDF. Su cuenta tiene acceso de consulta.
4. Para retirar el acceso, cambia `is_active` a `false` en su fila de `public.wedding_planners`.

## Verificar el resultado

- **Administrador.** En **Plano de mesas** aparecen **Wedding planner** y **Descargar PDF de mesas**. Para un pase familiar que tiene una etiqueta provisional, selecciona su silla, escribe el nombre real y pulsa **Guardar nombre**. En una invitación individual de un solo pase se muestra el nombre de la invitación.
- **Coordinación.** En `/planner` puedes buscar por nombre del asistente, invitación, contacto o código. Al elegir un resultado con silla asignada verás su mesa en el plano. Los detalles de la familia muestran los contactos registrados.
- **Invitado.** Abre el enlace personal o busca la invitación. Al confirmar la recepción, debajo de la respuesta aparecen su mesa, la silla de cada pase y la flecha en el croquis. Si la familia está en dos mesas, podrá alternar entre ellas. Los pases que esperan silla quedan indicados. Al volver a abrir la invitación o pulsar **Actualizar**, se consulta la distribución vigente.
- **PDF.** Cada mesa muestra el código y el nombre de sus invitaciones. Debajo de cada nombre aparecen los pases de adulto y de niño asignados a esa mesa. Los pases que esperan mesa se agrupan por invitación en **Pases por asignar**. El croquis del salón aparece al final.
