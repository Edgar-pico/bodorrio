# Cómo conservar el giro de los rectángulos

Esta actualización acumulativa del croquis del Salón Alejandra incluye la mesa principal, las siete zonas de servicio y las tres buffeteras delgadas. Conserva los identificadores de los once rectángulos. Respeta los lugares asignados y las confirmaciones.

## Instalar la corrección

1. Abre en **Supabase → SQL Editor** el mismo proyecto que usa tu aplicación. Puedes comparar su dirección con la variable `SUPABASE_URL` de Vercel.
2. Copia el contenido de `supabase/migrations/202612150002_guardar_rotacion_croquis.sql` y pulsa **Run**. Es la única consulta de este paquete. Se puede repetir si ya ejecutaste el SQL anterior. Crea la columna del ángulo si falta y completa con 0° únicamente los valores nulos. Respeta las coordenadas y los giros existentes. Al terminar, `giros_sin_valor` debe ser 0. Es normal ver 0 en `posiciones_con_giro` si aún no se guardó ningún giro.
3. Guarda una copia de tus cambios locales. Si usas el servidor de desarrollo, detenlo con Ctrl+C. Descomprime el ZIP y combina su contenido con la carpeta del proyecto que contiene `package.json`. Acepta reemplazar los archivos coincidentes. Conserva tu archivo `.env`, la carpeta `public` y las fotos. No hay dependencias nuevas.
4. Para trabajar en local, inicia `npm run dev` con Node.js 24. Si usas Vercel, publica los cambios de toda la carpeta `src`, incluida la API, y la migración SQL en el repositorio conectado. Espera a que finalice el despliegue. Publicar los archivos en Vercel por sí solo no ejecuta el SQL.
5. Abre **/admin/mesas** y pulsa **Ctrl + F5**. En **/admin/mesas/demo** los cambios se guardan únicamente en el navegador.

## Comprobar el guardado

1. Elige **Buffetera 1**, pulsa el botón de giro de 90° y espera a que aparezca **Giro guardado** junto al control.
2. Arrastra la buffetera a la posición deseada. Espera a que el panel termine de guardar y recarga con F5. El ángulo debe conservarse. Puedes devolverla al ángulo inicial con **Volver a 0°**.
3. Para comprobar el valor desde Supabase, ejecuta esta consulta de lectura después de guardar.

```sql
SELECT x, y, rotation_deg AS grados
FROM public.wedding_table_positions
WHERE table_id = '7d527dbe-21fc-4c55-8b5a-c77722531dd3';
```

Una fila muestra los datos de Buffetera 1. Si nunca se ha guardado su posición, la consulta puede devolver cero filas. Para ver el resultado en el plano de la wedding planner o de los invitados, actualiza la vista o genera el PDF de nuevo.

## Si aparece «Giro pendiente»

El panel mantiene la vista previa en esa pestaña cuando no puede confirmar el guardado. **Reintentar** vuelve a enviar el giro. **Descartar** abandona la vista previa. Hasta resolverla se pausa el movimiento de otras mesas para evitar perder el ajuste. Recargar la pestaña descarta la vista previa pendiente.

- Si el aviso menciona `rotation_deg`, revisa el proyecto del paso 1 y ejecuta la consulta del paso 2. Espera unos segundos y pulsa **Reintentar**.
- Si el servidor devuelve otro ángulo, verifica que el despliegue incluya la interfaz y el servidor completos y recarga la aplicación.
- Si otra persona movió el rectángulo, revisa el centro actualizado antes de reintentar. El giro se aplicará sobre esa ubicación.
- Si se interrumpió la conexión, vuelve a intentarlo al recuperarla. Repetir el mismo giro no lo suma dos veces.

Puedes usar los botones de 15° y 90°, soltar la barra o escribir un ángulo entero de 0° a 359° y pulsar Enter. **Restablecer posición inicial** cambia el centro y conserva el ángulo. Cerca del borde, el centro se ajusta lo necesario para que el rectángulo completo quede dentro del croquis.
