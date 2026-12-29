import * as Crypto from 'expo-crypto';
import { track } from './analyticsService';
import { liveQuery } from './liveQuery';
import { getPlan, toPerson, type PersonRow, type Plan, type PlanCategory, type PlanPerson } from './planService';
import { supabase } from './supabase/client';
import { assertCleanContent, mapServerContentError } from '../utils/contentFilter';
import { isAlreadySaved } from '../utils/dbError';

export interface PlanMessage {
  id: string;
  sender: PlanPerson;
  text: string;
  timestamp: number;
}

export interface PlanChat {
  /** null si el plan ya no existe o no me toca verlo. */
  plan: Plan | null;
  /** En orden cronológico; vacío si no voy al plan. */
  messages: PlanMessage[];
}

/** Un plan activo en la lista de Mensajes. */
export interface PlanChatSummary {
  planId: string;
  title: string;
  category: PlanCategory;
  unread: number;
  /** null si nadie ha escrito. */
  last: { text: string; senderId: string; senderName: string; timestamp: number } | null;
}

export const MAX_MESSAGE = 2000;
export const MESSAGES_PAGE = 100;

type MessageRow = { id: string; sender_id: string; text: string; created_at: string; sender: PersonRow };

const fetchMessages = async (planId: string, limit: number): Promise<PlanMessage[]> => {
  const { data, error } = await supabase
    .from('plan_messages')
    .select('id, sender_id, text, created_at, sender:profiles!plan_messages_sender_id_fkey(name, photo_url)')
    .eq('plan_id', planId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data as unknown as MessageRow[])
    .map((row) => ({
      id: row.id,
      sender: toPerson(row.sender_id, row.sender),
      text: row.text,
      timestamp: Date.parse(row.created_at),
    }))
    .reverse();
};

// El plan se vuelve a leer con cada mensaje: así se sabe si todavía voy, si cambió la hora o si se canceló.
const fetchPlanChat = async (planId: string, userId: string, limit: number): Promise<PlanChat> => {
  const [plan, messages] = await Promise.all([getPlan(planId, userId, { withPhoto: false }), fetchMessages(planId, limit)]);
  // Un admin puede leer mensajes reportados de un plan al que no va: eso se ve en Reportes, no aquí.
  return { plan, messages: plan?.myStatus === 'going' ? messages : [] };
};

// Trae los `limit` mensajes más recientes.
export const subscribeToPlanChat = (
  planId: string,
  userId: string,
  limit: number,
  callback: (chat: PlanChat) => void,
  onError?: (error: unknown) => void
): (() => void) =>
  liveQuery(
    'chat del plan',
    () => fetchPlanChat(planId, userId, limit),
    callback,
    `plan_id=eq.${planId}`,
    onError,
    'plan_messages'
  );

// Lecturas que aún no confirma la base. La lista las espera: si no, saldrían como no leídos los que acaba de ver.
let markingRead: Promise<unknown> = Promise.resolve();
const MARKING_WAIT_MS = 3000;

const fetchPlanChats = async (): Promise<PlanChatSummary[]> => {
  // Con tope: una petición colgada no debe dejar la lista cargando.
  await Promise.race([markingRead, new Promise((resolve) => setTimeout(resolve, MARKING_WAIT_MS))]);
  const { data, error } = await supabase.rpc('my_plan_chats');
  if (error) throw error;
  return data.map((row) => ({
    planId: row.plan_id,
    title: row.title,
    category: row.category as PlanCategory,
    unread: row.unread,
    // Los tipos generados no dicen que estos campos vienen en null cuando nadie ha escrito.
    last: (row.last_at as string | null)
      ? {
          text: row.last_text,
          senderId: row.last_sender_id,
          senderName: row.last_sender_name || 'Usuario',
          timestamp: Date.parse(row.last_at),
        }
      : null,
  }));
};

// Chats de mis planes activos, primero los de actividad más reciente.
export const subscribeToPlanChats = (
  callback: (chats: PlanChatSummary[]) => void,
  onError?: (error: unknown) => void
): (() => void) => liveQuery('chats de planes', fetchPlanChats, callback, undefined, onError, 'plan_messages');

export const newPlanMessageId = (): string => Crypto.randomUUID();

// La base rechaza con 42501 a quien ya no va y lo que llega después del cierre.
// Con `id` se puede reintentar sin duplicarlo: si se cortó la red, el mensaje pudo llegar aunque la respuesta no.
export const sendPlanMessage = async (planId: string, text: string, id?: string): Promise<void> => {
  const trimmed = text.trim();
  if (!trimmed) return;
  assertCleanContent(trimmed);
  const { error } = await supabase
    .from('plan_messages')
    .insert({ ...(id ? { id } : {}), plan_id: planId, text: trimmed });
  if (error && !(id && isAlreadySaved(error))) throw mapServerContentError(error);
  void track('message_sent');
};

// También marca como leído su aviso.
export const markPlanChatRead = (planId: string): Promise<void> => {
  const mark = async () => {
    const { error } = await supabase.rpc('mark_plan_chat_read', { p_plan_id: planId });
    if (error) throw error;
  };
  const running = mark();
  markingRead = Promise.allSettled([markingRead, running]);
  return running;
};
