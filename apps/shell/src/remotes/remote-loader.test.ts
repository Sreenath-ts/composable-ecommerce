import { describe, expect, test } from 'vitest';
import { RemoteLoadError, guardRemoteLoad, remoteFailureCopy } from './remote-loader';

describe('guardRemoteLoad', () => {
  test('passes the module through when the import succeeds', async () => {
    // Arrange
    const load = guardRemoteLoad('Catalog', async () => ({ default: 'catalog' }));

    // Act
    const module = await load();

    // Assert
    expect(module).toEqual({ default: 'catalog' });
  });

  test('wraps a rejected import as a RemoteLoadError keeping the original cause', async () => {
    // Arrange
    const cause = new Error('Loading chunk failed');
    const load = guardRemoteLoad('Cart', () => Promise.reject(cause));

    // Act
    const result = load();

    // Assert
    await expect(result).rejects.toBeInstanceOf(RemoteLoadError);
    await expect(result).rejects.toMatchObject({ remote: 'Cart', cause });
  });
});

describe('remoteFailureCopy', () => {
  test('asks the user to check the connection when the script failed to load', () => {
    // Arrange
    const error = new RemoteLoadError('Catalog', new Error('network'));

    // Act
    const copy = remoteFailureCopy('Catalog', error);

    // Assert
    expect(copy.title).toBe('Catalog is unavailable');
    expect(copy.message).toBe('Check your connection, then try again.');
  });

  test('uses the general message for an error thrown while rendering', () => {
    // Act
    const copy = remoteFailureCopy('Admin', new TypeError('x is undefined'));

    // Assert
    expect(copy.title).toBe('Admin hit a problem');
    expect(copy.message).toBe('Try again. If it keeps happening, reload the page.');
  });
});
