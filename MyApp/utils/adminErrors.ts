/** El servidor no permite eliminar esa cuenta; `message` trae el motivo para mostrarlo. */
export class DeleteNotAllowedError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = 'DeleteNotAllowedError';
  }
}
