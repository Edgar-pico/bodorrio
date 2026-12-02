# Croquis del Salón Alejandra para BODORRIO-WEB

## Integración en el proyecto existente

1. Descomprime esta actualización en la carpeta de BODORRIO-WEB que contiene `package.json`. Combina las carpetas `src` y `supabase` y reemplaza los archivos del mismo nombre.
2. En el SQL Editor de tu proyecto Supabase, ejecuta `supabase/migrations/202612020001_wedding_table_positions.sql`. Este paso agrega el guardado de posiciones al módulo de mesas existente. Requiere que el proyecto ya tenga la función `public.admin_get_wedding_seating()`.
3. Ejecuta `npm run dev`. Entra a `/admin` y elige **Plano de mesas**. Para probar primero con invitados de ejemplo, abre `/admin/mesas/demo` en desarrollo.
4. Para publicar, incluye los archivos del ZIP en tu despliegue habitual de BODORRIO-WEB.

## Uso

Arrastra el número del centro de una mesa y suéltalo donde quieras. El mensaje **Posición guardada** confirma el cambio. Usa **+** para ampliar el croquis o el selector **Elegir mesa** para abrir directamente una mesa. Puedes seleccionar una silla en el croquis o en la lista numerada de la mesa. Con el foco en el número central, las flechas del teclado ajustan la posición.

El PDF del salón muestra el espacio de recepción vacío. Las 20 mesas parten de una distribución propuesta en cinco filas de cuatro, con espacio central para el pasillo. El panel administrativo comparte las posiciones guardadas en Supabase. La demo conserva sus datos en el navegador donde la usas.
