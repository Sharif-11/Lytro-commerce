/** One place held in the order things were picked in, and what filled it, once it is ready. */
interface Place<T> {
  key: string;
  value: T | undefined;
}

/** What a place gave back when its turn came: its key and what filled it. */
export interface Released<T> {
  key: string;
  value: T;
}

/**
 * The owner, 2026-11-30 (multi-photo order): photos picked together upload side by side and finish in any order, yet
 * they join the product in the order they were picked, so the first photo picked stays the cover and design 1. Each
 * pick holds a place; a finished one waits for every place before it; a refused or failed one gives its place up, so
 * it leaves no gap. A later pick queues after an earlier one still uploading.
 */
export class PickOrder<T> {
  private readonly places: Place<T>[] = [];

  /** Holds a place for `key`, after every place held so far. */
  hold(key: string): void {
    this.places.push({ key, value: undefined });
  }

  /**
   * `key` finished with `value`: what may now join, in pick order (nothing, while an earlier pick is still on its way).
   * A key that holds no place joins at once.
   */
  ready(key: string, value: T): Released<T>[] {
    const place = this.places.find((each) => each.key === key);
    if (!place) return [{ key, value }];
    place.value = value;
    return this.release();
  }

  /** `key` will never finish (refused, failed, dismissed): its place goes, and what waited behind it may join. */
  drop(key: string): Released<T>[] {
    const at = this.places.findIndex((each) => each.key === key);
    if (at >= 0) this.places.splice(at, 1);
    return this.release();
  }

  private release(): Released<T>[] {
    const out: Released<T>[] = [];
    for (let first = this.places[0]; first?.value !== undefined; first = this.places[0]) {
      out.push({ key: first.key, value: first.value });
      this.places.shift();
    }
    return out;
  }
}
