# Onboarding sample products: photo sources

Every photo the seller's preview shows (ONBOARDING-FLOW-DESIGN §7.2), served by the storefront from `apps/storefront/public/samples/<file>` and named on a product or category in `packages/validators/src/common/sample-sets/`. Names, prices and descriptions are ours, never the source's.

Where they come from:

- **bonikai.shop**, from different shops, by the owner's choice (2026-11-30: "you can borrow photos from bonikai.shop different shops"; the permission risk is the owner's call). Used only where the photo is clean: no watermark, shop logo, shop name, price or text on it.
- **Pexels** (https://www.pexels.com/license/): free for commercial use, no attribution needed. Used where bonikai has no clean photo, which is most types (their photos are mostly posters with text, or branded copies).

Rules every photo keeps: no brand mark or trademark on the product (one TV bezel logo was painted out), no prescription medicine or drug name, no real book cover or title, no face. Each is cropped to its set's card shape (portrait 3:4 for the Studio sets, clothing and shoes and bags; square for the rest), about 800 px on the long side, WebP of about 100 KB or less.

To swap a photo: replace its file under `apps/storefront/public/samples/` and its row here. To add one: put it there, add its row, and name it on a product or category. `packages/validators/test/sample-products.spec.ts` fails if a named photo is not served or has no row here.

The first twelve bonikai photos (2026-11-30) also stay as JPEGs in this folder (`clothing/`, `cosmetics/`) for the builder sketch's `#oe-clothing` and `#oe-cosmetics`; four of those cosmetics photos showed brand labels, so the storefront no longer serves them.

## clothing

| File | Sample | Source page | Licence | Source shop |
|---|---|---|---|---|
| clothing/embroidered-panjabi.webp | এমব্রয়ডারি পাঞ্জাবি | https://bonikai.shop/taiyibafashionhouse/qc8GMtC | bonikai.shop (owner allowed) | taiyibafashionhouse |
| clothing/white-cotton-panjabi.webp | সাদা কটন পাঞ্জাবি | https://bonikai.shop/taiyibafashionhouse/zNyhXFK | bonikai.shop (owner allowed) | taiyibafashionhouse |
| clothing/premium-panjabi.webp | প্রিমিয়াম কটন পাঞ্জাবি | https://bonikai.shop/taiyibafashionhouse/vBqxQ2W | bonikai.shop (owner allowed) | taiyibafashionhouse |
| clothing/georgette-abaya.webp | জর্জেট আবায়া | https://bonikai.shop/nur006815gmailcomu/BYYfxhT | bonikai.shop (owner allowed) | nur006815gmailcomu |
| clothing/georgette-khimar.webp | জর্জেট খিমার | https://bonikai.shop/nur006815gmailcomu/qZQcJZk | bonikai.shop (owner allowed) | nur006815gmailcomu |
| clothing/jacket-borka.webp | জ্যাকেট বোরকা | https://bonikai.shop/nur006815gmailcomu/heyWgmQ | bonikai.shop (owner allowed) | nur006815gmailcomu |
| clothing/unstitched-three-piece.webp | আনস্টিচড থ্রি-পিস | https://bonikai.shop/al-huda-shop/n28pV22 | bonikai.shop (owner allowed) | al-huda-shop |
| clothing/embroidered-three-piece.webp | এমব্রয়ডারি কটন থ্রি-পিস | https://bonikai.shop/priobrand/P3N6x7F | bonikai.shop (owner allowed) | priobrand |
| clothing/printed-three-piece.webp | প্রিন্টেড লন থ্রি-পিস | https://bonikai.shop/colourqfashion/fQe9v2K | bonikai.shop (owner allowed) | colourqfashion |
| clothing/cotton-kurti.webp | সুতি কুর্তি | https://bonikai.shop/taiyibafashionhouse/szEP2Wy | bonikai.shop (owner allowed) | taiyibafashionhouse |
| clothing/printed-one-piece.webp | প্রিন্টেড ওয়ান-পিস | https://bonikai.shop/taiyibafashionhouse/rmWGU3h | bonikai.shop (owner allowed) | taiyibafashionhouse |
| clothing/top-and-pant.webp | টপস ও প্যান্ট সেট | https://bonikai.shop/herstorebd/nHVxBK8 | bonikai.shop (owner allowed) | herstorebd |
| clothing/embroidered-saree.webp | এমব্রয়ডারি জর্জেট শাড়ি | https://bonikai.shop/ayesha-dress-corner/Jusg2k5 | bonikai.shop (owner allowed) | ayesha-dress-corner |
| clothing/velvet-saree.webp | ভেলভেট এমব্রয়ডারি শাড়ি | https://bonikai.shop/ayesha-dress-corner/eYgRJNc | bonikai.shop (owner allowed) | ayesha-dress-corner |
| clothing/bridal-saree.webp | মেরুন পার্টি শাড়ি | https://bonikai.shop/ayesha-dress-corner/vGhYa2q | bonikai.shop (owner allowed) | ayesha-dress-corner |
| clothing/kids-hoodie.webp | বাচ্চাদের হুডি | https://bonikai.shop/nurikids/ftE4dXa | bonikai.shop (owner allowed) | nurikids |
| clothing/kids-sweater-set.webp | বাচ্চাদের সোয়েটার সেট | https://www.pexels.com/photo/28259753/ | Pexels licence | — |
| clothing/baby-romper.webp | বেবি রম্পার | https://www.pexels.com/photo/28259755/ | Pexels licence | — |

## shoes_bags

| File | Sample | Source page | Licence | Source shop |
|---|---|---|---|---|
| shoes_bags/leather-loafer.webp | চামড়ার লোফার | https://www.pexels.com/photo/27609337/ | Pexels licence | — |
| shoes_bags/formal-shoes.webp | ফর্মাল ব্রগ শু | https://www.pexels.com/photo/15059775/ | Pexels licence | — |
| shoes_bags/sneakers.webp | লেদার স্নিকার্স | https://www.pexels.com/photo/20755674/ | Pexels licence | — |
| shoes_bags/block-heel.webp | ব্লক হিল স্যান্ডেল | https://www.pexels.com/photo/36589770/ | Pexels licence | — |
| shoes_bags/ladies-flats.webp | প্রিন্টেড ফ্ল্যাট শু | https://www.pexels.com/photo/15401261/ | Pexels licence | — |
| shoes_bags/party-heels.webp | পার্টি হিল | https://www.pexels.com/photo/39457494/ | Pexels licence | — |
| shoes_bags/leather-sandal.webp | চামড়ার স্যান্ডেল | https://www.pexels.com/photo/26965812/ | Pexels licence | — |
| shoes_bags/slides.webp | আরামদায়ক স্লাইড | https://www.pexels.com/photo/7691385/ | Pexels licence | — |
| shoes_bags/flat-sandal.webp | ফ্ল্যাট স্যান্ডেল | https://www.pexels.com/photo/31129829/ | Pexels licence | — |
| shoes_bags/handbag.webp | লেডিস হ্যান্ডব্যাগ | https://www.pexels.com/photo/22434760/ | Pexels licence | — |
| shoes_bags/shoulder-bag.webp | শোল্ডার ব্যাগ | https://www.pexels.com/photo/22432985/ | Pexels licence | — |
| shoes_bags/tote-bag.webp | টোট ব্যাগ | https://www.pexels.com/photo/36365228/ | Pexels licence | — |
| shoes_bags/clutch.webp | পার্টি ক্লাচ | https://www.pexels.com/photo/31551512/ | Pexels licence | — |
| shoes_bags/laptop-backpack.webp | ক্যানভাস ল্যাপটপ ব্যাকপ্যাক | https://www.pexels.com/photo/15059375/ | Pexels licence | — |
| shoes_bags/travel-bag.webp | ট্রাভেল ডাফেল ব্যাগ | https://bonikai.shop/exporthouse/fqRteua | bonikai.shop (owner allowed) | exporthouse |
| shoes_bags/ladies-backpack.webp | লেডিস ব্যাকপ্যাক | https://bonikai.shop/exporthouse/3ABsGah | bonikai.shop (owner allowed) | exporthouse |
| shoes_bags/leather-wallet.webp | চামড়ার ওয়ালেট | https://www.pexels.com/photo/27467366/ | Pexels licence | — |
| shoes_bags/leather-belt.webp | চামড়ার বেল্ট | https://www.pexels.com/photo/20777832/ | Pexels licence | — |
| shoes_bags/ladies-wallet.webp | লেডিস পার্স | https://www.pexels.com/photo/22434780/ | Pexels licence | — |

## cosmetics

| File | Sample | Source page | Licence | Source shop |
|---|---|---|---|---|
| cosmetics/night-cream.webp | নাইট ক্রিম | https://www.pexels.com/photo/4735940/ | Pexels licence | — |
| cosmetics/sleeping-face-mist.webp | স্লিপিং ফেস মিস্ট | https://www.pexels.com/photo/8167105/ | Pexels licence | — |
| cosmetics/face-wash.webp | ফোমিং ফেস ওয়াশ | https://www.pexels.com/photo/27544683/ | Pexels licence | — |
| cosmetics/vitamin-c-serum.webp | ভিটামিন সি সিরাম | https://www.pexels.com/photo/7797527/ | Pexels licence | — |
| cosmetics/lipstick.webp | ম্যাট লিপস্টিক | https://www.pexels.com/photo/7256145/ | Pexels licence | — |
| cosmetics/kajal.webp | কাজল আইলাইনার | https://www.pexels.com/photo/7256089/ | Pexels licence | — |
| cosmetics/makeup-brushes.webp | মেকআপ ব্রাশ সেট | https://www.pexels.com/photo/7256155/ | Pexels licence | — |
| cosmetics/hair-oil.webp | হারবাল হেয়ার অয়েল | https://www.pexels.com/photo/7797530/ | Pexels licence | — |
| cosmetics/herbal-shampoo.webp | হারবাল শ্যাম্পু | https://www.pexels.com/photo/11159164/ | Pexels licence | — |
| cosmetics/wooden-comb.webp | কাঠের চিরুনি, ২টির সেট | https://www.pexels.com/photo/11751917/ | Pexels licence | — |
| cosmetics/turmeric-body-oil.webp | টারমারিক বডি অয়েল | https://www.pexels.com/photo/20862415/ | Pexels licence | — |
| cosmetics/body-lotion.webp | বডি লোশন | https://www.pexels.com/photo/27544682/ | Pexels licence | — |
| cosmetics/body-scrub.webp | স্ট্রবেরি বডি স্ক্রাব | https://www.pexels.com/photo/14494938/ | Pexels licence | — |
| cosmetics/perfume-30ml.webp | পারফিউম, ৩০ মিলি | https://www.pexels.com/photo/35825554/ | Pexels licence | — |
| cosmetics/attar.webp | আতর | https://www.pexels.com/photo/36389331/ | Pexels licence | — |
| cosmetics/body-spray.webp | বডি মিস্ট, ২টির সেট | https://www.pexels.com/photo/36437999/ | Pexels licence | — |
| cosmetics/jhumka.webp | গোল্ডেন ঝুমকা | https://bonikai.shop/rups/YqU5dFP | bonikai.shop (owner allowed) | rups |
| cosmetics/necklace-set.webp | কুন্দন নেকলেস সেট | https://www.pexels.com/photo/33154729/ | Pexels licence | — |
| cosmetics/golden-bracelet.webp | গোল্ডেন ব্রেসলেট | https://bonikai.shop/p/vRDGXgq | bonikai.shop (owner allowed) | KOBIRAQ |
| cosmetics/stone-bracelet.webp | স্টোন ব্রেসলেট | https://bonikai.shop/p/cCTKYQS | bonikai.shop (owner allowed) | KOBIRAQ |

## electronics

| File | Sample | Source page | Licence | Source shop |
|---|---|---|---|---|
| electronics/electric-kettle.webp | ইলেকট্রিক কেটলি, ১.৮ লিটার | https://www.pexels.com/photo/10965749/ | Pexels licence | — |
| electronics/blender.webp | ব্লেন্ডার | https://www.pexels.com/photo/17890637/ | Pexels licence | — |
| electronics/rice-cooker.webp | মাল্টি কুকার, ১.৫ লিটার | https://bonikai.shop/taiyibafashionhouse/fnp2Pme | bonikai.shop (owner allowed) | taiyibafashionhouse |
| electronics/air-fryer.webp | এয়ার ফ্রায়ার, ৪ লিটার | https://www.pexels.com/photo/35285814/ | Pexels licence | — |
| electronics/table-fan.webp | টেবিল ফ্যান | https://www.pexels.com/photo/3675622/ | Pexels licence | — |
| electronics/rechargeable-fan.webp | রিচার্জেবল মিনি ফ্যান | https://www.pexels.com/photo/27173714/ | Pexels licence | — |
| electronics/stand-fan.webp | স্ট্যান্ড ফ্যান | https://www.pexels.com/photo/13983948/ | Pexels licence | — |
| electronics/led-bulb.webp | এলইডি বাল্ব, ১২ ওয়াট | https://www.pexels.com/photo/29744511/ | Pexels licence | — |
| electronics/emergency-light.webp | রিচার্জেবল ইমার্জেন্সি লাইট | https://www.pexels.com/photo/10196698/ | Pexels licence | — |
| electronics/desk-lamp.webp | এলইডি টেবিল ল্যাম্প | https://www.pexels.com/photo/8263858/ | Pexels licence | — |
| electronics/iron.webp | ইলেকট্রিক ইস্ত্রি | https://www.pexels.com/photo/28576624/ | Pexels licence | — |
| electronics/hair-dryer.webp | হেয়ার ড্রায়ার | https://www.pexels.com/photo/32641723/ | Pexels licence | — |
| electronics/vacuum-cleaner.webp | রোবট ভ্যাকুয়াম ক্লিনার | https://www.pexels.com/photo/7641488/ | Pexels licence | — |
| electronics/smart-tv.webp | স্মার্ট এলইডি টিভি | https://www.pexels.com/photo/6020432/ | Pexels licence | — |
| electronics/home-speaker.webp | ওয়্যারলেস হোম স্পিকার | https://www.pexels.com/photo/9842750/ | Pexels licence | — |
| electronics/bluetooth-speaker.webp | ব্লুটুথ স্পিকার | https://www.pexels.com/photo/7772558/ | Pexels licence | — |
| electronics/extension-board.webp | মাল্টিপ্লাগ এক্সটেনশন | https://www.pexels.com/photo/16886334/ | Pexels licence | — |
| electronics/wifi-camera.webp | ওয়াইফাই সিকিউরিটি ক্যামেরা | https://www.pexels.com/photo/28454963/ | Pexels licence | — |
| electronics/wifi-router.webp | ওয়াইফাই রাউটার | https://www.pexels.com/photo/29711663/ | Pexels licence | — |

## mobiles_gadgets

| File | Sample | Source page | Licence | Source shop |
|---|---|---|---|---|
| mobiles_gadgets/smartphone-a.webp | স্মার্টফোন, ৬.৭ ইঞ্চি | https://www.pexels.com/photo/30930310/ | Pexels licence | — |
| mobiles_gadgets/smartphone-b.webp | স্মার্টফোন ৬/১২৮ জিবি | https://www.pexels.com/photo/6373126/ | Pexels licence | — |
| mobiles_gadgets/feature-phone.webp | ফ্লিপ বাটন ফোন | https://www.pexels.com/photo/33106475/ | Pexels licence | — |
| mobiles_gadgets/tws-earbuds.webp | ওয়্যারলেস ইয়ারবাড | https://www.pexels.com/photo/7417547/ | Pexels licence | — |
| mobiles_gadgets/earphones.webp | ওয়্যারড ইয়ারফোন | https://www.pexels.com/photo/14272794/ | Pexels licence | — |
| mobiles_gadgets/headphone.webp | ওয়্যারলেস হেডফোন | https://www.pexels.com/photo/3394650/ | Pexels licence | — |
| mobiles_gadgets/smartwatch.webp | স্মার্টওয়াচ | https://www.pexels.com/photo/13007642/ | Pexels licence | — |
| mobiles_gadgets/smartwatch-pink.webp | লেডিস স্মার্টওয়াচ | https://www.pexels.com/photo/31406895/ | Pexels licence | — |
| mobiles_gadgets/round-smartwatch.webp | রাউন্ড স্মার্টওয়াচ | https://www.pexels.com/photo/37735299/ | Pexels licence | — |
| mobiles_gadgets/fast-charger.webp | ফাস্ট চার্জার ২০ ওয়াট | https://www.pexels.com/photo/3921628/ | Pexels licence | — |
| mobiles_gadgets/type-c-cable.webp | টাইপ-সি ক্যাবল, ১ মিটার | https://www.pexels.com/photo/6081231/ | Pexels licence | — |
| mobiles_gadgets/wireless-charger.webp | ওয়্যারলেস চার্জার | https://www.pexels.com/photo/5961044/ | Pexels licence | — |
| mobiles_gadgets/power-bank.webp | পাওয়ার ব্যাংক ১০০০০ এমএএইচ | https://www.pexels.com/photo/4072683/ | Pexels licence | — |
| mobiles_gadgets/power-bank-large.webp | পাওয়ার ব্যাংক ২০০০০ এমএএইচ | https://www.pexels.com/photo/37475662/ | Pexels licence | — |
| mobiles_gadgets/mini-power-bank.webp | মিনি পাওয়ার ব্যাংক ৫০০০ এমএএইচ | https://www.pexels.com/photo/3921704/ | Pexels licence | — |
| mobiles_gadgets/phone-cover.webp | সিলিকন ফোন কভার | https://www.pexels.com/photo/9558930/ | Pexels licence | — |
| mobiles_gadgets/phone-stand.webp | কাঠের মোবাইল স্ট্যান্ড | https://www.pexels.com/photo/4065883/ | Pexels licence | — |
| mobiles_gadgets/ring-light.webp | রিং লাইট, স্ট্যান্ডসহ | https://www.pexels.com/photo/8993922/ | Pexels licence | — |
| mobiles_gadgets/selfie-stick.webp | সেলফি স্টিক | https://www.pexels.com/photo/4172460/ | Pexels licence | — |

## grocery

| File | Sample | Source page | Licence | Source shop |
|---|---|---|---|---|
| grocery/miniket-rice.webp | মিনিকেট চাল | https://www.pexels.com/photo/31555430/ | Pexels licence | — |
| grocery/chinigura-rice.webp | চিনিগুঁড়া চাল | https://www.pexels.com/photo/8251401/ | Pexels licence | — |
| grocery/masoor-dal.webp | দেশি মসুর ডাল | https://www.pexels.com/photo/14177776/ | Pexels licence | — |
| grocery/moong-dal.webp | মুগ ডাল, ১ কেজি | https://www.pexels.com/photo/14965274/ | Pexels licence | — |
| grocery/turmeric-powder.webp | হলুদ গুঁড়া, ২০০ গ্রাম | https://www.pexels.com/photo/4198933/ | Pexels licence | — |
| grocery/chilli-powder.webp | মরিচ গুঁড়া, ২০০ গ্রাম | https://www.pexels.com/photo/8693381/ | Pexels licence | — |
| grocery/cumin.webp | জিরা, ১০০ গ্রাম | https://www.pexels.com/photo/35809378/ | Pexels licence | — |
| grocery/cardamom.webp | এলাচ, ৫০ গ্রাম | https://www.pexels.com/photo/9142634/ | Pexels licence | — |
| grocery/mustard-oil.webp | খাঁটি সরিষার তেল | https://www.pexels.com/photo/3737651/ | Pexels licence | — |
| grocery/ghee.webp | গাওয়া ঘি | https://www.pexels.com/photo/20689447/ | Pexels licence | — |
| grocery/coconut-oil.webp | নারকেল তেল, ২০০ মিলি | https://www.pexels.com/photo/9131994/ | Pexels licence | — |
| grocery/potato.webp | আলু | https://www.pexels.com/photo/4110456/ | Pexels licence | — |
| grocery/onion.webp | দেশি পেঁয়াজ | https://www.pexels.com/photo/12296936/ | Pexels licence | — |
| grocery/green-chilli.webp | কাঁচা মরিচ, ২৫০ গ্রাম | https://www.pexels.com/photo/39730349/ | Pexels licence | — |
| grocery/banana.webp | সাগর কলা, ১ ডজন | https://www.pexels.com/photo/32857517/ | Pexels licence | — |
| grocery/orange.webp | কমলা, ১ কেজি | https://www.pexels.com/photo/36547518/ | Pexels licence | — |
| grocery/apple.webp | লাল আপেল, ১ কেজি | https://www.pexels.com/photo/7333124/ | Pexels licence | — |
| grocery/eggs.webp | ফার্মের লাল ডিম | https://www.pexels.com/photo/2959317/ | Pexels licence | — |
| grocery/sugar.webp | চিনি, ১ কেজি | https://www.pexels.com/photo/37105582/ | Pexels licence | — |
| grocery/tea-leaves.webp | চা পাতা, ৪০০ গ্রাম | https://www.pexels.com/photo/35797059/ | Pexels licence | — |

## food_bakery

| File | Sample | Source page | Licence | Source shop |
|---|---|---|---|---|
| food_bakery/chocolate-cake.webp | চকলেট কেক | https://www.pexels.com/photo/19651141/ | Pexels licence | — |
| food_bakery/red-velvet-cake.webp | রেড ভেলভেট কেক, ১ পাউন্ড | https://www.pexels.com/photo/31012883/ | Pexels licence | — |
| food_bakery/vanilla-cake.webp | ভ্যানিলা ক্রিম কেক, ১ পাউন্ড | https://www.pexels.com/photo/36673108/ | Pexels licence | — |
| food_bakery/cupcakes.webp | কাপকেক, ১২টির বক্স | https://www.pexels.com/photo/14522725/ | Pexels licence | — |
| food_bakery/choc-chip-cookies.webp | চকলেট চিপ কুকিজ | https://www.pexels.com/photo/39824907/ | Pexels licence | — |
| food_bakery/butter-cookies.webp | বাটার কুকিজ | https://www.pexels.com/photo/5884862/ | Pexels licence | — |
| food_bakery/nankhatai.webp | নানখাটাই | https://www.pexels.com/photo/39852864/ | Pexels licence | — |
| food_bakery/mango-pickle.webp | আমের আচার | https://www.pexels.com/photo/38521741/ | Pexels licence | — |
| food_bakery/olive-pickle.webp | জলপাইয়ের আচার | https://www.pexels.com/photo/1611560/ | Pexels licence | — |
| food_bakery/chilli-pickle.webp | মরিচের আচার | https://www.pexels.com/photo/16575686/ | Pexels licence | — |
| food_bakery/sundarban-honey.webp | সুন্দরবনের খলিশা ফুলের মধু | https://www.pexels.com/photo/35282122/ | Pexels licence | — |
| food_bakery/mustard-honey.webp | সরিষা ফুলের মধু, ৫০০ গ্রাম | https://www.pexels.com/photo/5634212/ | Pexels licence | — |
| food_bakery/cane-jaggery.webp | আখের গুড়, ৫০০ গ্রাম | https://www.pexels.com/photo/19123122/ | Pexels licence | — |
| food_bakery/jhalmuri.webp | ঝালমুড়ি মিক্স | https://www.pexels.com/photo/35213277/ | Pexels licence | — |
| food_bakery/singara.webp | সিঙ্গারা, ১০টি | https://www.pexels.com/photo/9027521/ | Pexels licence | — |
| food_bakery/potato-chips.webp | ঘরে বানানো আলুর চিপস | https://www.pexels.com/photo/32457159/ | Pexels licence | — |
| food_bakery/rasgulla.webp | রসগোল্লা | https://www.pexels.com/photo/8788869/ | Pexels licence | — |
| food_bakery/sandesh.webp | সন্দেশ | https://www.pexels.com/photo/4763839/ | Pexels licence | — |
| food_bakery/kalojam.webp | কালোজাম, ১ কেজি | https://www.pexels.com/photo/11887844/ | Pexels licence | — |

## books_stationery

| File | Sample | Source page | Licence | Source shop |
|---|---|---|---|---|
| books_stationery/spiral-notebook.webp | স্পাইরাল নোটবুক | https://www.pexels.com/photo/6991332/ | Pexels licence | — |
| books_stationery/hardcover-diary.webp | হার্ডকভার ডায়েরি | https://www.pexels.com/photo/8489932/ | Pexels licence | — |
| books_stationery/sketchbook.webp | স্কেচবুক, A4 | https://www.pexels.com/photo/6192327/ | Pexels licence | — |
| books_stationery/ballpen-pack.webp | বলপেন, ১০টির প্যাক | https://www.pexels.com/photo/983826/ | Pexels licence | — |
| books_stationery/gel-pen-set.webp | জেল পেন সেট, ১২ রং | https://www.pexels.com/photo/5706230/ | Pexels licence | — |
| books_stationery/fountain-pen.webp | ফাউন্টেন পেন | https://www.pexels.com/photo/7431849/ | Pexels licence | — |
| books_stationery/colour-pencils.webp | রং পেন্সিল, ২৪ রং | https://www.pexels.com/photo/19599848/ | Pexels licence | — |
| books_stationery/watercolour-set.webp | ওয়াটার কালার সেট, ২৪ রং | https://www.pexels.com/photo/25025731/ | Pexels licence | — |
| books_stationery/marker-set.webp | মার্কার সেট, ১২ রং | https://www.pexels.com/photo/5412231/ | Pexels licence | — |
| books_stationery/paint-brushes.webp | পেইন্ট ব্রাশ সেট, ৬টি | https://www.pexels.com/photo/8251147/ | Pexels licence | — |
| books_stationery/stapler.webp | স্টেপলার | https://www.pexels.com/photo/40180225/ | Pexels licence | — |
| books_stationery/sticky-notes.webp | স্টিকি নোট | https://www.pexels.com/photo/6991385/ | Pexels licence | — |
| books_stationery/file-folder.webp | ফাইল ফোল্ডার | https://www.pexels.com/photo/8947698/ | Pexels licence | — |
| books_stationery/calculator.webp | ক্যালকুলেটর | https://www.pexels.com/photo/7111494/ | Pexels licence | — |
| books_stationery/geometry-box.webp | জ্যামিতি বক্স | https://www.pexels.com/photo/5477716/ | Pexels licence | — |
| books_stationery/pencil-box.webp | টিনের পেন্সিল বক্স, রং পেন্সিলসহ | https://www.pexels.com/photo/532231/ | Pexels licence | — |
| books_stationery/pencil-eraser.webp | পেন্সিল, ইরেজার ও শার্পনার | https://www.pexels.com/photo/237414/ | Pexels licence | — |
| books_stationery/story-books.webp | গল্পের বই, ৫টির সেট | https://www.pexels.com/photo/32046500/ | Pexels licence | — |
| books_stationery/open-book.webp | ইংরেজি শেখার বই | https://www.pexels.com/photo/31056778/ | Pexels licence | — |
| books_stationery/colouring-book.webp | বাচ্চাদের রং করার বই | https://www.pexels.com/photo/8014295/ | Pexels licence | — |

## pharmacy

| File | Sample | Source page | Licence | Source shop |
|---|---|---|---|---|
| pharmacy/bp-monitor.webp | ডিজিটাল বিপি মেশিন | https://www.pexels.com/photo/8670204/ | Pexels licence | — |
| pharmacy/thermometer.webp | ডিজিটাল থার্মোমিটার | https://www.pexels.com/photo/29007236/ | Pexels licence | — |
| pharmacy/pulse-oximeter.webp | পালস অক্সিমিটার | https://www.pexels.com/photo/7580291/ | Pexels licence | — |
| pharmacy/stethoscope.webp | স্টেথোস্কোপ | https://www.pexels.com/photo/4386464/ | Pexels licence | — |
| pharmacy/surgical-mask.webp | সার্জিক্যাল মাস্ক, ৫০ পিস | https://www.pexels.com/photo/5040607/ | Pexels licence | — |
| pharmacy/kn95-mask.webp | KN95 মাস্ক, ১০ পিস | https://www.pexels.com/photo/6999572/ | Pexels licence | — |
| pharmacy/hand-sanitizer.webp | হ্যান্ড স্যানিটাইজার | https://www.pexels.com/photo/3962331/ | Pexels licence | — |
| pharmacy/bandage-strips.webp | ব্যান্ডেজ স্ট্রিপ, ১০০ পিস | https://www.pexels.com/photo/12625109/ | Pexels licence | — |
| pharmacy/bandage.webp | ক্রেপ ব্যান্ডেজ ও গজ | https://www.pexels.com/photo/40973227/ | Pexels licence | — |
| pharmacy/weighing-scale.webp | ওজন মাপার মেশিন | https://www.pexels.com/photo/6975463/ | Pexels licence | — |
| pharmacy/multivitamin.webp | মাল্টিভিটামিন, ৩০টি | https://www.pexels.com/photo/13787566/ | Pexels licence | — |
| pharmacy/fish-oil.webp | ফিশ অয়েল ক্যাপসুল, ৬০টি | https://www.pexels.com/photo/16776311/ | Pexels licence | — |
| pharmacy/vitamin-c.webp | ভিটামিন সি চুয়েবল ট্যাবলেট | https://www.pexels.com/photo/14027302/ | Pexels licence | — |
| pharmacy/baby-diaper.webp | বেবি ডায়াপার | https://www.pexels.com/photo/6849259/ | Pexels licence | — |
| pharmacy/sanitary-pad.webp | স্যানিটারি ন্যাপকিন, ১০টি | https://www.pexels.com/photo/3926746/ | Pexels licence | — |
| pharmacy/feeding-bottle.webp | ফিডার বোতল, ২৫০ মিলি | https://www.pexels.com/photo/374756/ | Pexels licence | — |
| pharmacy/toothbrush.webp | সফট টুথব্রাশ, ৪টির প্যাক | https://www.pexels.com/photo/6690823/ | Pexels licence | — |
| pharmacy/cotton-buds.webp | কটন বাড, ২০০ পিস | https://www.pexels.com/photo/6682955/ | Pexels licence | — |
| pharmacy/hand-wash.webp | হারবাল সাবান, ২টির সেট | https://www.pexels.com/photo/9475427/ | Pexels licence | — |

## home_decor

| File | Sample | Source page | Licence | Source shop |
|---|---|---|---|---|
| home_decor/cushion-covers.webp | কুশন কাভার, ৫টির সেট | https://www.pexels.com/photo/37023127/ | Pexels licence | — |
| home_decor/embroidered-cushion.webp | নকশি কুশন কাভার, ২টির সেট | https://www.pexels.com/photo/39333410/ | Pexels licence | — |
| home_decor/throw-blanket.webp | নিট থ্রো ব্ল্যাঙ্কেট | https://www.pexels.com/photo/14642652/ | Pexels licence | — |
| home_decor/cotton-bedsheet.webp | কটন বেডশিট সেট | https://www.pexels.com/photo/18084887/ | Pexels licence | — |
| home_decor/kantha-quilt.webp | প্যাচওয়ার্ক কাঁথা | https://www.pexels.com/photo/9890661/ | Pexels licence | — |
| home_decor/comforter.webp | কমফোর্টার | https://www.pexels.com/photo/30761844/ | Pexels licence | — |
| home_decor/wall-clock.webp | কাঠের দেয়াল ঘড়ি | https://www.pexels.com/photo/20050353/ | Pexels licence | — |
| home_decor/wall-frames.webp | ওয়াল ফ্রেম, ৪টির সেট | https://www.pexels.com/photo/9479072/ | Pexels licence | — |
| home_decor/round-mirror.webp | গোল দেয়াল আয়না | https://www.pexels.com/photo/37652240/ | Pexels licence | — |
| home_decor/table-lamp.webp | সিরামিক টেবিল ল্যাম্প | https://www.pexels.com/photo/37341520/ | Pexels licence | — |
| home_decor/fairy-lights.webp | স্টার ফেয়ারি লাইট, ১০ মিটার | https://www.pexels.com/photo/2563814/ | Pexels licence | — |
| home_decor/candle-set.webp | সুগন্ধি মোমবাতি, ৩টির সেট | https://www.pexels.com/photo/7004676/ | Pexels licence | — |
| home_decor/ceramic-vase.webp | সিরামিক ফুলদানি | https://www.pexels.com/photo/7119222/ | Pexels licence | — |
| home_decor/artificial-plant.webp | আর্টিফিশিয়াল প্ল্যান্ট, টবসহ | https://www.pexels.com/photo/17987132/ | Pexels licence | — |
| home_decor/jute-basket.webp | হাতে বোনা ঝুড়ি | https://www.pexels.com/photo/31390663/ | Pexels licence | — |
| home_decor/dinner-set.webp | সিরামিক ডিনার সেট, ১৮ পিস | https://www.pexels.com/photo/6794584/ | Pexels licence | — |
| home_decor/tea-cup-set.webp | কাপ-পিরিচ সেট, ৬ সেট | https://www.pexels.com/photo/13804084/ | Pexels licence | — |
| home_decor/terracotta.webp | মাটির ফুলদানি, ৩টির সেট | https://www.pexels.com/photo/8063848/ | Pexels licence | — |
