/** PLAY-RELEASE-PLAN §2: only the download from download.lytro.app sells plans, credits or add-ons; Play's never does. */
export function sellsIn(channel: 'play' | 'direct'): boolean {
  return channel !== 'play';
}
