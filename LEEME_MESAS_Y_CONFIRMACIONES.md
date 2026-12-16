# Salón Alejandra · Actualización del croquis

Esta versión incluye los siete servicios y la mesa principal. Se puede aplicar sobre el proyecto original o sobre la versión anterior. Si ya confirmaste a los invitados, no hace falta repetir la consulta.

## 1. Aplicar la actualización

1. Si tienes abierto el servidor local, detenlo con Ctrl+C en su terminal.
2. Descomprime el contenido del ZIP en la raíz del proyecto, junto a `package.json`. Combina las carpetas y acepta reemplazar los archivos coincidentes. Debe quedar `src/lib/service-areas.ts` dentro de tu proyecto. Conserva tus carpetas `public`, `.git` y tu archivo `.env`.
3. Con las dependencias del proyecto ya instaladas, ejecuta `npm run dev` y abre `/admin/mesas`. Para probar sin tocar la distribución real, usa `/admin/mesas/demo` en desarrollo. Si es una copia nueva sin dependencias, ejecuta primero `npm ci` con Node.js 24.
4. Para actualizar el sitio en línea, ejecuta `npm run build` y publica los cambios de `src` mediante tu flujo habitual de GitHub y Vercel. Incluye los archivos nuevos `src/lib/service-areas.ts` y `src/lib/server/floor-positions.ts`.

El croquis usa la tabla de posiciones que ya tienes. No requiere instalar paquetes nuevos, cambiar variables ni volver a ejecutar las migraciones.

## 2. Acomodar la mesa principal y los servicios

La **Mesa principal** es el rectángulo dorado frente al escenario, entre las mesas 2 y 3. Para moverla, arrástrala o selecciónala en el menú del plano y usa las flechas. Se guarda de forma independiente y aparece también en el PDF. No tiene sillas asignables ni cambia el cupo.

El grupo de rock empieza en el escenario, con sonido y dúo a los lados. El inflable está en el jardín izquierdo. Snacks, espadas y fresas con crema y crepas están en el derecho. Fresas con crema y crepas comparten un solo rectángulo.

- Arrastra un rectángulo y espera el aviso de posición guardada. Usa **+** para ampliar el plano.
- También puedes seleccionar una zona en la lista de arriba y moverla con las flechas. **Restablecer posición inicial** devuelve solo esa zona al lugar de partida.
- El administrador puede mover las zonas. La wedding planner y los invitados con lugar asignado las ven en su croquis. El PDF incluye las posiciones al momento de descargarlo.
- Las 20 mesas, las sillas y los pases conservan sus identificadores. Cada zona usa una clave propia en `wedding_table_positions` desde su primer movimiento.

## 3. Confirmar invitaciones pendientes

La confirmación es independiente del croquis. Descomprimir o publicar el ZIP no actualiza las respuestas.

En **Supabase → SQL Editor → New query**, pega todo el contenido de `supabase/manual/confirmar_pendientes.sql` y pulsa **Run** si deseas confirmar todos los pases autorizados. El historial guarda el cambio y su fecha. El esquema actual no distingue quién hizo la confirmación.

- Se confirman las invitaciones activas pendientes. Para recepción se toman todos los adultos y niños autorizados. Las de solo ceremonia quedan con cero pases de recepción.
- Se conservan las inactivas, las rechazadas y las ya confirmadas, incluidas las que solo usaron parte de sus pases.
- El resultado muestra las invitaciones modificadas y los pases nuevos. `solo_ceremonia` está incluido en `invitaciones_confirmadas`.
- Si `por_revisar` es mayor que cero, comprueba las invitaciones pendientes con la consulta de abajo. Pueden tener un desglose que no coincide con el total, una recepción sin pases o una ceremonia con pases.
- No se asignan sillas automáticamente. En **Plano de mesas → Actualizar**, revisa **Por sentar**.

Esta consulta de solo lectura sirve antes o después del cambio para ver las invitaciones activas que siguen pendientes.

```sql
SELECT invitation_code, full_name, invitation_type,
       allowed_adults, allowed_children, allowed_passes
FROM public.wedding_guests
WHERE is_active AND confirmation_status = 'pending'
ORDER BY invitation_code;
```
