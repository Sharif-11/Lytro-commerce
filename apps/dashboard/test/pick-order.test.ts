import { describe, expect, it } from 'vitest';
import { PickOrder } from '../src/views/product/pick-order';

// The owner, 2026-11-30: photos picked together join the product in the order they were picked, however their uploads
// finish, so the first photo picked stays the cover and design 1.
describe('photos picked together keep the order they were picked in', () => {
  const values = (released: { value: string }[]) => released.map((each) => each.value);

  it('holds back photos that finish early until the ones picked before them are in', () => {
    const order = new PickOrder<string>();
    for (const key of ['a', 'b', 'c']) order.hold(key);
    expect(values(order.ready('c', 'photo-c'))).toEqual([]);
    expect(values(order.ready('b', 'photo-b'))).toEqual([]);
    expect(values(order.ready('a', 'photo-a'))).toEqual(['photo-a', 'photo-b', 'photo-c']);
  });

  it('lets one finishing in its turn join at once', () => {
    const order = new PickOrder<string>();
    for (const key of ['a', 'b']) order.hold(key);
    expect(values(order.ready('a', 'photo-a'))).toEqual(['photo-a']);
    expect(values(order.ready('b', 'photo-b'))).toEqual(['photo-b']);
  });

  it('leaves no gap when one in the middle is refused', () => {
    const order = new PickOrder<string>();
    for (const key of ['a', 'b', 'c']) order.hold(key);
    expect(values(order.ready('c', 'photo-c'))).toEqual([]);
    expect(values(order.ready('a', 'photo-a'))).toEqual(['photo-a']);
    // b waits in between, then fails: c, already finished, joins now.
    expect(values(order.drop('b'))).toEqual(['photo-c']);
  });

  it('puts a second pick after the first, even when it finishes first', () => {
    const order = new PickOrder<string>();
    for (const key of ['a', 'b']) order.hold(key);
    for (const key of ['x', 'y']) order.hold(key);
    expect(values(order.ready('y', 'photo-y'))).toEqual([]);
    expect(values(order.ready('x', 'photo-x'))).toEqual([]);
    expect(values(order.ready('b', 'photo-b'))).toEqual([]);
    expect(values(order.ready('a', 'photo-a'))).toEqual([
      'photo-a',
      'photo-b',
      'photo-x',
      'photo-y',
    ]);
  });

  it('gives back the keys too, so each tile goes as its photo joins', () => {
    const order = new PickOrder<string>();
    for (const key of ['a', 'b']) order.hold(key);
    order.ready('b', 'photo-b');
    expect(order.ready('a', 'photo-a')).toEqual([
      { key: 'a', value: 'photo-a' },
      { key: 'b', value: 'photo-b' },
    ]);
  });

  it('lets something that never held a place join at once', () => {
    const order = new PickOrder<string>();
    order.hold('a');
    expect(values(order.ready('video', 'the-video'))).toEqual(['the-video']);
    expect(values(order.drop('unknown'))).toEqual([]);
  });
});
