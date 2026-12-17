# Cambiar los números de las mesas

Esta actualización del croquis del Salón Alejandra permite al administrador elegir un número del 1 al 20. Si ya lo tiene otra mesa, el panel propone un intercambio y resalta esa mesa en azul. Si está libre, puedes asignarlo directamente.

## Instalación

1. Abre el **SQL Editor** en el proyecto de Supabase que usa tu aplicación. El archivo `supabase/migrations/202612170001_cambiar_numero_mesas.sql` contiene la consulta completa. Cópiala y pulsa **Run**. Se puede repetir. Instala la función de numeración y sus permisos, sin modificar el acomodo al ejecutarla.
2. Conserva una copia de tus cambios locales. Si usas el servidor de desarrollo, detenlo con **Ctrl + C**. Descomprime el contenido del ZIP en la carpeta donde está `package.json`, combina las carpetas y acepta reemplazar los archivos coincidentes. Conserva `.env`, `public` y las fotos de tu proyecto.
3. Ejecuta `npm run dev` con Node.js 24 para probar en local. El paquete no agrega dependencias. Si usas Vercel, publica los cambios del proyecto en tu repositorio, incluidos los archivos del servidor y la migración, y espera a que termine el despliegue.
4. Entra en **/admin/mesas** y recarga con **Ctrl + F5**. Puedes practicar primero en **/admin/mesas/demo**, que utiliza datos ficticios en el navegador.

El ZIP incluye el código del croquis con los giros y las tres buffeteras de la versión anterior. Si ya instalaste el SQL para los giros, basta con el SQL de numeración. La numeración funciona incluso si todavía tienes pendiente la columna de giro de la actualización anterior.

## Intercambiar dos números

1. Pulsa el centro de la mesa que vas a renumerar o selecciónala en el menú del plano. El control también está disponible al seleccionar una silla.
2. En **Cambiar número**, selecciona el número deseado. Revisa las dos mesas resaltadas. Antes de confirmar puedes pulsar **Cancelar**.
3. Pulsa **Intercambiar números** o, si el número estaba disponible, **Guardar número**. Espera el aviso de confirmación y comprueba el cambio al recargar la página.

Por ejemplo, al intercambiar la mesa 1 con la 20, las personas sentadas en la antigua mesa 1 pasan a ver **Mesa 20** en su invitación. Mantienen su silla en el mismo sitio. Las personas de la antigua mesa 20 ven **Mesa 1**. Para deshacer el intercambio, vuelve a intercambiar los mismos dos números.

## Qué se conserva

- La ubicación, la forma y las sillas de cada mesa. Si una mesa nunca se arrastró, se guardan sus coordenadas iniciales antes de cambiar el número.
- Los invitados de cada silla, sus nombres, pases y confirmaciones.
- La mesa principal, las zonas de servicio y las buffeteras con sus giros.

El número visible se guarda en `wedding_event_tables.seating_number`. Se conservan el identificador de la mesa, su nombre interno y su orden de creación. Si alguien cambia la numeración al mismo tiempo, revisa el croquis actualizado antes de volver a elegir. Si se interrumpe la conexión durante el guardado, pulsa **Actualizar** para comprobar los números.

La wedding planner y las invitaciones muestran los nuevos números al recargar. Descarga un PDF nuevo después de terminar los cambios. Los ejemplares ya descargados o impresos conservan la numeración anterior.
