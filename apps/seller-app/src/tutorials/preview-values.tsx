import { View } from 'react-native';
import type { TutorialsView } from './model';
import { tutorialRows } from './rules';
import { TutorialPlayBody } from './screens/play';
import { TutorialsBody } from './screens/tutorials';

const nothing = (): void => undefined;

/** F-34's four parts as the sketch draws them: 2:05, 2:40, 3:12 and 2:55, the first two watched. */
const VIEW: TutorialsView = {
  parts: [
    { key: '01-shop-setup', watched: true, video: video(125) },
    { key: '02-categories', watched: true, video: video(160) },
    { key: '03-add-product', watched: false, video: video(192) },
    { key: '04-share-links', watched: false, video: video(175) },
  ],
  dismissed: [],
  playlistUrl: null,
};

function video(seconds: number): NonNullable<TutorialsView['parts'][number]['video']> {
  // No cover in the preview: the sketch's poster is the teal gradient.
  return { url: '', coverUrl: '', durationSeconds: seconds, version: 1 };
}

/**
 * LYTRO_PREVIEW builds only (compare/): F-34 with the sketch's four parts (the rest of the series is below the fold),
 * and F-35 playing part 3 at 1:13 of 3:12, its video a grey tile as the comparison draws the sketch's photo.
 */
export function TutorialsPreview(props: { id: 'F-34' | 'F-35' }): React.JSX.Element {
  if (props.id === 'F-35')
    return (
      <TutorialPlayBody
        part="3"
        name="প্রোডাক্ট যোগ"
        time={73}
        length={192}
        playing
        ended={false}
        frame={<View style={{ flex: 1, backgroundColor: '#e8efed' }} />}
        next={null}
        onToggle={nothing}
        onSeek={nothing}
        onAgain={nothing}
        onNext={nothing}
        onClose={nothing}
        onShare={nothing}
      />
    );
  const rows = tutorialRows(VIEW, 'bn').slice(0, 4);
  return (
    <TutorialsBody
      rows={rows.map((row) => ({ ...row, cover: null }))}
      playlistUrl={null}
      onPlay={nothing}
      onPlaylist={nothing}
    />
  );
}
