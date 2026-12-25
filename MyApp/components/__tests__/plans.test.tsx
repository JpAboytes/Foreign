import React from 'react';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert } from '../../utils/alerts';
import TestRenderer, { act } from 'react-test-renderer';

let mockLeave: { active: boolean; callback: (options: any) => void };
jest.mock('expo-router', () => ({
  usePreventRemove: (active: boolean, callback: any) => { mockLeave = { active, callback }; },
}));
jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 100 }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: {} }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-image', () => ({ Image: () => null }));
const mockPick = jest.fn<() => Promise<string | null>>();
jest.mock('../../services/imageService', () => ({ pickImageFromLibrary: () => mockPick() }));
jest.mock('expo-crypto', () => ({}));
jest.mock('../ui/SelectField', () => ({ __esModule: true, default: () => null }));
const mockDelete = jest.fn<(table: string, id: string) => Promise<{ error: null }>>();
jest.mock('../../services/supabase/client', () => ({
  supabase: { from: (table: string) => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
    delete: () => ({ eq: (_column: string, id: string) => mockDelete(table, id) }) }) },
}));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
const mockReports = jest.fn<() => any>();
jest.mock('../../hooks/useReportsQueue', () => ({ useReportsQueue: () => mockReports() }));
jest.mock('../../context/UserContext', () => ({ useUser: () => ({ user: { id: 'admin' } }) }));
jest.mock('../roomies/ReportedListingActions', () => ({ __esModule: true, default: () => null }));

import PlanForm from '../plans/PlanForm';
import SelectField from '../ui/SelectField';
import { PlanError, type Plan } from '../../services/planService';
import { PhotoUploadError } from '../../services/privatePhotoService';
import * as raiteDates from '../../utils/raiteDates';
import { zonedParts } from '../../utils/planDates';
import Reports from '../../app/(drawer)/(adminTabs)/reports';

type Props = React.ComponentProps<typeof PlanForm>;

let tree: TestRenderer.ReactTestRenderer;
const byId = (testID: string) => tree.root.findAll((node) => node.props.testID === testID)[0];
const press = (testID: string) => act(async () => { await byId(testID).props.onPress(); });
const write = (testID: string, text: string) => act(() => byId(testID).props.onChangeText(text));
const pick = (testID: string, value: string) =>
  act(() => tree.root.findAllByType(SelectField).find((node) => node.props.testID === testID)?.props.onChange(value));
const shown = () => JSON.stringify(tree.toJSON());

const render = (element: React.ReactElement) => act(() => { tree = TestRenderer.create(element); });
const renderForm = (props: Partial<Props> = {}) => {
  const onSave = jest.fn<Props['onSave']>().mockResolvedValue('p1');
  const onSaved = jest.fn<Props['onSaved']>();
  render(<PlanForm hasCampus onSave={onSave} onSaved={onSaved} {...props} />);
  return { onSave, onSaved };
};
const fill = async () => {
  write('plan-form-title', 'Tacos');
  write('plan-form-place', 'Centro');
  await press('plan-form-category-food');
  const { options } = tree.root.findAllByType(SelectField)[0].props;
  pick('plan-form-day', options[1].value);
};

const plan: Plan = {
  id: 'p1', organizer: { id: 'yo', name: 'Yo' }, campusId: 'c1', title: 'Tacos', category: 'food', place: 'Centro',
  startsAt: new Date(Date.now() + 86_400_123).toISOString(), startsTz: 'America/Tijuana', details: '', capacity: 5,
  attendeeCount: 4, visibility: 'campus', status: 'active', myStatus: 'going', people: [],
};

let alert: any;
beforeEach(() => {
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => {
  act(() => tree.unmount());
  jest.restoreAllMocks();
  mockDelete.mockReset();
});

describe('PlanForm', () => {
  it('dice todo lo que falta y no guarda', async () => {
    const { onSave } = renderForm();
    await press('plan-form-submit');
    expect(shown()).toContain('Faltan el título, la categoría y el lugar.');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('guarda, deja de pedir confirmación para salir y avisa con el id', async () => {
    const { onSave, onSaved } = renderForm();
    expect(mockLeave.active).toBe(false);
    await fill();
    expect(mockLeave.active).toBe(true);
    await press('plan-form-submit');
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Tacos', place: 'Centro', category: 'food', capacity: 8, visibility: 'campus' }),
    );
    expect(onSaved).toHaveBeenCalledWith('p1');
    expect(mockLeave.active).toBe(false);
  });

  it('si falla la red conserva lo escrito', async () => {
    const { onSaved } = renderForm({ onSave: jest.fn<Props['onSave']>().mockRejectedValue(new Error('sin red')) });
    await fill();
    await press('plan-form-submit');
    expect(shown()).toContain('Revisa tu conexión');
    expect(byId('plan-form-title').props.value).toBe('Tacos');
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('no da por guardado lo que quedó en espera de los consejos', async () => {
    let action: () => Promise<void> = async () => {};
    const { onSave, onSaved } = renderForm({ guard: async (next) => { action = next; } });
    await fill();
    await press('plan-form-submit');
    expect(onSave).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
    await act(async () => action());
    expect(onSaved).toHaveBeenCalledWith('p1');
  });

  it('pide confirmación para salir y solo sale si la persona quiere', () => {
    renderForm();
    write('plan-form-title', 'Tacos');
    const repeat = jest.fn();
    act(() => mockLeave.callback({ repeat }));
    expect(alert).toHaveBeenCalledWith('¿Salir sin publicar?', 'Se borrará lo que escribiste.', expect.anything(), { cancelable: true });
    expect(repeat).not.toHaveBeenCalled();
    act(() => alert.mock.calls[0][2][1].onPress());
    expect(repeat).toHaveBeenCalledTimes(1);
  });

  it('sin campus solo se puede publicar para amigos', async () => {
    const { onSave } = renderForm({ hasCampus: false });
    expect(byId('plan-form-visibility-campus')).toBeUndefined();
    await fill();
    await press('plan-form-submit');
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ visibility: 'friends' }));
  });

  it('al editar sin tocar la hora manda exactamente la misma, para no avisar de un cambio que no hubo', async () => {
    const { onSave } = renderForm({ plan });
    write('plan-form-details', 'Lleven efectivo');
    await press('plan-form-submit');
    expect(onSave.mock.calls[0][0].startsAt.toISOString()).toBe(plan.startsAt);
  });

  it('no deja el cupo por debajo de quienes ya van', async () => {
    const { onSave } = renderForm({ plan });
    await press('plan-form-less');
    await press('plan-form-less');
    await press('plan-form-submit');
    expect(shown()).toContain('Ya van 4. El cupo no puede ser menor.');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('pone el rechazo del servidor en su campo', async () => {
    renderForm({ onSave: jest.fn<Props['onSave']>().mockRejectedValue(new PlanError('too_far')) });
    await fill();
    await press('plan-form-submit');
    expect(byId('plan-form-start-error')).toBeDefined();
    expect(shown()).toContain('dentro de los próximos 14');
  });

  it('agrega una foto, y si no se sube se puede quitar y publicar', async () => {
    mockPick.mockResolvedValue('file://foto');
    const onSave = jest.fn<Props['onSave']>().mockRejectedValueOnce(new PhotoUploadError(['file://foto'])).mockResolvedValue('p1');
    const { onSaved } = renderForm({ onSave });
    await fill();
    await press('plan-form-photo-add');
    await press('plan-form-submit');
    expect(onSave.mock.calls[0][0].photo).toEqual({ uri: 'file://foto' });
    expect(shown()).toContain('No se subió la foto');

    await press('plan-form-photo-remove');
    expect(shown()).not.toContain('No se subió la foto');
    await press('plan-form-submit');
    expect(onSave.mock.calls[1][0].photo).toBeNull();
    expect(onSaved).toHaveBeenCalledWith('p1');
  });

  describe('con el teléfono en otra zona', () => {
    const mexicali = { city: 'Mexicali', state: 'Baja California' };
    const save = async (props: Partial<Props>, before?: () => Promise<void>) => {
      const { onSave } = renderForm(props);
      await fill();
      pick('plan-form-time', '17:00');
      await before?.();
      const note = byId('plan-form-zone')?.props.children;
      await press('plan-form-submit');
      const { startsAt, startsTz } = onSave.mock.calls[0][0];
      return { note, startsTz, time: zonedParts(startsAt, startsTz).time };
    };
    beforeEach(() => {
      jest.spyOn(raiteDates, 'deviceTimeZone').mockReturnValue('America/Denver');
    });

    it('un plan del campus va con la hora del campus', async () => {
      expect(await save({ campus: mexicali })).toEqual({
        note: 'Es la hora de Mexicali, no la de tu teléfono.', startsTz: 'America/Tijuana', time: '17:00',
      });
    });

    it('uno para amigos va con la del teléfono, y lo dice', async () => {
      const result = await save({ campus: mexicali }, () => press('plan-form-visibility-friends'));
      expect(result).toEqual({ note: 'Es la hora de tu teléfono.', startsTz: 'America/Denver', time: '17:00' });
    });

    it('con un campus sin zona conocida usa la del teléfono, y lo dice', async () => {
      expect(await save({})).toMatchObject({ note: 'Es la hora de tu teléfono.', startsTz: 'America/Denver' });
    });

    it('al editar conserva la zona del plan', async () => {
      const { onSave } = renderForm({ plan, campus: { city: 'Monterrey', state: 'Nuevo León' } });
      expect(byId('plan-form-zone').props.children).toBe('Es la hora del lugar del plan, no la de tu teléfono.');
      await press('plan-form-submit');
      expect(onSave.mock.calls[0][0].startsTz).toBe('America/Tijuana');
    });
  });

  it('volver a la misma visibilidad no cuenta como cambio', async () => {
    renderForm();
    await press('plan-form-visibility-friends');
    expect(mockLeave.active).toBe(true);
    await press('plan-form-visibility-campus');
    expect(mockLeave.active).toBe(false);
  });

  it('al elegir la hora el día ya no cambia solo con la visibilidad', async () => {
    // En Denver ya es casi medianoche y la sugerencia cae mañana; en Mexicali todavía cae hoy.
    jest.useFakeTimers({ now: new Date('2027-01-11T05:30:00Z') });
    try {
      jest.spyOn(raiteDates, 'deviceTimeZone').mockReturnValue('America/Denver');
      renderForm({ campus: { city: 'Mexicali', state: 'Baja California' } });
      expect(byId('plan-form-day').props.value).toBe('2027-01-10');
      pick('plan-form-time', '23:30');
      await press('plan-form-visibility-friends');
      expect(byId('plan-form-day').props.value).toBe('2027-01-10');
    } finally {
      jest.useRealTimers();
    }
  });

  it('en la misma zona no dice nada de la hora', () => {
    jest.spyOn(raiteDates, 'deviceTimeZone').mockReturnValue('America/Tijuana');
    renderForm({ campus: { city: 'Mexicali', state: 'Baja California' } });
    expect(byId('plan-form-zone')).toBeUndefined();
  });

  it('cancelar la galería no cambia nada', async () => {
    mockPick.mockResolvedValue(null);
    renderForm();
    await press('plan-form-photo-add');
    expect(byId('plan-form-photo-add')).toBeDefined();
    expect(mockLeave.active).toBe(false);
  });
});

describe('reportes de planes en el panel', () => {
  it.each([
    ['plan', 'plans', '¿Borrar este plan?'],
    ['plan_message', 'plan_messages', '¿Borrar este mensaje?'],
  ] as const)('%s: se borra tras confirmar y el reporte queda revisado', async (targetType, table, question) => {
    mockDelete.mockResolvedValue({ error: null });
    const resolve = jest.fn<(...a: any[]) => Promise<void>>().mockResolvedValue(undefined);
    mockReports.mockReturnValue({
      reports: [{ id: 'r1', reporterId: 'u', targetType, targetId: 't1', reason: 'Otro', status: 'open', createdAt: plan.startsAt, targetSummary: 'algo' }],
      loading: false, refreshing: false, error: null, reload: jest.fn(), refresh: jest.fn(), resolve,
    });
    render(<Reports />);
    await press(`report-delete-${targetType}-r1`);
    expect(alert).toHaveBeenCalledWith(question, expect.any(String), expect.anything());
    expect(mockDelete).not.toHaveBeenCalled();
    await act(async () => alert.mock.calls[0][2][1].onPress());
    expect(mockDelete).toHaveBeenCalledWith(table, 't1');
    expect(resolve).toHaveBeenCalledWith('r1', 'admin', 'reviewed');
  });
});
