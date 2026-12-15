import { describe, expect, it } from 'vitest';
import { ItemCondition, StockState } from '@lytronix/validators/enums';
import type { ProductVariant, PublicProduct } from '../src/lib/api/storefront-api';
import { jsonLdText, productStructuredData } from '../src/lib/seo/product-structured-data';

// Small-fixes batch 5 (the owner, 2026-12-07): a product's page tells search engines what it is, as schema.org's
// Product -- its name, photos, description, and its price in taka with whether it can be ordered.

const URL_P = 'https://megh.lytro.app/p/a1';
const photo = (id: string) => ({
  id,
  urls: { main: `https://media.lytro.app/t/${id}.webp`, thumbnail: 'x' },
  width: null,
  height: null,
  designId: null,
});
const variant = (id: string, available = true) => ({ id, available }) as ProductVariant;

function product(values: Partial<PublicProduct> = {}): PublicProduct {
  return {
    id: 'a1',
    name: 'Cotton Panjabi',
    description: 'Soft  cotton,\nfor every day.',
    minPrice: '1250.00',
    maxPrice: '1250.00',
    stockState: StockState.In,
    condition: ItemCondition.New,
    images: [photo('p1'), photo('p2')],
    cover: photo('p1'),
    variants: [variant('v1')],
    ...values,
  } as PublicProduct;
}

describe("a product's structured data (batch 5)", () => {
  it('names the product with its photos, description and one price as an Offer in taka', () => {
    expect(productStructuredData(product(), 'Megh Fashion', URL_P)).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: 'Cotton Panjabi',
      url: URL_P,
      sku: 'a1',
      image: ['https://media.lytro.app/t/p1.webp', 'https://media.lytro.app/t/p2.webp'],
      description: 'Soft cotton, for every day.',
      offers: {
        '@type': 'Offer',
        price: '1250.00',
        url: URL_P,
        priceCurrency: 'BDT',
        availability: 'https://schema.org/InStock',
        itemCondition: 'https://schema.org/NewCondition',
        seller: { '@type': 'Organization', name: 'Megh Fashion' },
      },
    });
  });

  it('gives a product whose items cost differently a range, counting the items that can be ordered', () => {
    const data = productStructuredData(
      product({
        minPrice: '900.00',
        maxPrice: '1400.00',
        variants: [variant('v1'), variant('v2'), variant('v3', false)],
      }),
      'Megh Fashion',
      URL_P,
    );
    expect(data['offers']).toMatchObject({
      '@type': 'AggregateOffer',
      lowPrice: '900.00',
      highPrice: '1400.00',
      offerCount: 2,
      priceCurrency: 'BDT',
    });
  });

  it('says an out-of-stock product is a back order, as it can still be ordered (INV-25)', () => {
    const data = productStructuredData(
      product({ stockState: StockState.Out }),
      'Megh Fashion',
      URL_P,
    );
    expect(data['offers']).toMatchObject({ availability: 'https://schema.org/BackOrder' });
    const low = productStructuredData(product({ stockState: StockState.Low }), 'M', URL_P);
    expect(low['offers']).toMatchObject({ availability: 'https://schema.org/InStock' });
  });

  it("shows a video-only product by its poster, leaves out what it doesn't have, and a used one as used", () => {
    const data = productStructuredData(
      product({
        images: [],
        cover: photo('poster'),
        description: null,
        minPrice: null,
        maxPrice: null,
        condition: ItemCondition.Used,
      }),
      'Megh Fashion',
      URL_P,
    );
    expect(data['image']).toEqual(['https://media.lytro.app/t/poster.webp']);
    expect(data).not.toHaveProperty('description');
    expect(data).not.toHaveProperty('offers');
    const used = productStructuredData(product({ condition: ItemCondition.Used }), 'M', URL_P);
    expect(used['offers']).toMatchObject({ itemCondition: 'https://schema.org/UsedCondition' });
  });

  it('can never close its script early', () => {
    const text = jsonLdText(
      productStructuredData(product({ name: 'Bad </script><script>x()' }), 'M', URL_P),
    );
    expect(text).not.toContain('<');
    expect(JSON.parse(text)).toMatchObject({ name: 'Bad </script><script>x()' });
  });
});
