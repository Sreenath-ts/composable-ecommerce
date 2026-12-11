// An error the HTTP layer turns into a status code. Anything else is a bug and becomes a 500.
export class OrderError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'OrderError';
  }
}
