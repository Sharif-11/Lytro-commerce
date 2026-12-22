'use client';

import { type CSSProperties, type Ref, useRef, useState } from 'react';
import type { PublicProduct } from '@/lib/api/storefront-api';
import type { Words } from '@/lib/i18n/words';
import { galleryShapeOf } from '@/lib/product/designs';
import { Icon } from '../icon';

type Slide =
  | { kind: 'image'; main: string; thumbnail: string; designId: string | null }
  | { kind: 'video'; video: string; poster: string };

/** One design's cell in the row under the photo: its cover's place among the photos, its name ('' for none). */
export interface DesignCell {
  designId: string;
  at: number;
  thumbnail: string;
  name: string;
}

/**
 * ONE-ROW-DESIGNS (the owner, 2026-12-20: "option A, but don't give any title such as design"): for a product with
 * designs, the row under the photo IS the design picker -- one cell per design, ringed and ticked when picked, no title
 * over it; the cell whose photo is on show (not the picked one) is lightly outlined. `missing`: Order or Add to cart was
 * tapped with no design, so the row is ringed red (its error line is the page's, under it).
 */
export interface DesignRow {
  cells: DesignCell[];
  pickedId: string | undefined;
  missing: boolean;
  /** The error line under the row on a phone ("একটি ডিজাইন সিলেক্ট করুন"). */
  error: string;
  rowRef?: Ref<HTMLDivElement>;
  onPick: (cell: DesignCell) => void;
}

/** LND-01, PRD-11: the product's photos and its video, as the prototype's gallery lays them out: one large frame with
    dots on a phone (swipe or tap a dot), thumbnails beside it on a wide screen. It is circular (PD-5): past the last comes
    the first. Its frame takes the first photo's shape (PD-28), and on a computer the window's height (PD-18). A page that
    moves it -- a tapped photo card (PD-4) -- holds `index`; swiping only moves it, never choosing anything. */
export function Gallery({
  product,
  words,
  index: held,
  onIndex,
  badge = null,
  designs = null,
}: {
  product: PublicProduct;
  words: Words;
  index?: number;
  onIndex?: (next: number) => void;
  /** The one product page: its saving on the photo ("−13%"); null for none. */
  badge?: string | null;
  /** The one product page's design row (ONE-ROW-DESIGNS); null keeps the plain thumbnails. */
  designs?: DesignRow | null;
}) {
  const slides: Slide[] = [
    ...product.images.map((image) => ({
      kind: 'image' as const,
      main: image.urls.main,
      thumbnail: image.urls.thumbnail,
      designId: image.designId,
    })),
    ...(product.video
      ? [
          {
            kind: 'video' as const,
            video: product.video.urls.video,
            poster: product.video.urls.poster,
          },
        ]
      : []),
  ];
  const [own, setOwn] = useState(0);
  const index = held ?? own;
  const touchStart = useRef<number | null>(null);
  const current = slides[index];
  const videoIndex = slides.findIndex((slide) => slide.kind === 'video');
  const show = (next: number) => {
    const at = (next + slides.length) % slides.length;
    setOwn(at);
    onIndex?.(at);
  };
  const shape = galleryShapeOf(product);
  const frame = { aspectRatio: String(shape), '--ar': String(shape) } as CSSProperties;
  const label = (slide: Slide, at: number) =>
    slide.kind === 'video' ? words.t('video') : `${String(at + 1)} / ${String(slides.length)}`;
  const row = designs && designs.cells.length > 0 ? designs : null;
  // The design whose photo is on show, for the light outline while browsing.
  const shownDesign = current?.kind === 'image' ? current.designId : null;
  const poster = (at: number) => {
    const slide = slides[at];
    return slide?.kind === 'video' ? slide.poster : '';
  };

  return (
    <div className="gal">
      {/* First in the source, so a phone's reversed column shows it under the row; a computer says it in the buying
          column instead. */}
      {row?.missing ? (
        <div className="pp-cerr" role="alert">
          <Icon name="alert" />
          {row.error}
        </div>
      ) : null}
      {/* The thumbnail column is always there, as drawn: on a wide screen the gallery's grid keeps its first column
          for it, even for one photo. With designs it is the design picker (ONE-ROW-DESIGNS), with no title over it. */}
      {row ? (
        <div
          className={`thumbs pp-drow${row.missing ? ' bad' : ''}`}
          role="radiogroup"
          aria-label={product.name}
          ref={row.rowRef}
        >
          {row.cells.map((cell) => {
            const on = cell.designId === row.pickedId;
            const view = !on && cell.designId === shownDesign;
            return (
              <div key={cell.designId} className="pp-dcell">
                <button
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={cell.name || words.t('pd_photo', { n: cell.at + 1 })}
                  className={`pp-dbtn${on ? ' on' : ''}${view ? ' view' : ''}`}
                  onClick={() => {
                    row.onPick(cell);
                  }}
                >
                  <i style={{ backgroundImage: `url("${cell.thumbnail}")` }} />
                  <span className="tk">
                    <Icon name="check" />
                  </span>
                </button>
                {cell.name ? <span className="pname">{cell.name}</span> : null}
              </div>
            );
          })}
          {videoIndex >= 0 ? (
            <div className="pp-dcell">
              <button
                type="button"
                className={`pp-dbtn vid${index === videoIndex ? ' view' : ''}`}
                aria-label={words.t('video')}
                onClick={() => {
                  show(videoIndex);
                }}
              >
                <i style={{ backgroundImage: `url("${poster(videoIndex)}")` }} />
                <span className="pl">
                  <Icon name="play" />
                </span>
              </button>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="thumbs">
          {slides.map((slide, at) => (
            <button
              key={at}
              type="button"
              aria-label={label(slide, at)}
              aria-pressed={at === index}
              onClick={() => {
                show(at);
              }}
            >
              <i
                className={at === index ? 'on' : undefined}
                style={{
                  backgroundImage: `url("${slide.kind === 'video' ? slide.poster : slide.thumbnail}")`,
                }}
              />
            </button>
          ))}
        </div>
      )}
      <div className="gallery">
        <div
          className="main"
          style={frame}
          tabIndex={slides.length > 1 ? 0 : undefined}
          onKeyDown={(event) => {
            if (slides.length < 2) return;
            if (event.key === 'ArrowRight') show(index + 1);
            else if (event.key === 'ArrowLeft') show(index - 1);
          }}
          onTouchStart={(event) => {
            touchStart.current = event.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(event) => {
            const start = touchStart.current;
            const end = event.changedTouches[0]?.clientX;
            touchStart.current = null;
            if (start === null || end === undefined || slides.length < 2) return;
            if (Math.abs(end - start) < 40) return;
            show(end < start ? index + 1 : index - 1);
          }}
        >
          {current === undefined ? (
            <span className="ph">{Array.from(product.name.trim())[0]}</span>
          ) : current.kind === 'image' ? (
            <img src={current.main} alt={product.name} />
          ) : (
            <video
              src={current.video}
              poster={current.poster}
              controls
              playsInline
              preload="none"
            />
          )}
          {badge ? <span className="pp-badge">{badge}</span> : null}
          {/* The owner, 2026-12-20: "left and right scroll button to see every image without selecting. this is
              rotating" -- every photo and the video in turn, past the last the first; never a pick. */}
          {slides.length > 1 ? (
            <>
              <button
                type="button"
                className="pp-arw l"
                aria-label={words.t('photo_prev')}
                onClick={() => {
                  show(index - 1);
                }}
              >
                <Icon name="back" />
              </button>
              <button
                type="button"
                className="pp-arw r"
                aria-label={words.t('photo_next')}
                onClick={() => {
                  show(index + 1);
                }}
              >
                <Icon name="chev" />
              </button>
            </>
          ) : null}
          {/* The one product page: which photo of how many, as Bonik's gallery says it. */}
          {slides.length > 1 && current ? (
            <span className="pp-count">{label(current, index)}</span>
          ) : null}
          {videoIndex >= 0 && current?.kind !== 'video' ? (
            <button
              type="button"
              className="vid"
              onClick={() => {
                show(videoIndex);
              }}
            >
              <Icon name="play" />
              {words.t('video')}
            </button>
          ) : null}
          {slides.length > 1 ? (
            <div className="dots">
              {slides.map((slide, at) => (
                <button
                  key={at}
                  type="button"
                  aria-label={label(slide, at)}
                  onClick={() => {
                    show(at);
                  }}
                >
                  <i className={at === index ? 'on' : undefined} />
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
