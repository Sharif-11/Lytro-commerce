import { AttributeDataType, StockState } from '@lytronix/validators/enums';
import { describe, expect, it } from 'vitest';
import type { ProductImage, ProductOption, ProductVariant } from '../src/lib/api/storefront-api';
import {
  designNameOf,
  designSoldOut,
  galleryShapeOf,
  lineImageOf,
  linkedDesignOf,
  photoCardsOf,
} from '../src/lib/product/designs';
import { cardHref, cardKey, spreadsDesigns } from '../src/lib/design/card-links';
import { productQueryString } from '../src/lib/api/storefront-api';
import { VariantChoice } from '../src/lib/product/variant-choice';

// ATR-19, ATR-20 (PHOTO-DESIGNS-PLAN PD-4, PD-6, PD-7, PD-12, PD-17, PD-24, PD-28): a burka whose photos are its designs.

const photo = (id: string, designId: string | null, width = 600, height = 900): ProductImage => ({
  id,
  urls: { main: `https://cdn.test/${id}.jpg`, thumbnail: `https://cdn.test/${id}-t.jpg` },
  width,
  height,
  designId,
});
const value = (id: string) => ({ id, value: id, swatchColor: null, swatchImage: null });
const option = (attributeId: string, designs: boolean, ...ids: string[]): ProductOption => ({
  attributeId,
  name: designs ? 'ডিজাইন' : 'Size',
  dataType: AttributeDataType.EnumSingle,
  unitKind: null,
  designs,
  values: ids.map(value),
});
const variant = (id: string, optionIds: string[], available = true): ProductVariant => ({
  id,
  optionIds,
  price: '2450.00',
  stockState: available ? StockState.In : StockState.Out,
  available,
});

// Photos 2 and 3 are one design's two angles; the last is a plain photo; design d3 is sold out.
const images = [
  photo('p1', 'd1'),
  photo('p2', 'd2'),
  photo('p3', 'd2'),
  photo('p4', 'd3'),
  photo('p5', null),
];
const sizes = option('size', false, '52', '54');
const options = [option('design', true, 'd1', 'd2', 'd3'), sizes];
const variants = [
  variant('d1-52', ['d1', '52']),
  variant('d1-54', ['d1', '54'], false),
  variant('d2-52', ['d2', '52']),
  variant('d2-54', ['d2', '54']),
  variant('d3-52', ['d3', '52'], false),
  variant('d3-54', ['d3', '54'], false),
];
const burka = { images, options, variants, cover: images[0] ?? null };

describe('photo cards (PD-4, PD-12)', () => {
  it('are every design photo, in the gallery order, plain photos left out', () => {
    expect(photoCardsOf(burka).map((card) => [card.at, card.designId])).toEqual([
      [0, 'd1'],
      [1, 'd2'],
      [2, 'd2'],
      [3, 'd3'],
    ]);
  });

  it('are none for a product with one design, or none at all', () => {
    const one = { images: [photo('p1', 'd1')], options: [option('design', true, 'd1')] };
    expect(photoCardsOf(one)).toEqual([]);
    expect(photoCardsOf({ images, options: [option('size', false, '52')] })).toEqual([]);
  });
});

describe("a design's name under its cards (PF-13, the owner 2026-12-14)", () => {
  const named = (...names: string[]) => ({
    options: [
      {
        ...option('design', true),
        values: names.map((name, index) => ({
          id: `d${String(index + 1)}`,
          value: name,
          swatchColor: null,
          swatchImage: null,
        })),
      },
    ],
  });

  it('is the name the seller typed', () => {
    expect(designNameOf(named('গোলাপি', 'নীল'), 'd2')).toBe('নীল');
  });

  it('is none for a design the seller left unnamed, a numbered name or no design', () => {
    const product = named('ডিজাইন 1', 'D2', 'Design 3', 'সবুজ');
    expect(['d1', 'd2', 'd3'].map((id) => designNameOf(product, id))).toEqual(['', '', '']);
    expect(designNameOf(product, 'd4')).toBe('সবুজ');
    expect(designNameOf(product, 'gone')).toBe('');
    expect(designNameOf({ options: [sizes] }, 'd1')).toBe('');
  });
});

describe('a sold-out design (PD-17)', () => {
  it('is one none of whose variants can be bought', () => {
    expect(designSoldOut(burka, 'd3')).toBe(true);
    expect(designSoldOut(burka, 'd1')).toBe(false);
  });
});

describe('the photo an order line keeps (PD-6, PD-7)', () => {
  it("is the variant's design's cover, its first photo, whichever angle was tapped", () => {
    expect(lineImageOf(burka, variant('d2-54', ['d2', '54']))).toBe('https://cdn.test/p2-t.jpg');
  });

  it("is the product's first photo for a product without designs, or before a variant", () => {
    const plain = { images: [photo('a', null), photo('b', null)], options: [sizes] };
    const withCover = { ...plain, cover: plain.images[0] ?? null };
    expect(lineImageOf(withCover, variant('52', ['52']))).toBe('https://cdn.test/a-t.jpg');
    expect(lineImageOf(burka, null)).toBe('https://cdn.test/p1-t.jpg');
  });

  // STO-09 (the owner, 2026-11-25): a product with only a video shows its video's poster, not an empty picture.
  it("is the video's poster for a product with only a video", () => {
    const poster = 'https://cdn.test/v1.poster.webp';
    const filmed = {
      images: [],
      options: [sizes],
      cover: { id: 'v1', urls: { main: poster, thumbnail: poster } },
    };
    expect(lineImageOf(filmed, variant('52', ['52']))).toBe(poster);
    expect(lineImageOf({ ...filmed, cover: null }, null)).toBeNull();
  });
});

describe("the gallery's shape (PD-28)", () => {
  it("is the first photo's, held between 9:16 and 1:1", () => {
    expect(galleryShapeOf({ images: [photo('a', null, 600, 900)] })).toBeCloseTo(2 / 3);
    expect(galleryShapeOf({ images: [photo('a', null, 300, 1000)] })).toBeCloseTo(9 / 16);
    expect(galleryShapeOf({ images: [photo('a', null, 1600, 900)] })).toBe(1);
  });

  it("is the drawn 4:5 when the photo's size isn't known", () => {
    expect(galleryShapeOf({ images: [{ ...photo('a', null), width: null, height: null }] })).toBe(
      0.8,
    );
    expect(galleryShapeOf({ images: [] })).toBe(0.8);
  });
});

describe('what the page opens with (PD-4, PD-12, PD-24)', () => {
  const choice = new VariantChoice(options, variants);

  it('chooses no design and no size until the shopper does (the owner, 2026-12-21)', () => {
    expect(choice.opening()).toEqual({});
    expect(choice.unpicked({})).toEqual(['design', 'size']);
  });

  it("shows a shared link's design, its variant's or its own, and chooses nothing by it", () => {
    expect(linkedDesignOf(burka, { variantId: 'd2-54', designId: null })).toBe('d2');
    expect(linkedDesignOf(burka, { variantId: null, designId: 'd2' })).toBe('d2');
    // The design named wins over the variant's.
    expect(linkedDesignOf(burka, { variantId: 'd2-54', designId: 'd1' })).toBe('d1');
  });

  it('shows no design for a link naming none, one sold out or gone, or a product without designs', () => {
    expect(linkedDesignOf(burka, { variantId: null, designId: null })).toBeNull();
    expect(linkedDesignOf(burka, { variantId: 'no-such-variant', designId: null })).toBeNull();
    expect(linkedDesignOf(burka, { variantId: null, designId: 'd3' })).toBeNull();
    expect(linkedDesignOf(burka, { variantId: null, designId: 'gone' })).toBeNull();
    const plain = { images, options: [sizes], variants: [variant('52', ['52'])] };
    expect(linkedDesignOf(plain, { variantId: '52', designId: null })).toBeNull();
  });

  it('chooses the one design of a product with one, its sizes still to pick', () => {
    const one = new VariantChoice(
      [option('design', true, 'd1'), sizes],
      [variant('d1-52', ['d1', '52']), variant('d1-54', ['d1', '54'])],
    );
    expect(one.opening()).toEqual({ design: 'd1' });
    expect(one.unpicked(one.opening())).toEqual(['size']);
  });

  it('leaves a size buyable while no design is chosen, and strikes one no design has', () => {
    expect(choice.canBuyWith({}, 'size', '54')).toBe(true);
    const fewer = new VariantChoice(
      options,
      variants.filter((each) => each.id !== 'd2-54'),
    );
    expect(fewer.canBuyWith({}, 'size', '54')).toBe(false);
  });
});

describe('design cards in the lists (STOREFRONT-BUILDER-PLAN DC-1 to DC-3)', () => {
  it("links a design's card to its product with the design named, and keeps a product's own card as before, by the product's ID", () => {
    expect(cardHref({ id: 'p1', designId: 'd2' })).toBe('/p/p1?d=d2');
    expect(cardHref({ id: 'p1', designId: null })).toBe('/p/p1');
    expect(cardHref({ id: 'p1' })).toBe('/p/p1');
    // One product's cards are told apart in a list.
    expect(cardKey({ id: 'p1', designId: 'd2' })).not.toBe(cardKey({ id: 'p1', designId: 'd1' }));
    expect(cardKey({ id: 'p1' })).toBe(cardKey({ id: 'p1', designId: null }));
  });

  it('asks for design cards only when the shop has them on, an older server read as off', () => {
    expect(spreadsDesigns({ design: { designCards: true } })).toBe(true);
    expect(spreadsDesigns({ design: { designCards: false } })).toBe(false);
    expect(spreadsDesigns({ design: {} })).toBe(false);
    expect(spreadsDesigns({})).toBe(false);
    expect(productQueryString({ sort: 'newest', designs: true })).toBe('sort=newest&designs=true');
    expect(productQueryString({ sort: 'newest', designs: false })).toBe('sort=newest');
  });
});
