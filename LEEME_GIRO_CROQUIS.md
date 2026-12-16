# Girar rectángulos y acomodar tres buffeteras

Actualización para el croquis del Salón Alejandra. Incluye la mesa principal, los siete servicios anteriores y tres mesas de buffet más delgadas. Los once rectángulos se mueven y giran individualmente.

## Instalar

1. En **Supabase → SQL Editor → New query**, pega el contenido de `supabase/migrations/202612150001_rotacion_croquis.sql` y pulsa **Run**. Es la única consulta de esta actualización. Conserva las coordenadas guardadas y asigna un giro inicial de 0°. Si ya la aplicaste, no es necesario repetirla.
2. Detén el servidor local con Ctrl+C. Extrae el contenido del ZIP en la carpeta donde está `package.json`. Combina las carpetas y acepta reemplazar los archivos coincidentes. Conserva tu carpeta `public` con las fotos y tu archivo `.env`.
3. Ejecuta `npm run dev` con Node.js 24 y abre `/admin/mesas`. La ruta `/admin/mesas/demo` permite probar con datos ficticios en tu navegador. Esta actualización no agrega dependencias.
4. Para publicarla, ejecuta `npm run build` y sube los cambios de `src` y la nueva migración a tu repositorio para desplegar en Vercel. El despliegue no ejecuta la consulta de Supabase.

## Uso en el panel

- Toca un rectángulo o elígelo en el menú del croquis. Las tres mesas azules se llaman **Buffetera 1**, **Buffetera 2** y **Buffetera 3**. Aparecen inicialmente en el jardín izquierdo, debajo del inflable.
- Usa los botones de **15°** o **90°** hacia la izquierda o la derecha. También puedes mover el deslizador o escribir un número entero entre 0 y 359 y pulsar Enter. Al soltar el deslizador se guarda el ángulo.
- **Volver a 0°** deja el rectángulo horizontal. **Restablecer posición inicial** lo devuelve a su ubicación de partida conservando el giro. Si lo giras junto a un borde, el centro se ajusta lo necesario para mantenerlo dentro del plano.
- Arrastra el rectángulo para acomodarlo o usa las flechas para los ajustes pequeños. Puedes ampliar el croquis con el botón **+**.
- Tras guardar, puedes actualizar el plano de la wedding planner, volver a abrir la ubicación de una invitación con silla asignada o descargar un PDF nuevo para ver la distribución actual.

Las 20 mesas de invitados mantienen sus sillas, números y asignaciones. Este cambio no modifica confirmaciones, pases ni la capacidad del salón.
