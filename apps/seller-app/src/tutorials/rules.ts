import { SERIES, WATCHED_SHARE, type SeriesPart, type TutorialsView } from './model';

/** Bangla digits as Latin ones (the app writes every number in Latin digits: "৬ক" is "6ক"). */
function latin(text: string): string {
  return text.replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x09e6));
}

/** A part's number in the language shown, in Latin digits: "3", "6ক" (Bangla) or "6a" (English). */
export function partNumber(part: SeriesPart, language: 'bn' | 'en'): string {
  return language === 'bn' ? latin(part.part.bn) : part.part.en;
}

/** A length or a moment as m:ss ("3:12", "0:07"), whole seconds, never below zero. */
export function lengthText(seconds: number): string {
  const whole = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
  const minutes = Math.floor(whole / 60);
  return `${String(minutes)}:${String(whole % 60).padStart(2, '0')}`;
}

/** One row of F-34: the part with its file, or "শিগগিরই" while it has none (a greyed row that doesn't open). */
export interface TutorialRow {
  key: string;
  part: string;
  name: string;
  /** m:ss, or null while the part has no file. */
  length: string | null;
  cover: string | null;
  watched: boolean;
  playable: boolean;
}

/**
 * F-34's rows: every part in the series' order (§7.49), its number and name in the language shown, its length and
 * cover when it has a file, and whether this person watched it. A part the server doesn't list yet shows as coming.
 */
export function tutorialRows(view: TutorialsView, language: 'bn' | 'en'): TutorialRow[] {
  return SERIES.map((part) => {
    const item = view.parts.find((each) => each.key === part.key);
    const video = item?.video ?? null;
    return {
      key: part.key,
      part: partNumber(part, language),
      name: part.name[language],
      length: video ? lengthText(video.durationSeconds) : null,
      cover: video ? video.coverUrl : null,
      watched: item?.watched === true,
      playable: video !== null,
    };
  });
}

/** How many parts with a file this person hasn't watched (the web's "৫টি নতুন" on Menu's row). */
export function newCount(view: TutorialsView): number {
  return view.parts.filter((part) => part.video !== null && !part.watched).length;
}

/** §7.49: a video counts as watched once it has played to the end or past 90% of its length. */
export function countsAsWatched(time: number, length: number, ended: boolean): boolean {
  if (ended) return true;
  return length > 0 && time >= length * WATCHED_SHARE;
}

/** The next part after this one that has a file, for the end of a video ("পরের ভিডিও"); null at the end. */
export function nextPlayable(view: TutorialsView, key: string): SeriesPart | null {
  const at = SERIES.findIndex((part) => part.key === key);
  if (at < 0) return null;
  return (
    SERIES.slice(at + 1).find((part) =>
      view.parts.some((item) => item.key === part.key && item.video !== null),
    ) ?? null
  );
}

/** The share of the video played, 0 to 1, for the progress bar. */
export function progressOf(time: number, length: number): number {
  if (!(length > 0)) return 0;
  return Math.min(1, Math.max(0, time / length));
}

/** A media link as the player loads it: the server's own address, or one on the dashboard's host when it is a path. */
export function mediaUrl(url: string, host: string): string {
  return url.startsWith('/') ? `${host.replace(/\/+$/, '')}${url}` : url;
}

/** One part by its key, or undefined for a key that isn't in the series. */
export function seriesPart(key: string): SeriesPart | undefined {
  return SERIES.find((part) => part.key === key);
}

/** The view with one part ticked as watched (the web marks it at once, then reads again). */
export function markedWatched(view: TutorialsView, key: string): TutorialsView {
  return {
    ...view,
    parts: view.parts.map((part) => (part.key === key ? { ...part, watched: true } : part)),
  };
}

/**
 * The player's page: the video filling a 9:16 frame, playing inline with its sound, and posting its time, length and
 * state to the app (the chrome is drawn natively, F-35). `command` messages from the app play, pause or seek it.
 */
export function playerPage(src: string, poster: string): string {
  const quote = (text: string): string => JSON.stringify(text).replace(/</g, '\\u003c');
  return `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><style>html,body{margin:0;height:100%;background:#000;overflow:hidden}video{width:100%;height:100%;object-fit:cover;display:block}</style></head><body><video id="v" playsinline webkit-playsinline autoplay preload="metadata"></video><script>(function(){var v=document.getElementById('v');v.poster=${quote(poster)};v.src=${quote(src)};function post(kind){if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(JSON.stringify({type:kind,time:v.currentTime||0,length:isFinite(v.duration)?v.duration:0,playing:!v.paused&&!v.ended,ended:v.ended}));}}['timeupdate','play','pause','ended','loadedmetadata'].forEach(function(e){v.addEventListener(e,function(){post(e);});});v.addEventListener('click',function(){if(v.paused){v.play();}else{v.pause();}});window.lytroPlayer=function(c){if(c.type==='toggle'){if(v.paused||v.ended){v.play();}else{v.pause();}}if(c.type==='seek'){v.currentTime=c.time;v.play();}};})();true;</script></body></html>`;
}

/** What the player's page posts: the time, the length and whether it plays or ended. */
export interface PlayerTick {
  type: string;
  time: number;
  length: number;
  playing: boolean;
  ended: boolean;
}

/** The page's message read, or null for anything else. */
export function readTick(data: string): PlayerTick | null {
  try {
    const value = JSON.parse(data) as Partial<PlayerTick>;
    if (typeof value.type !== 'string' || typeof value.time !== 'number') return null;
    return {
      type: value.type,
      time: value.time,
      length: typeof value.length === 'number' ? value.length : 0,
      playing: value.playing === true,
      ended: value.ended === true,
    };
  } catch {
    return null;
  }
}
