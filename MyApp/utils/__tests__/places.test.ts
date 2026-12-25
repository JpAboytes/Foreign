import { boundingBox, distanceKm } from '../geo';
import { PlaceFilter, distanceLabel, filterPlaces, placeCategory, ratingLabel } from '../places';

const cetys = { latitude: 32.65, longitude: -115.41 };
const tijuana = { latitude: 32.5, longitude: -116.93 };

const place = (id: string, extra: object = {}): any => ({
  id, createdBy: 'x', geoPoint: cetys, type: ['restaurant'], rating: [], author: { name: 'X', university: 'UABC' }, ...extra,
});

describe('distancia', () => {
  it('Mexicali y Tijuana están a unos 143 km', () => {
    expect(distanceKm(cetys, tijuana)).toBeCloseTo(143, -1);
  });
  it.each([[0.004, 'A 10 m'], [0.6, 'A 600 m'], [0.996, 'A 1.0 km'], [2.34, 'A 2.3 km'], [143.4, 'A 143 km']])(
    '%s km se lee «%s»',
    (km, label) => expect(distanceLabel(km)).toBe(label)
  );
  it('el rectángulo contiene los puntos a 30 km', () => {
    const box = boundingBox(cetys, 30);
    expect(distanceKm(cetys, { ...cetys, latitude: box.maxLatitude })).toBeGreaterThan(29.9);
    expect(distanceKm(cetys, { ...cetys, longitude: box.maxLongitude })).toBeGreaterThan(29.9);
  });
});

describe('filterPlaces', () => {
  const places = [
    place('cerca'),
    place('lejos', { geoPoint: tijuana }),
    place('mio-lejos', { createdBy: 'me', geoPoint: tijuana }),
    place('amigo-lejos', { createdBy: 'f1', geoPoint: tijuana }),
    place('mi-uni', { type: ['housing'], author: { name: 'Y', university: 'cetys' } }),
  ];
  const ids = (extra: Partial<PlaceFilter>) =>
    filterPlaces(places, {
      scope: 'community', category: null, userId: 'me', friendIds: ['f1'], university: 'CETYS', center: cetys, ...extra,
    }).map((item) => item.id);

  it('comunidad: a 30 km del centro, más los propios', () => {
    expect(ids({})).toEqual(['cerca', 'mio-lejos', 'mi-uni']);
  });
  it('sin centro muestra todos', () => {
    expect(ids({ center: null })).toHaveLength(5);
  });
  it('mi uni: solo autores de la misma universidad', () => {
    expect(ids({ scope: 'university' })).toEqual(['mio-lejos', 'mi-uni']);
    expect(ids({ scope: 'university', university: undefined })).toEqual(['mio-lejos']);
  });
  it('amigos: sin importar la distancia', () => {
    expect(ids({ scope: 'friends' })).toEqual(['mio-lejos', 'amigo-lejos']);
  });
  it('categoría', () => {
    expect(ids({ category: 'housing' })).toEqual(['mi-uni']);
  });
});

describe('categoría y calificación', () => {
  it('los «favoritos» de antes cuentan como «Otro»', () => {
    expect(placeCategory(['favoritos']).id).toBe('other');
    expect(placeCategory(['housing']).label).toBe('Vivienda');
  });
  it('promedia todas las calificaciones', () => {
    expect(ratingLabel([{ stars: 5 }, { stars: 4 }, { stars: 4 }])).toBe('4.3 (3)');
    expect(ratingLabel([])).toBeNull();
  });
});
