// Desmonta al terminar cada prueba los árboles de react-test-renderer que sigan montados.
// Si un árbol sobrevive al archivo de prueba, sus timers (p. ej. el de VirtualizedList)
// se disparan después y Jest sale con código 1 («Cannot log after tests are done»).
const mockMountedTrees = [];

jest.mock('react-test-renderer', () => {
  const actual = jest.requireActual('react-test-renderer');
  const create = (...args) => {
    const tree = actual.create(...args);
    mockMountedTrees.push(tree);
    return tree;
  };
  return { ...actual, create };
});

afterEach(() => {
  if (mockMountedTrees.length === 0) return;
  const { act } = jest.requireActual('react-test-renderer');
  // Desmontar dos veces no hace nada, así que no estorba a las pruebas que ya desmontan.
  act(() => {
    mockMountedTrees.splice(0).forEach((tree) => tree.unmount());
  });
});
