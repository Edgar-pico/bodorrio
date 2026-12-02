import type { AstroCookies } from 'astro';
import { getWeddingAuth, getWeddingDatabase } from './supabase';

const ACCESS_COOKIE = 'wedding_admin_access';
const REFRESH_COOKIE = 'wedding_admin_refresh';

type StaffSession = {
  role: 'admin' | 'planner';
  userId: string;
  email: string;
  displayName: string;
};

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: import.meta.env.PROD,
    sameSite: 'strict' as const,
    path: '/',
    maxAge
  };
}

export function setAdminSessionCookies(
  cookies: AstroCookies,
  session: { access_token: string; refresh_token: string; expires_in?: number }
) {
  cookies.set(ACCESS_COOKIE, session.access_token, cookieOptions(session.expires_in ?? 3600));
  cookies.set(REFRESH_COOKIE, session.refresh_token, cookieOptions(60 * 60 * 24 * 30));
}

export function clearAdminSessionCookies(cookies: AstroCookies) {
  cookies.delete(ACCESS_COOKIE, { path: '/' });
  cookies.delete(REFRESH_COOKIE, { path: '/' });
}

export async function findStaff(user: { id: string; email?: string }): Promise<StaffSession | null> {
  const db = getWeddingDatabase();
  const admin = await db.from('wedding_admins').select('email,display_name')
    .eq('user_id', user.id).eq('is_active', true).maybeSingle();
  if (admin.error) throw admin.error;
  if (admin.data) return { role: 'admin', userId: user.id, email: admin.data.email, displayName: admin.data.display_name };

  const planner = await db.from('wedding_planners').select('user_id')
    .eq('user_id', user.id).eq('is_active', true).maybeSingle();
  if (planner.error) throw planner.error;
  return planner.data ? { role: 'planner', userId: user.id, email: user.email ?? '', displayName: 'Wedding planner' } : null;
}

export async function getStaffSession(cookies: AstroCookies): Promise<StaffSession | null> {
  try {
    const auth = getWeddingAuth();
    let accessToken = cookies.get(ACCESS_COOKIE)?.value;
    const refreshToken = cookies.get(REFRESH_COOKIE)?.value;
    let user = accessToken ? (await auth.auth.getUser(accessToken)).data.user : null;

    if (!user && refreshToken) {
      const refreshed = await auth.auth.refreshSession({ refresh_token: refreshToken });
      if (refreshed.data.session) {
        setAdminSessionCookies(cookies, refreshed.data.session);
        accessToken = refreshed.data.session.access_token;
        user = refreshed.data.user;
      }
    }

    if (!user || !accessToken) {
      clearAdminSessionCookies(cookies);
      return null;
    }

    const staff = await findStaff(user);
    if (!staff) clearAdminSessionCookies(cookies);
    return staff;
  } catch (error) {
    console.error('Administrator session validation failed', error);
    return null;
  }
}

export async function getAdminSession(cookies: AstroCookies) {
  const staff = await getStaffSession(cookies);
  return staff?.role === 'admin' ? staff : null;
}
