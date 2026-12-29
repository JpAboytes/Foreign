import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import { Alert } from '../../utils/alerts';
import TestRenderer, { act } from 'react-test-renderer';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), canGoBack: () => true };
let mockPrevent: { active: boolean; callback: (event: { repeat: () => void }) => void } | null = null;
jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return {
    useRouter: () => mockRouter,
    useLocalSearchParams: () => ({ listingId: mockListingId, campusId: 'c1' }),
    useFocusEffect: (callback: () => void) => useEffect(callback, [callback]),
    usePreventRemove: (active: boolean, callback: any) => {
      mockPrevent = { active, callback };
    },
  };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../ui/Skeleton', () => ({ __esModule: true, default: () => null, SkeletonGroup: () => null }));
jest.mock('../ui/SelectField', () => () => null);
jest.mock('../ui/DateField', () => () => null);
const mockQueue = jest.fn<() => any>();
jest.mock('../../hooks/useReportsQueue', () => ({ useReportsQueue: () => mockQueue() }));
jest.mock('../../services/raiteTripService', () => ({ deleteRaite: jest.fn() }));
jest.mock('../../services/adminService', () => ({ deleteAdminItem: jest.fn() }));
jest.mock('../../services/commentService', () => ({ deleteComment: jest.fn() }));
jest.mock('../../services/planService', () => ({ deletePlan: jest.fn(), deletePlanMessage: jest.fn() }));
let mockUserId = 'yo';
jest.mock('../../context/UserContext', () => ({
  useUser: () => ({ user: { id: mockUserId }, userProfile: { isAdmin: false } }),
}));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../../services/moderationService', () => ({ REPORT_REASONS: ['Otro'], reportContent: jest.fn(), blockUser: jest.fn() }));
jest.mock('../../services/campusService', () => ({ campusLabel: () => 'CETYS, Tijuana' }));
const mockPick = jest.fn<(...a: any[]) => Promise<string | null>>();
jest.mock('../../services/imageService', () => ({ pickImageFromLibrary: (...a: any[]) => mockPick(...a) }));
const mockHasConfirmed = jest.fn<(...a: any[]) => Promise<boolean>>();
const mockConfirm = jest.fn<() => Promise<void>>();
jest.mock('../../services/adultConfirmationService', () => ({
  hasConfirmedAdult: (...a: any[]) => mockHasConfirmed(...a),
  confirmAdult: () => mockConfirm(),
}));
const mockHabits = jest.fn<(...a: any[]) => Promise<any>>();
const mockSaveHabits = jest.fn<(...a: any[]) => Promise<void>>();
jest.mock('../../services/roomieProfileService', () => ({
  getMyHabits: (...a: any[]) => mockHabits(...a),
  saveMyHabits: (...a: any[]) => mockSaveHabits(...a),
  deleteMyHabits: jest.fn(),
}));
const mockGetListing = jest.fn<(...a: any[]) => Promise<any>>();
const mockMatches = jest.fn<(...a: any[]) => Promise<Map<string, any>>>();
const mockSetHidden = jest.fn<(...a: any[]) => Promise<void>>();
const mockContact = jest.fn();
const mockCreate = jest.fn<(...a: any[]) => Promise<string>>();
const mockUpdate = jest.fn<(...a: any[]) => Promise<void>>();
let mockIds = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `a${++mockIds}` }));
let mockListingId: string | undefined = 'l1';
jest.mock('../../hooks/useCampuses', () => ({
  useCampuses: () => ({ campuses: [], loading: false, error: null, reload: jest.fn() }),
}));
jest.mock('../../services/housingService', () => {
  class HousingRuleError extends Error {
    rule: string;
    constructor(ruleName: string, message: string) {
      super(message);
      this.rule = ruleName;
    }
  }
  class PhotoUploadError extends Error {
    failedUris: string[];
    constructor(uris: string[]) {
      super('No se subió una foto.');
      this.failedUris = uris;
    }
  }
  return {
    HousingRuleError,
    PhotoUploadError,
    getListing: (...a: any[]) => mockGetListing(...a),
    getRoommateMatches: (...a: any[]) => mockMatches(...a),
    setListingHidden: (...a: any[]) => mockSetHidden(...a),
    deleteListing: jest.fn(),
    createListing: (...a: any[]) => mockCreate(...a),
    updateListing: (...a: any[]) => mockUpdate(...a),
    trackListingContact: () => mockContact(),
  };
});

import PublishRoomieScreen from '../../app/extra/publishRoomie';
import RoomieDetailScreen from '../../app/extra/roomieDetail';
import RoomieHabitsScreen from '../../app/extra/roomieHabits';
import ReportesModeracion from '../../app/(drawer)/(adminTabs)/reports';
import { HousingRuleError, PhotoUploadError, type ListingInput } from '../../services/housingService';
import ListingForm from '../roomies/ListingForm';
import ReportedListingActions from '../roomies/ReportedListingActions';
import DateField from '../ui/DateField';

let tree: TestRenderer.ReactTestRenderer;
const render = (element: React.ReactElement) => act(async () => { tree = TestRenderer.create(element); });
const find = (testID: string) => tree.root.findAllByProps({ testID })[0];
const press = (testID: string) => act(async () => { await find(testID)!.props.onPress(); });
const type = (testID: string, text: string) => act(async () => { find(testID)!.props.onChangeText(text); });
const text = () => JSON.stringify(tree.toJSON());

const listing = {
  id: 'l1', ownerId: 'mariana', owner: { id: 'mariana', name: 'Mariana Ruiz', campusLabel: 'CETYS Tijuana', originState: 'Sonora' },
  kind: 'room', campusId: 'c1', campusLabel: 'CETYS Tijuana', zone: 'Otay', priceMxn: 4500, availableFrom: '2027-01-10',
  minStayMonths: 6, services: ['water', 'internet'], furnished: true, livingPreference: null, description: 'Tranquilo',
  photos: [], status: 'active', expiresAt: new Date(Date.now() + 86400000).toISOString(), isHidden: false, createdAt: '',
};
const match = { level: 'medium', matches: ['schedule', 'smoking'], similar: ['noise'], clashes: ['pets'] };

beforeEach(() => {
  jest.clearAllMocks();
  mockUserId = 'yo';
  mockListingId = 'l1';
  mockIds = 0;
  mockPrevent = null;
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockHasConfirmed.mockResolvedValue(true);
  mockConfirm.mockResolvedValue(undefined);
  mockHabits.mockResolvedValue({});
  mockMatches.mockResolvedValue(new Map([['l1', match]]));
  mockGetListing.mockResolvedValue(listing);
  mockSetHidden.mockResolvedValue(undefined);
});

describe('formulario de publicación', () => {
  const onSubmit = jest.fn<(input: ListingInput) => Promise<void>>();
  const onSaved = jest.fn();
  const mount = () => {
    onSubmit.mockReset().mockResolvedValue(undefined);
    return render(
      <ListingForm initialKind="room" initialCampusId="c1" campuses={[]} onSubmit={onSubmit} onSaved={onSaved} onOpenMine={jest.fn()} />
    );
  };
  const fill = async () => {
    await type('listing-zone', 'Otay');
    await type('listing-price', '$4,500');
    await act(async () => { tree.root.findByType(DateField as any).props.onChange('2027-01-10'); });
  };

  it('sin zona, precio o fecha no publica y dice qué falta', async () => {
    await mount();
    await press('listing-submit');
    expect(onSubmit).not.toHaveBeenCalled();
    expect(text()).toContain('Falta o hay que corregir: zona, precio y fecha.');
  });

  it('publica y sale sin pedir confirmación', async () => {
    await mount();
    await fill();
    expect(mockPrevent!.active).toBe(true);
    await press('listing-submit');
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ zone: 'Otay', priceMxn: 4500, availableFrom: '2027-01-10' }));
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(mockPrevent!.active).toBe(false);
  });

  it('con cambios sin guardar pregunta antes de salir', async () => {
    await mount();
    expect(mockPrevent!.active).toBe(false);
    await type('listing-zone', 'Otay');
    const repeat = jest.fn();
    act(() => mockPrevent!.callback({ repeat }));
    expect(repeat).not.toHaveBeenCalled();
    const [, , buttons] = (Alert.alert as jest.Mock).mock.calls[0] as any;
    await act(async () => buttons[1].onPress());
    expect(repeat).toHaveBeenCalledTimes(1);
  });

  it('al cambiar a «Busco cuarto» no manda fotos, servicios ni estancia', async () => {
    mockPick.mockResolvedValue('file://1');
    await mount();
    await fill();
    await press('photo-add');
    await press('listing-includes-water');
    await press('listing-includes-furnished');
    await press('listing-kind-seeking');
    await press('listing-submit');
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'seeking', photos: [], services: [], furnished: false, minStayMonths: null })
    );
  });

  it('si falla una foto conserva lo escrito y deja quitarla', async () => {
    mockPick.mockResolvedValue('file://1');
    await mount();
    await fill();
    await press('photo-add');
    onSubmit.mockRejectedValueOnce(new PhotoUploadError(['file://1']));
    await press('listing-submit');
    expect(find('listing-zone')!.props.value).toBe('Otay');
    expect(text()).toContain('Lo que escribiste sigue aquí.');
    await press('listing-remove-failed');
    await press('listing-submit');
    expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ photos: [] }));
    expect(onSaved).toHaveBeenCalled();
  });

  it('con 3 activas muestra el motivo de la base y lleva a mis anuncios', async () => {
    await mount();
    await fill();
    onSubmit.mockRejectedValueOnce(new HousingRuleError('listing_limit', 'Ya tienes 3 publicaciones activas.'));
    await press('listing-submit');
    expect(text()).toContain('Ya tienes 3 publicaciones activas.');
    expect(text()).toContain('Ver mis anuncios');
    expect(onSaved).not.toHaveBeenCalled();
  });
});

describe('publicar un anuncio', () => {
  const fill = async () => {
    await type('listing-zone', 'Otay');
    await type('listing-price', '4500');
    await act(async () => { tree.root.findByType(DateField as any).props.onChange('2027-01-10'); });
  };
  const sent = () => mockCreate.mock.calls.map(([, input, id]) => [input.zone, id]);

  it('reintentar lo mismo reusa el id; si algo cambió usa otro, y tras publicar se limpia', async () => {
    mockListingId = undefined;
    mockCreate.mockReset().mockRejectedValue(new Error('sin red'));
    await render(<PublishRoomieScreen />);
    await fill();
    await press('listing-submit');
    await press('listing-submit');
    await type('listing-zone', 'Centro');
    await press('listing-submit');
    mockCreate.mockResolvedValue('a2');
    await press('listing-submit');
    expect(sent()).toEqual([['Otay', 'a1'], ['Otay', 'a1'], ['Centro', 'a2'], ['Centro', 'a2']]);
    // La pantalla sale al publicar; si siguiera abierta, lo siguiente ya no es un reintento.
    await press('listing-submit');
    expect(sent().at(-1)).toEqual(['Centro', 'a3']);
  });

  it('editar no manda un id nuevo', async () => {
    mockUserId = 'mariana';
    mockUpdate.mockReset().mockResolvedValue(undefined);
    await render(<PublishRoomieScreen />);
    await press('listing-submit');
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockCreate).not.toHaveBeenCalled();
  });
});

describe('detalle de un anuncio', () => {
  it('muestra compatibilidad y aviso de seguridad', async () => {
    await render(<RoomieDetailScreen />);
    for (const part of ['Compatibilidad media', 'Horario y fumar', 'Ruido', 'Mascotas', 'Foreign no verifica los anuncios', '$4,500 al mes']) {
      expect(text()).toContain(part);
    }
  });

  it('sin mis hábitos invita a contestar; si falta el otro no dice nada', async () => {
    mockHabits.mockResolvedValue(null);
    await render(<RoomieDetailScreen />);
    expect(find('roomie-match')).toBeUndefined();
    expect(find('roomie-habits-invite')).toBeDefined();

    mockHabits.mockResolvedValue({});
    mockMatches.mockResolvedValue(new Map());
    await render(<RoomieDetailScreen />);
    expect(find('roomie-match')).toBeUndefined();
    expect(find('roomie-habits-invite')).toBeUndefined();
  });

  it('escribir pide 18+ una vez y abre el chat con el borrador', async () => {
    mockHasConfirmed.mockResolvedValue(false);
    await render(<RoomieDetailScreen />);
    await press('roomie-contact');
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(find('adult-confirm')!.props.disabled).toBe(true);
    await press('adult-check');
    await press('adult-confirm');
    expect(mockConfirm).toHaveBeenCalledTimes(1);
    expect(mockContact).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/extra/chat',
      params: { friendId: 'mariana', friendName: 'Mariana Ruiz', draft: 'Hola, vi tu publicación en Otay. ¿Sigue disponible?' },
    });
  });

  it('si no se guarda la confirmación, no abre el chat', async () => {
    mockHasConfirmed.mockResolvedValue(false);
    mockConfirm.mockRejectedValue(new Error('red'));
    await render(<RoomieDetailScreen />);
    await press('roomie-contact');
    // La hoja de la prueba anterior acaba de cerrarse: en iPhone esta espera a que termine de bajar.
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 650)));
    await press('adult-check');
    await press('adult-confirm');
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(text()).toContain('No pudimos guardarlo');
  });

  it.each([
    ['ya no existe', null],
    ['está ocupado', { ...listing, status: 'taken' }],
    ['venció', { ...listing, expiresAt: '2020-01-01T00:00:00Z' }],
  ])('si %s, dice que ya no está disponible', async (_reason, value) => {
    mockGetListing.mockResolvedValue(value);
    await render(<RoomieDetailScreen />);
    expect(find('roomie-unavailable')).toBeDefined();
    expect(find('roomie-contact')).toBeUndefined();
  });

  it('el dueño lo ve aunque esté pausado, sin escribirse ni reportarse', async () => {
    mockUserId = 'mariana';
    mockGetListing.mockResolvedValue({ ...listing, status: 'paused' });
    await render(<RoomieDetailScreen />);
    expect(text()).toContain('Pausada');
    expect(find('roomie-manage')).toBeDefined();
    expect(find('roomie-contact')).toBeUndefined();
    expect(find('roomie-report')).toBeUndefined();
  });
});

describe('anuncio reportado (admin)', () => {
  it.each([
    [true, 'report-listing-restore', false],
    [false, 'report-listing-hide', true],
  ])('oculto=%s: el botón %s cambia el estado y vuelve a leer', async (hidden, button, next) => {
    const onChanged = jest.fn();
    await render(<ReportedListingActions listingId="l1" hidden={hidden} onChanged={onChanged} onDeleted={() => {}} />);
    await press(button);
    expect(mockSetHidden).toHaveBeenCalledWith('l1', next);
    expect(onChanged).toHaveBeenCalledTimes(1);
  });
});

describe('reportes de anuncios', () => {
  const queue = (listingHidden: boolean) => ({
    reports: [{ id: 'r1', targetType: 'housing_listing', targetId: 'l1', reason: 'Otro', createdAt: '2026-12-24', listingHidden }],
    loading: false, refreshing: false, error: null, reload: jest.fn(), refresh: jest.fn(), resolve: jest.fn(),
  });
  // La lista guarda elementos de React en sus props y no se puede pasar a JSON.
  const shows = (label: string) => tree.root.findAll((node) => node.props.children === label).length > 0;
  it('el reporte de un anuncio oculto solo se cierra restaurándolo o borrándolo', async () => {
    mockQueue.mockReturnValue(queue(true));
    await render(<ReportesModeracion />);
    expect(find('report-listing-restore')).toBeDefined();
    expect(shows('Revisado')).toBe(false);
    expect(shows('Descartar')).toBe(false);
  });
  it('uno visible se puede marcar como revisado', async () => {
    mockQueue.mockReturnValue(queue(false));
    await render(<ReportesModeracion />);
    expect(shows('Revisado')).toBe(true);
  });
});

describe('mis hábitos', () => {
  const answers = { schedule: 0, cleanliness: 0, guests: 0, noise: 0, smoking: 0, pets: 0 };
  it('no deja salir mientras guarda y al terminar regresa una vez', async () => {
    mockHabits.mockResolvedValue(answers);
    let finish = () => {};
    mockSaveHabits.mockReturnValue(new Promise<void>((resolve) => { finish = resolve; }));
    await render(<RoomieHabitsScreen />);
    await press('habits-save');
    expect(mockPrevent!.active).toBe(true);
    expect(mockRouter.back).not.toHaveBeenCalled();
    await act(async () => finish());
    expect(mockPrevent!.active).toBe(false);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });
  it('si falla se queda y lo dice', async () => {
    mockHabits.mockResolvedValue(answers);
    mockSaveHabits.mockRejectedValue(new Error('red'));
    await render(<RoomieHabitsScreen />);
    await press('habits-save');
    expect(mockPrevent!.active).toBe(false);
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(text()).toContain('No pudimos guardar tus respuestas');
  });
});

describe('confirmación de 18+ con red lenta', () => {
  it('si ya salió de la pantalla no abre el chat', async () => {
    let answer = (_: boolean) => {};
    mockHasConfirmed.mockReturnValue(new Promise<boolean>((resolve) => { answer = resolve; }));
    await render(<RoomieDetailScreen />);
    await act(async () => { find('roomie-contact')!.props.onPress(); });
    await act(async () => tree.unmount());
    await act(async () => answer(true));
    expect(mockRouter.push).not.toHaveBeenCalled();
  });
});
