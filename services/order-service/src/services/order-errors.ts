import { AppError } from '@composable/service-runtime';

// An error the HTTP layer turns into a status code. Anything else is a bug and becomes a 500.
export class OrderError extends AppError {
  constructor(status: number, message: string) {
    super(status, message);
  }
}
