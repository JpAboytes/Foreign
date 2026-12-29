import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { sharedMock as mock } from '../../test-utils/supabaseMock';

const mockRpc = jest.fn<(...a: any[]) => Promise<any>>();
jest.mock('../supabase/client', () => {
  const { client } = require('../../test-utils/supabaseMock').sharedMock;
  return { supabase: { ...client, rpc: (...a: any[]) => mockRpc(...a) } };
});
jest.mock('../analyticsService', () => ({ track: jest.fn() }));
jest.mock('../monitoring', () => ({ logError: jest.fn() }));

import { ObjectionableContentError } from '../../utils/contentFilter';
import { markPlanChatRead, sendPlanMessage, subscribeToPlanChat, subscribeToPlanChats, type PlanChat } from '../planChatService';

const plan = (status: string) => ({
  id: 'p1', organizer_id: 'org', campus_id: 'c1', title: 'Tacos', category: 'food', place: 'Centro',
  starts_at: '2027-01-11T04:00:00Z', starts_tz: 'America/Tijuana', details: '', capacity: 8, attendee_count: 2,
  visibility: 'campus', status: 'active', organizer: { name: 'Sofía O.', photo_url: null },
  attendees: [{ user_id: 'yo', status, joined_at: '2027-01-01T00:00:00Z', person: { name: 'Yo', photo_url: null } }],
});
const message = (id: string, minute: string) => ({
  id, sender_id: 'org', text: `Hola ${id}`, created_at: `2027-01-10T20:${minute}:00Z`,
  sender: { name: 'Sofía O.', photo_url: 'foto.jpg' },
});
const flush = () => new Promise<void>((resolve) => setImmediate(() => resolve()));

beforeEach(() => {
  mock.calls.length = 0;
  mock.channels.length = 0;
  mockRpc.mockReset();
});

describe('chat del plan', () => {
  it('entrega el plan y los mensajes en orden, y vuelve a leer cuando llega uno', async () => {
    mock.queue('plans', plan('going'));
    mock.queue('plan_messages', [message('2', '30'), message('1', '10')]);
    const seen: PlanChat[] = [];
    const stop = subscribeToPlanChat('p1', 'yo', 100, (chat) => seen.push(chat));
    await flush();
    expect(seen[0].plan?.title).toBe('Tacos');
    expect(seen[0].messages.map(({ id }) => id)).toEqual(['1', '2']);
    expect(seen[0].messages[0].sender).toEqual({ id: 'org', name: 'Sofía O.', photo: 'foto.jpg' });
    expect(mock.channels[0].filter).toMatchObject({ table: 'plan_messages', filter: 'plan_id=eq.p1' });

    mock.queue('plans', plan('removed'));
    mock.queue('plan_messages', [message('3', '40')]);
    mock.channels[0].handler?.();
    await flush();
    // Ya no va: aunque la base entregara algo (a un admin, lo reportado), aquí no se muestra.
    expect(seen[1]).toMatchObject({ plan: { myStatus: 'removed' }, messages: [] });
    stop();
  });

  it('manda solo el plan y el texto, sin espacios de más', async () => {
    await sendPlanMessage('p1', '   ');
    expect(mock.calls).toHaveLength(0);
    await sendPlanMessage('p1', '  Voy  ');
    expect(mock.calls[0]).toMatchObject({ table: 'plan_messages', ops: [['insert', [{ plan_id: 'p1', text: 'Voy' }]]] });
  });

  it('con id: si ese mensaje ya había llegado lo da por enviado', async () => {
    mock.queue('plan_messages', null, { code: '23505' });
    await expect(sendPlanMessage('p1', 'Voy', 'm1')).resolves.toBeUndefined();
    expect(mock.calls[0].ops[0]).toEqual(['insert', [{ id: 'm1', plan_id: 'p1', text: 'Voy' }]]);
    mock.queue('plan_messages', null, { code: '42501' });
    await expect(sendPlanMessage('p1', 'Voy', 'm1')).rejects.toMatchObject({ code: '42501' });
  });

  it('distingue el filtro de contenido de otros rechazos', async () => {
    mock.queue('plan_messages', null, { code: 'P0001', hint: 'objectionable_content', message: 'x' });
    await expect(sendPlanMessage('p1', 'algo')).rejects.toBeInstanceOf(ObjectionableContentError);
    mock.queue('plan_messages', null, { code: '42501' });
    await expect(sendPlanMessage('p1', 'algo')).rejects.toMatchObject({ code: '42501' });
  });
});

it('lista los chats de mis planes, también los que nadie ha estrenado', async () => {
  const base = { category: 'food', starts_at: '2027-01-11T04:00:00Z' };
  mockRpc.mockResolvedValue({
    data: [
      { ...base, plan_id: 'p1', title: 'Tacos', unread: 3, last_text: 'Va', last_sender_id: 'org', last_sender_name: 'Sofía O.', last_at: '2027-01-10T20:00:00Z' },
      { ...base, plan_id: 'p2', title: 'Cine', unread: 0, last_text: null, last_sender_id: null, last_sender_name: null, last_at: null },
    ],
    error: null,
  });
  const onChats = jest.fn();
  const stop = subscribeToPlanChats(onChats);
  await flush();
  expect(onChats).toHaveBeenCalledWith([
    { planId: 'p1', title: 'Tacos', category: 'food', unread: 3, last: { text: 'Va', senderId: 'org', senderName: 'Sofía O.', timestamp: Date.parse('2027-01-10T20:00:00Z') } },
    { planId: 'p2', title: 'Cine', category: 'food', unread: 0, last: null },
  ]);
  stop();
});

it('la lista espera a que termine de marcarse lo que acaba de leer', async () => {
  let finish: (value: { error: null }) => void = () => {};
  mockRpc.mockImplementation((name) =>
    name === 'mark_plan_chat_read'
      ? new Promise((resolve) => { finish = resolve; })
      : Promise.resolve({ data: [], error: null }));
  const marking = markPlanChatRead('p1');
  const stop = subscribeToPlanChats(jest.fn());
  await flush();
  expect(mockRpc).toHaveBeenCalledTimes(1);
  finish({ error: null });
  await marking;
  await flush();
  expect(mockRpc).toHaveBeenLastCalledWith('my_plan_chats');
  stop();
});

it('si marcar como leído se cuelga, la lista carga de todos modos', async () => {
  jest.useFakeTimers();
  mockRpc.mockImplementation((name) =>
    name === 'mark_plan_chat_read' ? new Promise(() => {}) : Promise.resolve({ data: [], error: null }));
  void markPlanChatRead('p1');
  const onChats = jest.fn();
  const stop = subscribeToPlanChats(onChats);
  await jest.advanceTimersByTimeAsync(3000);
  expect(onChats).toHaveBeenCalledWith([]);
  stop();
  jest.useRealTimers();
});
