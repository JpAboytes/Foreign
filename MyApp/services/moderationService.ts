import { supabase } from './supabase/client';
import { signPlanPhotos } from './planService';
import { track } from './analyticsService';
import { logError } from './monitoring';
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

  const { data: profiles, error: profilesError } = await supabase
    .from('profiles')
    .select('id, name, photo_url')
    .in('id', rows.map((r) => r.blocked_id));
  // Sin nombres saldrían todos como «Usuario» y no se sabría a quién se desbloquea.
  if (profilesError) throw profilesError;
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

export interface ReportedPhoto {
  path: string;
  url: string;
}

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
  /** Fotos de una publicación, un lugar o un plan. En los planes el enlace es temporal: `path` no cambia. */
  targetPhotos?: ReportedPhoto[];
  /** Falló la carga de lo reportado o de su foto: no quiere decir que ya no exista. */
  targetLoadFailed?: boolean;
  /** Solo en anuncios de vivienda que aún existen: si está oculto. */
  listingHidden?: boolean;
}

// tabla y columna de texto a mostrar por tipo de objetivo
const SUMMARY_SOURCES: Partial<
  Record<ReportTarget, { table: 'comments' | 'forum_questions' | 'forum_answers' | 'profiles' | 'messages' | 'plan_messages'; column: string }>
> = {
  comment: { table: 'comments', column: 'text' },
  forum_question: { table: 'forum_questions', column: 'title' },
  forum_answer: { table: 'forum_answers', column: 'content' },
  user: { table: 'profiles', column: 'name' },
  message: { table: 'messages', column: 'text' },
  plan_message: { table: 'plan_messages', column: 'text' },
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

type ReportedRow = { target_type: ReportTarget; target_id: string };

// target_id es texto libre: un solo id que no sea UUID haría fallar la consulta de todos.
const reportedIds = (rows: ReportedRow[], type: ReportTarget): string[] => [
  ...new Set(
    rows.filter((r) => r.target_type === type && UUID.test(r.target_id)).map((r) => r.target_id.toLowerCase())
  ),
];

const targetKey = (type: ReportTarget, id: string) => `${type}:${id.toLowerCase()}`;

const publicPhotos = (urls: (string | null)[]): ReportedPhoto[] =>
  [...new Set(urls)].flatMap((url) => (url ? { path: url, url } : []));

// Resúmenes por tipo. Si el contenido ya no existe no hay resumen; si su consulta falla, queda en `failed`.
// El texto va completo: con él se decide si se borra.
const fetchSummaries = async (rows: ReportedRow[]) => {
  const summaries = new Map<string, string>();
  const photos = new Map<string, ReportedPhoto[]>();
  const failed = new Set<string>();
  const fail = (type: ReportTarget, ids: string[], error: unknown) => {
    logError(`Error al cargar contenido reportado: ${type}`, error);
    ids.forEach((id) => failed.add(targetKey(type, id)));
  };

  const texts = (Object.keys(SUMMARY_SOURCES) as ReportTarget[]).map(async (type) => {
    const source = SUMMARY_SOURCES[type];
    const ids = reportedIds(rows, type);
    if (!source || ids.length === 0) return;
    const { data, error } = await supabase.from(source.table).select(`id, ${source.column}`).in('id', ids);
    if (error) return fail(type, ids, error);
    for (const row of data as any[]) {
      const value = row[source.column];
      if (typeof value === 'string') summaries.set(targetKey(type, row.id), value.trim() || 'Sin texto');
    }
  });

  const posts = async () => {
    const ids = reportedIds(rows, 'post');
    if (ids.length === 0) return;
    const { data, error } = await supabase.from('posts').select('id, caption, image_url').in('id', ids);
    if (error) return fail('post', ids, error);
    for (const post of data) {
      summaries.set(targetKey('post', post.id), post.caption.trim() || 'Sin texto');
      photos.set(targetKey('post', post.id), publicPhotos([post.image_url]));
    }
  };

  const places = async () => {
    const ids = reportedIds(rows, 'map_location');
    if (ids.length === 0) return;
    const { data, error } = await supabase.from('map_locations').select('id, title, description, image_urls').in('id', ids);
    if (error) return fail('map_location', ids, error);
    for (const place of data) {
      const description = place.description.trim();
      summaries.set(targetKey('map_location', place.id), description ? `${place.title}. ${description}` : place.title);
      photos.set(targetKey('map_location', place.id), publicPhotos(place.image_urls));
    }
  };

  const raites = async () => {
    const ids = reportedIds(rows, 'raite');
    if (ids.length === 0) return;
    const { data, error } = await supabase.from('raites').select('id, origin, destination, notes').in('id', ids);
    if (error) return fail('raite', ids, error);
    for (const raite of data) {
      const notes = raite.notes.trim();
      summaries.set(
        targetKey('raite', raite.id),
        `${raite.origin} a ${raite.destination}${notes ? `. Notas: ${notes}` : ''}`
      );
    }
  };

  const plans = async () => {
    const ids = reportedIds(rows, 'plan');
    if (ids.length === 0) return;
    const { data, error } = await supabase.from('plans').select('id, title, place, details, photo_path').in('id', ids);
    if (error) return fail('plan', ids, error);
    for (const plan of data) {
      const details = plan.details.trim();
      summaries.set(
        targetKey('plan', plan.id),
        `${plan.title}, en ${plan.place}${details ? `. Detalles: ${details}` : ''}`
      );
    }
    const urls = await signPlanPhotos(data.flatMap((plan) => plan.photo_path ?? []));
    for (const { id, photo_path: path } of data) {
      if (!path) continue;
      const url = urls.get(path);
      if (url) photos.set(targetKey('plan', id), [{ path, url }]);
      else failed.add(targetKey('plan', id)); // signPlanPhotos ya lo registró
    }
  };

  await Promise.all([...texts, posts(), places(), raites(), plans()]);
  return { summaries, photos, failed };
};

// Anuncios de vivienda reportados: un admin también ve los ocultos. La descripción va completa,
// porque lo que se reporta suele estar ahí.
const fetchReportedListings = async (rows: ReportedRow[]) => {
  const ids = reportedIds(rows, 'housing_listing');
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
  const [{ summaries, photos, failed }, listings, reporters] = await Promise.all([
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
      targetSummary: listing?.summary ?? summaries.get(targetKey(r.target_type, r.target_id)),
      targetPhotos: photos.get(targetKey(r.target_type, r.target_id)),
      targetLoadFailed: failed.has(targetKey(r.target_type, r.target_id)) || undefined,
      listingHidden: listing?.hidden,
    };
  });
};

// Borra una respuesta del foro reportada (RLS: solo su autor o un admin); sus comentarios se van con ella.
export const deleteForumAnswer = async (answerId: string): Promise<void> => {
  const { error } = await supabase.from('forum_answers').delete().eq('id', answerId);
  if (error) throw error;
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
