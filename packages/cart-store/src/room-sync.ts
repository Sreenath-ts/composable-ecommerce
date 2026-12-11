import { productRoom, type CartLine } from '@composable/shared-types';

// Keeps one product room per SKU in the cart. The realtime client counts retains, so two
// components on the same SKU still send a single room:join.
export function createRoomSync(
  retainRoom: (room: string) => () => void,
): (lines: CartLine[]) => void {
  const releases = new Map<string, () => void>();

  return (lines) => {
    const wanted = new Set(lines.map((line) => line.sku));
    for (const [sku, release] of releases) {
      if (!wanted.has(sku)) {
        release();
        releases.delete(sku);
      }
    }
    for (const sku of wanted) {
      if (!releases.has(sku)) {
        releases.set(sku, retainRoom(productRoom(sku)));
      }
    }
  };
}
