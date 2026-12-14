import { describe, expect, it } from 'vitest';
import {
  isNewOrdersPushTag,
  NEW_ORDERS_PUSH_TAG_PREFIX,
  newOrdersPushTag,
  ShopSocketEvent,
} from '../src/common/live-connection';

// The owner, 2026-12-13 (C-11d…C-11g): the shop's live events and the one notice for its new orders.
describe('the live orders (C-11d…C-11g)', () => {
  it("gives each shop one new-orders tag, and knows it from any other push's", () => {
    const tag = newOrdersPushTag('8a6e4c1e-0000-4000-8000-000000000001');
    expect(tag).toBe(`${NEW_ORDERS_PUSH_TAG_PREFIX}8a6e4c1e-0000-4000-8000-000000000001`);
    expect(isNewOrdersPushTag(tag)).toBe(true);
    expect(isNewOrdersPushTag('chat')).toBe(false);
    expect(isNewOrdersPushTag('b1c2d3')).toBe(false);
    expect(isNewOrdersPushTag(undefined)).toBe(false);
  });

  it("names the shop's events apart from the chat's", () => {
    expect(Object.values(ShopSocketEvent).every((name) => name.startsWith('shop:'))).toBe(true);
  });
});
