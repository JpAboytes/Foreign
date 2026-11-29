// Sentry se distribuye como ESM: los servicios que reportan errores no deben cargarlo en las pruebas.
// monitoring.test.ts define su propio mock, que tiene prioridad.
jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  captureException: jest.fn(),
  wrap: (component) => component,
}));
