import { TIME_INDEX, TIME_SLOTS } from '../constants';
import { toMinutes } from '../../common/time-conflicts';

export class RoundRobinAllocator<T> {
  private buckets = new Map<number, { items: T[]; index: number }>();

  add(key: number, item: T): void {
    const bucket = this.buckets.get(key) ?? { items: [], index: 0 };
    bucket.items.push(item);
    this.buckets.set(key, bucket);
  }

  getNext(key: number): T | undefined {
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.items.length === 0) return undefined;

    const item = bucket.items[bucket.index % bucket.items.length];
    bucket.index += 1;
    return item;
  }

  getAll(key: number): T[] {
    return this.buckets.get(key)?.items ?? [];
  }

  hasItems(key: number): boolean {
    const bucket = this.buckets.get(key);
    return !!bucket && bucket.items.length > 0;
  }
}
