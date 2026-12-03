# Ajustar pases desde BODORRIO

## Instalar

1. Extrae el ZIP en la raíz del proyecto, junto a `package.json`, y combina las carpetas.
2. En el SQL Editor de Supabase de `bodorrio-bd`, ejecuta completo `supabase/migrations/202612030001_admin_ajustar_invitacion.sql`. Se aplica sobre el proyecto que ya tiene el plano de mesas. Instala una función para editar desde el administrador. Las invitaciones existentes se modifican únicamente al guardar su ficha.
3. Publica los archivos actualizados en Vercel. Para probar en local usa `npm run dev`.

## Liberar uno, varios o todos

En **Admin → Invitados y pases**, localiza la familia y pulsa **Liberar pases**. Escribe los adultos y niños que quieres retirar y pulsa **Aplicar cantidad**. Para cancelar todos los pases de recepción, pulsa **Liberar todos**. Revisa **Al guardar** y pulsa **Guardar cambios**. Puedes cancelar antes de guardar.

El descuento se calcula por separado para cada tipo de pase. Por ejemplo, una familia con tres adultos otorgados y dos confirmados tiene un pase de adulto sin usar. Si liberas dos adultos, quedará un adulto otorgado y confirmado. Cuando se retiran confirmados se liberan las sillas de los números de pase superiores de ese tipo. Los lugares recuperados se pueden asignar a otra invitación.

## Corregir la invitación

Con **Editar** puedes ajustar otorgados y confirmados por separado, cambiar la respuesta entre **Confirmada**, **Pendiente** y **No asistirá**, cambiar entre recepción y solo misa, modificar contactos, desactivar o reactivar la invitación. Marcarla como pendiente o como no asistirá retira los confirmados y sus sillas. Los pases otorgados continúan reservados mientras la invitación de recepción esté activa. Usa **Liberar todos** para devolverlos también.

Para recuperar una invitación cancelada, abre **Editar**, asigna los pases y elige **Pendiente** para que la familia responda otra vez. También puedes elegir **Confirmada** e indicar cuántos asistirán. Los pases nuevos o recuperados quedan disponibles para sentarlos desde **Plano de mesas**. El cupo total se puede ajustar desde **Guardar cupo** en el mismo panel.
