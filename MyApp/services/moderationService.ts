import { supabase } from './supabase/client';
import { signPlanPhotos } from './planService';
import { track } from './analyticsService';
import { formatPrice, LISTING_KIND_LABELS, type ListingKind } from '../utils/housing';

// Tipos de contenido que se pueden reportar (coincide con el check de public.reports).
export type ReportTarget =
  | 'post'
  | 'comment'
  | 'forum_question'
  | 'forum_answer'
  | 'message'
  | 'user'
  | 'map_location'
  | 'raite'
  | 'housing_listing'
  | 'plan'
  | 'plan_message';

export const REPORT_REASONS = [
  'Spam o publicidad',
  'Acoso o discurso de odio',
  'Contenido sexual o violento',
  'Información falsa',
  'Otro',
] as const;

// Reportar contenido o a un usuario; el admin lo revisa en la cola de moderación.
export const reportContent = async (
  reporterId: string,
  targetType: ReportTarget,
  targetId: string,
  reason: string
): Promise<void> => {
  const text = reason.trim().slice(0, 1000);
  if (!text) throw new Error('Indica el motivo del reporte');
  const { error } = await supabase
    .from('reports')
    .insert({ reporter_id: reporterId, target_type: targetType, target_id: targetId, reason: text });
  if (error) throw error;
  void track('report_submitted', { target_type: targetType });
};

export const blockUser = async (blockerId: string, blockedId: string): Promise<void> => {
  if (blockerId === blockedId) throw new Error('No puedes bloquearte a ti mismo');
  const { error } = await supabase.from('blocks').insert({ blocker_id: blockerId, blocked_id: blockedId });
  // 23505: ya estaba bloqueado
  if (error && error.code !== '23505') throw error;
};

export const unblockUser = async (blockerId: string, blockedId: string): Promise<void> => {
  const { error } = await supabase.from('blocks').delete().eq('blocker_id', blockerId).eq('blocked_id', blockedId);
  if (error) throw error;
};

// Ids de usuarios que `userId` bloqueó (para ocultar su contenido).
export const getBlockedIds = async (userId: string): Promise<string[]> => {
  const { data, error } = await supabase.from('blocks').select('blocked_id').eq('blocker_id', userId);
  if (error) throw error;
  return (data ?? []).map((row) => row.blocked_id);
};

export interface BlockedUser {
  id: string;
  name: string;
  photoUrl?: string;
  blockedAt: string;
}

// Usuarios que `userId` bloqueó, con nombre y foto (más recientes primero) para la pantalla de desbloqueo.
export const listBlockedUsers = async (userId: string): Promise<BlockedUser[]> => {
  const { data, error } = await supabase
    .from('blocks')
    .select('blocked_id, created_at')
    .eq('blocker_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  const rows = (data ?? []) as { blocked_id: string; created_at: string }[];
  if (rows.length === 0) return [];

  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, name, photo_url')
    .in('id', rows.map((r) => r.blocked_id));
  const byId = new Map<string, { name?: string; photo_url?: string | null }>(
    ((profiles ?? []) as any[]).map((p) => [p.id, p])
  );
  return rows.map((r) => ({
    id: r.blocked_id,
    name: byId.get(r.blocked_id)?.name || 'Usuario',
    photoUrl: byId.get(r.blocked_id)?.photo_url || undefined,
    blockedAt: r.created_at,
  }));
};

// Quita los elementos cuyo autor está bloqueado.
export const excludeBlocked = <T>(items: T[], blockedIds: string[], authorOf: (item: T) => string): T[] => {
  if (blockedIds.length === 0) return items;
  const blocked = new Set(blockedIds);
  return items.filter((item) => !blocked.has(authorOf(item)));
};

// ---------------------------------------------------------------------------
// Cola de moderación (panel admin). RLS solo deja leer/actualizar todos los reportes a un admin.
// ---------------------------------------------------------------------------

export type ReportStatus = 'open' | 'reviewed' | 'dismissed';

export interface AdminReport {
  id: string;
  reporterId: string;
  reporterName?: string;
  targetType: ReportTarget;
  targetId: string;
  reason: string;
  status: ReportStatus;
  createdAt: string;
  // Resumen del contenido reportado, si es posible obtenerlo (los mensajes solo los puede leer un admin mientras el reporte siga abierto).
  targetSummary?: string;
  /** Foto de un plan reportado: enlace temporal. */
  targetPhoto?: { path: string; url: string };
  /** Solo en anuncios de vivienda que aún existen: si está oculto. */
  listingHidden?: boolean;
}

// tabla y columna de texto a mostrar por tipo de objetivo
const SUMMARY_SOURCES: Partial<
  Record<ReportTarget, { table: 'posts' | 'comments' | 'forum_questions' | 'forum_answers' | 'profiles' | 'messages' | 'plan_messages'; column: string }>
> = {
  post: { table: 'posts', column: 'caption' },
  comment: { table: 'comments', column: 'text' },
  forum_question: { table: 'forum_questions', column: 'title' },
  forum_answer: { table: 'forum_answers', column: 'content' },
  user: { table: 'profiles', column: 'name' },
  message: { table: 'messages', column: 'text' },
  plan_message: { table: 'plan_messages', column: 'text' },
};

const SUMMARY_MAX = 140;

const truncate = (text: string): string => (text.length > SUMMARY_MAX ? `${text.slice(0, SUMMARY_MAX)}…` : text);

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// Resúmenes por tipo; si una consulta falla o el contenido ya no existe, simplemente no hay resumen.
const fetchSummaries = async (rows: { target_type: ReportTarget; target_id: string }[]) => {
  const summaries = new Map<string, string>();
  const planPhotos = new Map<string, { path: string; url: string }>();
  await Promise.all(
    (Object.keys(SUMMARY_SOURCES) as ReportTarget[]).map(async (type) => {
      const source = SUMMARY_SOURCES[type];
      // target_id es texto libre: en los mensajes de plan, un id que no es UUID dejaría sin resumen a todos.
      const valid = (id: string) => type !== 'plan_message' || UUID.test(id);
      const ids = [...new Set(rows.filter((r) => r.target_type === type && valid(r.target_id)).map((r) => r.target_id))];
      if (!source || ids.length === 0) return;
      const { data, error } = await supabase.from(source.table).select(`id, ${source.column}`).in('id', ids);
      if (error || !data) return;
      for (const row of data as any[]) {
        const value = row[source.column];
        if (typeof value === 'string' && value.trim()) summaries.set(`${type}:${row.id}`, truncate(value.trim()));
      }
    })
  );
  const raiteIds = [...new Set(rows.filter((r) => r.target_type === 'raite').map((r) => r.target_id))];
  if (raiteIds.length > 0) {
    // Completo: lo que se reporta suele estar en las notas.
    const { data } = await supabase.from('raites').select('id, origin, destination, notes').in('id', raiteIds);
    for (const raite of data ?? []) {
      const notes = raite.notes.trim();
      summaries.set(`raite:${raite.id}`, `${raite.origin} a ${raite.destination}${notes ? `. Notas: ${notes}` : ''}`);
    }
  }
  const planIds = [
    ...new Set(rows.filter((r) => r.target_type === 'plan' && UUID.test(r.target_id)).map((r) => r.target_id)),
  ];
  if (planIds.length > 0) {
    const { data } = await supabase.from('plans').select('id, title, place, details, photo_path').in('id', planIds);
    for (const plan of data ?? []) {
      const details = plan.details.trim();
      summaries.set(`plan:${plan.id}`, `${plan.title}, en ${plan.place}${details ? `. Detalles: ${details}` : ''}`);
    }
    const urls = await signPlanPhotos((data ?? []).flatMap((plan) => plan.photo_path ?? []));
    for (const { id, photo_path: path } of data ?? []) {
      const url = path && urls.get(path);
      if (url) planPhotos.set(id, { path, url });
    }
  }
  return { summaries, planPhotos };
};

// Anuncios de vivienda reportados: un admin también ve los ocultos. La descripción va completa,
// porque lo que se reporta suele estar ahí.
const fetchReportedListings = async (rows: { target_type: ReportTarget; target_id: string }[]) => {
  // target_id es texto libre: un solo id que no sea UUID haría fallar la consulta de todos.
  const ids = [
    ...new Set(
      rows
        .filter((r) => r.target_type === 'housing_listing' && UUID.test(r.target_id))
        .map((r) => r.target_id.toLowerCase())
    ),
  ];
  if (ids.length === 0) return new Map<string, { summary: string; hidden: boolean }>();
  const { data, error } = await supabase
    .from('housing_listings')
    .select('id, kind, zone, price_mxn, description, hidden_at')
    .in('id', ids);
  if (error) throw error;
  return new Map(
    data.map((row) => {
      const kind = row.kind as ListingKind;
      const title = `${LISTING_KIND_LABELS[kind]} en ${row.zone}, ${formatPrice(kind, row.price_mxn)}`;
      const description = row.description.trim();
      return [row.id, { summary: description ? `${title}. ${description}` : title, hidden: row.hidden_at !== null }];
    })
  );
};

// Reportes abiertos, los más antiguos primero (SLA de 24 h).
export const listOpenReports = async (limit = 100): Promise<AdminReport[]> => {
  const { data, error } = await supabase
    .from('reports')
    .select('id, reporter_id, target_type, target_id, reason, status, created_at')
    .eq('status', 'open')
    .order('created_at', { ascending: true })
    .limit(limit);
  if (error) throw error;
  const rows = (data ?? []) as any[];
  if (rows.length === 0) return [];

  const reporterIds = [...new Set(rows.map((r) => r.reporter_id as string))];
  const [{ summaries, planPhotos }, listings, reporters] = await Promise.all([
    fetchSummaries(rows),
    fetchReportedListings(rows),
    supabase.from('profiles').select('id, name').in('id', reporterIds),
  ]);
  const names = new Map<string, string>(((reporters.data ?? []) as any[]).map((p) => [p.id, p.name]));

  return rows.map((r) => {
    const listing = r.target_type === 'housing_listing' ? listings.get(r.target_id.toLowerCase()) : undefined;
    return {
      id: r.id,
      reporterId: r.reporter_id,
      reporterName: names.get(r.reporter_id) || undefined,
      targetType: r.target_type,
      targetId: r.target_id,
      reason: r.reason,
      status: r.status,
      createdAt: r.created_at,
      targetSummary: listing?.summary ?? summaries.get(`${r.target_type}:${r.target_id}`),
      targetPhoto: r.target_type === 'plan' ? planPhotos.get(r.target_id) : undefined,
      listingHidden: listing?.hidden,
    };
  });
};

// Marca un reporte como revisado o descartado (solo el admin puede, por RLS).
export const resolveReport = async (
  reportId: string,
  reviewerId: string,
  status: Exclude<ReportStatus, 'open'>
): Promise<void> => {
  const { error } = await supabase
    .from('reports')
    .update({ status, reviewed_by: reviewerId, reviewed_at: new Date().toISOString() })
    .eq('id', reportId)
    .eq('status', 'open');
  if (error) throw error;
};
