// The subset of the Network Information API that the policy reads. Browsers without it leave it undefined.
export interface NetworkHints {
  saveData?: boolean;
  effectiveType?: string;
}

export interface PrefetchPermission {
  hover: boolean;
  idle: boolean;
}

const SLOW_CONNECTION_TYPES: readonly string[] = ['slow-2g', '2g'];

// Without connection hints we cannot tell a slow link from a fast one, so only the cheap,
// user-initiated hover prefetch is allowed. Idle prefetch spends bandwidth nobody asked for.
export function prefetchPermission(connection: NetworkHints | undefined): PrefetchPermission {
  if (connection === undefined) {
    return { hover: true, idle: false };
  }
  const constrained =
    connection.saveData === true || SLOW_CONNECTION_TYPES.includes(connection.effectiveType ?? '');
  return { hover: !constrained, idle: !constrained };
}

export function readNetworkHints(navigatorLike: object): NetworkHints | undefined {
  const connection: unknown = 'connection' in navigatorLike ? navigatorLike.connection : undefined;
  if (typeof connection !== 'object' || connection === null) {
    return undefined;
  }
  const hints: NetworkHints = {};
  if ('saveData' in connection && typeof connection.saveData === 'boolean') {
    hints.saveData = connection.saveData;
  }
  if ('effectiveType' in connection && typeof connection.effectiveType === 'string') {
    hints.effectiveType = connection.effectiveType;
  }
  return hints;
}
