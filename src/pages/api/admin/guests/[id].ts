import type { APIRoute } from 'astro';
import { getAdminSession } from '../../../../lib/server/admin-auth';
import { hasSameOrigin, json } from '../../../../lib/server/http';
import { contactsForRpc, parseInvitationContacts, parseInvitationMode } from '../../../../lib/server/invitations';
import { getWeddingDatabase } from '../../../../lib/server/supabase';

export const prerender = false;

const isUuid = (value: string | undefined) =>
  Boolean(value && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value));

export const PATCH: APIRoute = async ({ request, cookies, params }) => {
  if (!hasSameOrigin(request)) return json({ message: 'Solicitud no permitida.' }, 403);
  const admin = await getAdminSession(cookies);
  if (!admin) return json({ message: 'Tu sesión venció. Inicia sesión nuevamente.' }, 401);
  if (!isUuid(params.id)) return json({ message: 'Invitación no válida.' }, 400);

  try {
    const body = (await request.json()) as {
      action?: unknown;
      expectedUpdatedAt?: unknown;
      status?: unknown;
      confirmedAdults?: unknown;
      confirmedChildren?: unknown;
      fullName?: unknown;
      contacts?: unknown;
      invitationMode?: unknown;
      invitationType?: unknown;
      allowedAdults?: unknown;
      allowedChildren?: unknown;
      isActive?: unknown;
    };
    const database = getWeddingDatabase();

    if (body.action === 'release') {
      const { error } = await database.rpc('admin_release_unused_wedding_passes', { p_guest_id: params.id });
      if (error) {
        if (error.message.includes('PASSES_NOT_RELEASABLE')) return json({ message: 'Solo puedes liberar pases después de una confirmación o rechazo.' }, 409);
        throw error;
      }
      return json({ ok: true });
    }

    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const contacts = parseInvitationContacts(body.contacts);
    const invitationMode = parseInvitationMode(body.invitationMode);
    const invitationType = body.invitationType === 'ceremony_only' ? 'ceremony_only' : 'reception';
    const allowedAdults = invitationType === 'ceremony_only' ? 0 : Number(body.allowedAdults);
    const allowedChildren = invitationType === 'ceremony_only' ? 0 : Number(body.allowedChildren);
    const isActive = body.isActive !== false;

    if (fullName.length < 2 || fullName.length > 120 || !contacts || (invitationMode === 'individual' && contacts.length !== 1)) {
      return json({ message: 'Revisa el nombre de la invitación y los datos de cada destinatario.' }, 400);
    }
    const adjusting = body.action === 'adjust';
    if (!Number.isInteger(allowedAdults) || !Number.isInteger(allowedChildren) || allowedAdults < 0 || allowedChildren < 0 || allowedAdults + allowedChildren > 20 || (!adjusting && invitationType === 'reception' && allowedAdults + allowedChildren < 1)) {
      return json({ message: 'La cantidad de pases de adultos y niños no es válida.' }, 400);
    }

    const profile = {
      p_guest_id: params.id,
      p_full_name: fullName,
      p_contacts: contactsForRpc(contacts),
      p_invitation_mode: invitationMode,
      p_invitation_type: invitationType,
      p_allowed_adults: allowedAdults,
      p_allowed_children: allowedChildren,
      p_is_active: isActive
    };

    if (adjusting) {
      const counts = [body.allowedAdults, body.allowedChildren, body.confirmedAdults, body.confirmedChildren];
      if (!counts.every(value => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 20)
        || !['pending', 'confirmed', 'declined'].includes(String(body.status))
        || !['individual', 'group'].includes(String(body.invitationMode))
        || !['reception', 'ceremony_only'].includes(String(body.invitationType))
        || typeof body.isActive !== 'boolean' || typeof body.expectedUpdatedAt !== 'string'
        || !Number.isFinite(Date.parse(body.expectedUpdatedAt))) {
        return json({ message: 'Revisa el estado y los pases de la invitación.' }, 400);
      }
    }
    const { error } = adjusting
      ? await database.rpc('admin_adjust_wedding_invitation', {
          ...profile, p_expected_updated_at: body.expectedUpdatedAt, p_status: body.status,
          p_confirmed_adults: body.confirmedAdults, p_confirmed_children: body.confirmedChildren
        })
      : await database.rpc('admin_save_wedding_guest', profile);

    if (error) {
      if (error.message.includes('INVITATION_CHANGED')) return json({ code: 'INVITATION_CHANGED', message: 'La invitación cambió mientras la editabas. Abre su ficha otra vez para revisar los datos actuales.' }, 409);
      if (error.message.includes('INVITATION_NOT_FOUND')) return json({ message: 'La invitación ya no está disponible.' }, 404);
      if (error.message.includes('PASS_LIMIT')) return json({ message: 'Revisa los pases otorgados y confirmados. Para liberar todos los pases de recepción, elige «No asistirá».' }, 400);
      if (error.message.includes('INVALID_CONTACTS')) return json({ message: 'Revisa los nombres y teléfonos de los contactos.' }, 400);
      if (adjusting && error.code === 'PGRST202') return json({ message: 'Falta instalar la migración de ajuste de pases en Supabase.' }, 503);
      if (error.message.includes('RECEPTION_CAPACITY')) return json({ message: 'No hay suficientes pases disponibles en el cupo del salón.' }, 409);
      if (error.message.includes('INDIVIDUAL_CONTACT_LIMIT')) return json({ message: 'Una invitación individual debe tener exactamente un contacto.' }, 400);
      if (error.message.includes('CONFIRMED_PASSES_CONFLICT')) return json({ message: 'No puedes reducir adultos o niños por debajo de lo ya confirmado, ni convertir esa confirmación a solo misa.' }, 409);
      if (error.message.includes('PHONE_MUST_HAVE_10_DIGITS')) return json({ message: 'El teléfono debe tener 10 dígitos.' }, 400);
      if (error.message.includes('PHONE_ALREADY_ASSIGNED')) return json({ message: 'Uno de los teléfonos ya pertenece a otra invitación activa.' }, 409);
      if (error.message.includes('wedding_invitation_contacts_guest_id_phone_normalized_key')) return json({ message: 'No repitas el mismo teléfono dentro de una invitación.' }, 409);
      throw error;
    }

    return json({ ok: true });
  } catch (error) {
    console.error('Administrator guest update failed', error);
    return json({ message: 'No pudimos actualizar la invitación.' }, 503);
  }
};

export const ALL: APIRoute = () => json({ message: 'Método no permitido.' }, 405);
