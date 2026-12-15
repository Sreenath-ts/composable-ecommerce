// A failed script load rejects the import; tagging it lets the boundary say "check your connection"
// instead of showing a render error.
export class RemoteLoadError extends Error {
  readonly remote: string;

  constructor(remote: string, cause: unknown) {
    super(`Remote "${remote}" could not be loaded`, { cause });
    this.name = 'RemoteLoadError';
    this.remote = remote;
  }
}

export function guardRemoteLoad<T>(remote: string, importer: () => Promise<T>): () => Promise<T> {
  return () =>
    importer().catch((cause: unknown) => {
      throw new RemoteLoadError(remote, cause);
    });
}

export interface RemoteFailureCopy {
  title: string;
  message: string;
}

export function remoteFailureCopy(name: string, error: unknown): RemoteFailureCopy {
  if (error instanceof RemoteLoadError) {
    return {
      title: `${name} is unavailable`,
      message: 'Check your connection, then try again.',
    };
  }
  return {
    title: `${name} hit a problem`,
    message: 'Try again. If it keeps happening, reload the page.',
  };
}
