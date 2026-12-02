import type { InventoryData, ItemId } from '../types';

export function emptyInventory(): InventoryData {
  return {
    keycardA: 0,
    keycardB: 0,
    keycardC: 0,
    medkit: 0,
    battery: 0,
    ration: 1,
    fuel: 1,
    decoy: 1,
    filter: 0
  };
}

export function zeroInventory(): InventoryData {
  return {
    keycardA: 0,
    keycardB: 0,
    keycardC: 0,
    medkit: 0,
    battery: 0,
    ration: 0,
    fuel: 0,
    decoy: 0,
    filter: 0
  };
}

export class Inventory {
  items: InventoryData = emptyInventory();
  collected: InventoryData = zeroInventory();
  documents = new Set<string>();
  recordings = new Set<string>();

  add(item: ItemId, count = 1): boolean {
    if (item.startsWith('keycard') && this.items[item] > 0) return false;
    if (item.startsWith('keycard')) this.items[item] = 1;
    else this.items[item] = Math.min(99, this.items[item] + count);
    this.collected[item] = Math.min(999, this.collected[item] + (item.startsWith('keycard') ? 1 : count));
    return true;
  }

  remove(item: ItemId, count = 1): boolean {
    if (this.items[item] < count) return false;
    this.items[item] -= count;
    return true;
  }

  has(item: ItemId, count = 1): boolean {
    return this.items[item] >= count;
  }

  count(item: ItemId): number {
    return this.items[item];
  }

  hasCollected(item: ItemId, count = 1): boolean {
    return this.collected[item] >= count;
  }

  markDoc(id: string): boolean {
    const isNew = !this.documents.has(id);
    this.documents.add(id);
    return isNew;
  }

  markRecording(id: string): boolean {
    const isNew = !this.recordings.has(id);
    this.recordings.add(id);
    return isNew;
  }

  reset(): void {
    this.items = emptyInventory();
    this.collected = zeroInventory();
    this.documents.clear();
    this.recordings.clear();
  }

  load(data: InventoryData, documents: string[], recordings: string[], collected?: Partial<InventoryData>): void {
    this.items = { ...emptyInventory(), ...data };
    this.collected = { ...zeroInventory(), ...(collected ?? {}) };
    // Only legacy saves lack lifetime counters: seed them from the current inventory.
    if (collected === undefined) {
      for (const key of Object.keys(this.items) as ItemId[]) {
        if (this.collected[key] < this.items[key]) this.collected[key] = this.items[key];
      }
    }
    this.documents = new Set(documents);
    this.recordings = new Set(recordings);
  }
}
