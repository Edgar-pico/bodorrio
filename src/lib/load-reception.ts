import type { ReceptionReport } from './reception';

export async function loadReception(): Promise<ReceptionReport> {
  const response = await fetch('/api/planner/report',{cache:'no-store'});
  if (response.status === 401) { window.location.assign('/admin/login'); throw new Error('La sesión venció.'); }
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || 'No pudimos cargar la recepción.');
  return data;
}
