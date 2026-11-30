import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/icon';
import { useShell } from '@/shell/shell-context';
import type { ProductDetail } from '@/types/product';

/** A video's length as the sketch writes it: "0:24". */
function lengthOf(durationMs: number): string {
  const seconds = Math.round(durationMs / 1000);
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`;
}

/** One picture the page can show large: a photo, or the video (its poster until played). */
type Slide =
  | { kind: 'photo'; id: string; main: string; thumbnail: string; name: string }
  | { kind: 'video'; id: string; video: string; poster: string; name: string };

/**
 * The product's pictures (TENANT-DASHBOARD-DESIGN §7.50b, the sketch's `oe-pd`): one large photo, 300 px tall and edge
 * to edge on a phone, square on a computer, with "1 / 4" on it; the thumbnails under it pick which, the video marked.
 * Without a photo or a video, a tile "ছবি দিন" opens the editor for whoever may edit; nothing for anyone else.
 */
export function ProductHero({
  product,
  mayEdit,
}: {
  product: ProductDetail;
  mayEdit: boolean;
}): React.JSX.Element | null {
  const { t } = useTranslation('shop');
  const { slug } = useShell();
  const [at, setAt] = useState(0);
  // A design by the seller's name for it, else its number (as the share sheet names it).
  const designOf = (imageId: string): string | null => {
    const design = product.designs.find((each) => each.photoIds.includes(imageId));
    return design ? design.name || t('psDesignN', { n: design.number }) : null;
  };
  const slides: Slide[] = [
    ...product.images.map((image, index): Slide => ({
      kind: 'photo',
      id: image.id,
      main: image.urls.main,
      thumbnail: image.urls.thumbnail,
      name:
        designOf(image.id) ?? (index === 0 ? t('ppFirstPhoto') : t('ppPhotoN', { n: index + 1 })),
    })),
    ...(product.video
      ? [
          {
            kind: 'video' as const,
            id: product.video.id,
            video: product.video.urls.video,
            poster: product.video.urls.poster,
            name:
              product.video.durationMs === null
                ? t('ppVideo')
                : t('ppVideoLength', { length: lengthOf(product.video.durationMs) }),
          },
        ]
      : []),
  ];

  if (slides.length === 0) {
    return mayEdit ? (
      <Link
        to="/$shop/products/$productId/edit"
        params={{ shop: slug, productId: product.id }}
        className="flex h-[120px] flex-col items-center justify-center gap-1.5 rounded-card border-[1.5px] border-dashed border-line-strong bg-surface text-[15px] font-medium text-primary no-underline"
      >
        <Icon name="camera" size={22} />
        {t('ppAddPhotos')}
      </Link>
    ) : null;
  }

  const shown = slides[Math.min(at, slides.length - 1)] ?? slides[0];
  return (
    <div data-testid="pd-photos" className="flex flex-col">
      <div className="relative -mx-4 h-[300px] overflow-hidden bg-neutral-100 group-first/pd:-mt-4 sm:-mx-6 sm:group-first/pd:-mt-6 lg:mx-0 lg:aspect-square lg:h-auto lg:rounded-card lg:group-first/pd:mt-0">
        {shown?.kind === 'video' ? (
          <video
            key={shown.id}
            src={shown.video}
            poster={shown.poster}
            controls
            playsInline
            preload="none"
            aria-label={shown.name}
            className="block size-full bg-black object-cover"
          />
        ) : shown ? (
          <img src={shown.main} alt={shown.name} className="block size-full object-cover" />
        ) : null}
        <span className="num absolute right-3 bottom-3 rounded-full bg-[rgba(16,32,31,.72)] px-2.5 py-1 text-[13px] font-semibold text-white">
          {`${String(Math.min(at, slides.length - 1) + 1)} / ${String(slides.length)}`}
        </span>
      </div>
      {slides.length > 1 ? (
        <div
          // A strip that scrolls sideways is reached by keyboard too (axe: scrollable-region-focusable).
          tabIndex={0}
          role="group"
          aria-label={t('mmTitle')}
          className="mt-2.5 flex gap-2 overflow-x-auto pb-0.5"
        >
          {slides.map((slide, index) => (
            <button
              key={slide.id}
              type="button"
              aria-label={slide.name}
              aria-pressed={index === at}
              onClick={() => {
                setAt(index);
              }}
              className={[
                'relative size-[60px] flex-none overflow-hidden rounded-[10px] border-2 bg-neutral-100',
                index === at ? 'border-primary' : 'border-transparent',
              ].join(' ')}
            >
              <img
                src={slide.kind === 'video' ? slide.poster : slide.thumbnail}
                alt=""
                className="block size-full object-cover"
              />
              {slide.kind === 'video' ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-0 grid place-items-center bg-black/30 text-white"
                >
                  <Icon name="play" size={20} />
                </span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
