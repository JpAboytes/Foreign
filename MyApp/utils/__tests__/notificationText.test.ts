import { describe, it, expect } from '@jest/globals';
import { notificationText } from '../notificationText';

describe('notificationText', () => {
  it('nombra a una persona', () => {
    expect(notificationText({ type: 'post_like', fromUserName: 'Ana', count: 1 })).toEqual({
      name: 'Ana',
      action: 'ha dado like a tu publicación',
    });
  });

  it('cuenta a los demás, con o sin la lista de personas', () => {
    const expected = { name: 'Ana', action: 'y 2 más han respondido a tu pregunta' };
    const type = 'forum_question_comment';
    expect(notificationText({ type, senders: [{ name: 'Ana' }, { name: 'Luis' }, { name: 'Eva' }] })).toEqual(expected);
    expect(notificationText({ type, senders: [], fromUserName: 'Ana', count: 3 })).toEqual(expected);
  });

  it('dice cuántos mensajes hay sin leer', () => {
    expect(notificationText({ type: 'message', userName: 'Ana', unreadCount: 1 }).action).toBe('te ha enviado un mensaje');
    expect(notificationText({ type: 'message', userName: 'Ana', unreadCount: 4 }).action).toBe('te ha enviado 4 mensajes');
  });

  it('usa el texto de la base en los raites y cuenta a quienes pidieron lugar', () => {
    const contentText = 'Ana pidió un lugar en tu raite a Hermosillo';
    const type = 'raite_seat_requested';
    expect(notificationText({ type, contentText, senders: [{ name: 'Ana' }] })).toEqual({ action: contentText });
    expect(notificationText({ type, contentText, senders: [{ name: 'Ana' }, { name: 'Luis' }] })).toEqual({
      name: 'Ana',
      action: 'y 1 más pidieron lugar en tu raite',
    });
    expect(notificationText({ type: 'raite_trip_cancelled', contentText: 'Se canceló el raite' })).toEqual({
      action: 'Se canceló el raite',
    });
  });

  it('usa el texto de la base en los planes y cuenta a quienes se sumaron', () => {
    const contentText = 'Ana se sumó a tu plan Tacos';
    expect(notificationText({ type: 'plan_joined', contentText, senders: [{ name: 'Ana' }] })).toEqual({ action: contentText });
    expect(notificationText({ type: 'plan_joined', contentText, senders: [{ name: 'Ana' }, { name: 'Luis' }] })).toEqual({
      name: 'Ana',
      action: 'y 1 más se sumaron a tu plan',
    });
    expect(notificationText({ type: 'plan_updated', contentText: 'Cambió la hora de Tacos', senders: [{ name: 'Yo' }] })).toEqual({
      action: 'Cambió la hora de Tacos',
    });
  });

  it('no nombra a nadie en reportes ni en tipos desconocidos', () => {
    expect(notificationText({ type: 'report_created', fromUserName: 'Ana' })).toEqual({ action: 'Nuevo reporte por revisar' });
    expect(notificationText({ type: 'otra_cosa', fromUserName: 'Ana' })).toEqual({ action: 'Nueva notificación' });
  });
});
