export class DatabaseConflictError extends Error {
  constructor() {
    super('Data changed while processing the transaction.');
    this.name = 'DatabaseConflictError';
  }
}
