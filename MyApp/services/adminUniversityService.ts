import { supabase } from './supabase/client';
import { mapServerContentError } from '../utils/contentFilter';
import type { CampusChoice, UniversityRequest } from '../utils/universityRequests';

// Panel de universidades. RLS y las funciones de la base rechazan a quien no es admin.

export interface UniversityDomain {
  domain: string;
  /** Personas que perderían la insignia y Raites si se retira. */
  verifiedCount: number;
}

export interface AdminUniversity {
  shortName: string;
  name: string;
  campuses: { id: string; campus: string; city: string; state: string }[];
  domains: UniversityDomain[];
}

type RequestRow = {
  id: string;
  name: string;
  campus: string;
  city: string;
  state: string;
  email_domain: string | null;
  created_at: string;
  profile: { campus_id: string | null } | null;
};

/** Solicitudes en revisión. No se lee el correo: para resolverlas basta el dominio. */
export const listUniversityRequests = async (): Promise<UniversityRequest[]> => {
  const { data, error } = await supabase
    .from('university_requests')
    .select('id, name, campus, city, state, email_domain, created_at, profile:profiles!university_requests_user_id_fkey(campus_id)')
    .eq('status', 'in_review')
    .order('created_at');
  if (error) throw error;
  return (data as unknown as RequestRow[]).map((r) => ({
    id: r.id,
    name: r.name,
    campus: r.campus,
    city: r.city,
    state: r.state,
    domain: r.email_domain || null,
    createdAt: r.created_at,
    hasCampus: !!r.profile?.campus_id,
  }));
};

type UniversityRow = {
  short_name: string;
  name: string;
  campuses: { id: string; campus: string; city: string; state: string; is_active: boolean }[];
};

export const listAdminUniversities = async (): Promise<AdminUniversity[]> => {
  const [universities, domains] = await Promise.all([
    supabase
      .from('universities')
      .select('short_name, name, campuses(id, campus, city, state, is_active)')
      .order('short_name'),
    supabase.rpc('admin_list_university_domains'),
  ]);
  if (universities.error) throw universities.error;
  if (domains.error) throw domains.error;
  return (universities.data as unknown as UniversityRow[]).map((u) => ({
    shortName: u.short_name,
    name: u.name,
    campuses: u.campuses
      .filter((c) => c.is_active)
      .map(({ id, campus, city, state }) => ({ id, campus, city, state }))
      .sort((a, b) => a.campus.localeCompare(b.campus, 'es')),
    domains: (domains.data ?? [])
      .filter((d) => d.university === u.short_name)
      .map((d) => ({ domain: d.domain, verifiedCount: d.verified_count })),
  }));
};

export type ApproveResult =
  | { status: 'ok'; university: string }
  | { status: 'short_name_taken' | 'name_taken'; university: string; name: string }
  | { status: 'domain_taken'; university: string }
  | { status: 'already_resolved' | 'invalid_text' | 'invalid_campus' | 'campus_required' | 'university_not_found' };

/** Con `name` crea la universidad; sin él, une las solicitudes a la que ya tiene esas siglas. */
export const approveUniversityRequest = async (input: {
  requestId: string;
  shortName: string;
  name?: string;
  campuses: CampusChoice[];
}): Promise<ApproveResult> => {
  const { data, error } = await supabase.rpc('approve_university_request', {
    p_request_id: input.requestId,
    p_short_name: input.shortName,
    ...(input.name === undefined ? {} : { p_name: input.name }),
    p_campuses: input.campuses.map((campus) => ({ ...campus })),
  });
  if (error) throw mapServerContentError(error);
  return data as unknown as ApproveResult;
};

export const rejectUniversityRequest = async (
  requestId: string,
  reason: string,
): Promise<'ok' | 'already_resolved' | 'invalid_reason'> => {
  const { data, error } = await supabase.rpc('reject_university_request', { p_request_id: requestId, p_reason: reason });
  if (error) throw error;
  return (data as unknown as { status: 'ok' | 'already_resolved' | 'invalid_reason' }).status;
};

export const addUniversityDomain = async (
  domain: string,
  university: string,
): Promise<{ status: 'ok' } | { status: 'personal' } | { status: 'taken'; university: string }> => {
  const { error } = await supabase.from('university_domains').insert({ domain, university });
  if (!error) return { status: 'ok' };
  if (error.hint === 'personal_domain') return { status: 'personal' };
  if (error.code !== '23505') throw error;
  const { data, error: ownerError } = await supabase
    .from('university_domains')
    .select('university')
    .eq('domain', domain)
    .maybeSingle();
  if (ownerError || !data) throw ownerError ?? error;
  // Ya es de esta universidad: pudo llegar en un intento anterior cuya respuesta se perdió.
  if (data.university === university) return { status: 'ok' };
  return { status: 'taken', university: data.university };
};

export const removeUniversityDomain = async (domain: string): Promise<void> => {
  const { error } = await supabase.from('university_domains').delete().eq('domain', domain);
  if (error) throw error;
};
