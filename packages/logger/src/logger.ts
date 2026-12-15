import winston from 'winston';
import { redactFormat } from './redact.js';

export type LogLevel = 'error' | 'warn' | 'info' | 'debug';
export type Logger = winston.Logger;

export interface LoggerOptions {
  service: string;
  level: LogLevel;
  // Tests use a silent logger so their output stays readable.
  silent?: boolean;
}

// One JSON object per line on every environment, so the same tooling reads dev and prod logs.
export function createLogger({ service, level, silent = false }: LoggerOptions): Logger {
  return winston.createLogger({
    level,
    silent,
    defaultMeta: { service },
    format: winston.format.combine(
      winston.format.timestamp(),
      redactFormat(),
      winston.format.json(),
    ),
    transports: [new winston.transports.Console({ stderrLevels: ['error'] })],
  });
}

// Deep modules (workers, consumers, jobs) log through this so they need no logger argument.
// Entry points call setActiveLogger once at startup; until then output is silent.
let activeLogger: Logger | undefined;

export function setActiveLogger(logger: Logger): void {
  activeLogger = logger;
}

export function getLogger(): Logger {
  activeLogger ??= createLogger({ service: 'unconfigured', level: 'error', silent: true });
  return activeLogger;
}
