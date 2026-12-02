# Onboarding sample products: photo sources

Borrowed from bonikai.shop for the sample-product preview (the owner, 2026-11-30: "you can borrow photos from bonikai.shop different shops"). Chosen with no watermark, shop logo or shop name on the photo; product labels may show. Names, prices and descriptions are ours, not the source shop’s.

Each photo is here for the sketches and, byte for byte, in `apps/storefront/public/samples/<same path>`, which the storefront serves to the seller's preview (PR B). To swap one, replace both files and its row below. To add one, put it in both places, add its row, and name it on a product or category in `packages/validators/src/common/sample-products.ts` (a data-only change; `packages/validators/test/sample-products.spec.ts` fails if a named photo isn't served).

| File | Sample name | Source page | Source shop |
|---|---|---|---|
| clothing/01.jpg | জর্জেট আবায়া | https://bonikai.shop/nur006815gmailcomu/BYYfxhT | nur006815gmailcomu |
| clothing/02.jpg | এমব্রয়ডারি পাঞ্জাবি | https://bonikai.shop/taiyibafashionhouse/qc8GMtC | taiyibafashionhouse |
| clothing/03.jpg | সাদা কটন পাঞ্জাবি | https://bonikai.shop/taiyibafashionhouse/zNyhXFK | taiyibafashionhouse |
| clothing/04.jpg | জর্জেট খিমার | https://bonikai.shop/nur006815gmailcomu/qZQcJZk | nur006815gmailcomu |
| clothing/05.jpg | আনস্টিচড থ্রি-পিস | https://bonikai.shop/al-huda-shop/n28pV22 | al-huda-shop |
| clothing/06.jpg | বাচ্চাদের হুডি | https://bonikai.shop/nurikids/ftE4dXa | nurikids |
| cosmetics/01.jpg | নাইট ক্রিম | https://bonikai.shop/fxblifestyle/bb69574 | fxblifestyle |
| cosmetics/02.jpg | টারমারিক বডি অয়েল | https://bonikai.shop/p/My2rshK | p |
| cosmetics/03.jpg | স্লিপিং ফেস মিস্ট | https://bonikai.shop/bodyspery/UTURRNP | bodyspery |
| cosmetics/04.jpg | পারফিউম, ৩০ মিলি | https://bonikai.shop/turni/nwt3Gqr | turni |
| cosmetics/05.jpg | গোল্ডেন ব্রেসলেট | https://bonikai.shop/p/vRDGXgq | p |
| cosmetics/06.jpg | স্টোন ব্রেসলেট | https://bonikai.shop/p/cCTKYQS | p |
