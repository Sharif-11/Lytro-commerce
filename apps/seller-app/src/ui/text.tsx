import { createContext, useContext } from 'react';
import { Text as NativeText, type TextProps } from 'react-native';
import { withHang } from './hang';

/**
 * Every text the app draws (the owner, 2026-12-15: "there is such character clipping issues in many places"; fix it
 * app-wide). Android lays a line of text out a pixel narrower than it measured it, so the last word or letter breaks
 * onto a line that isn't shown: "৳149/মাস" lost মাস (G-05), "আপনার ক্রেডিট" lost ক্রেডিট (PL-02), "কনফার্ম বাকি" lost
 * বাকি (#494). A trailing space is measured but hangs past the line's end, so the words keep that pixel and nothing
 * moves, left, centred or right. Only the outermost text gets it: a span inside one (a bold word, the ৳ sign) never
 * does, or a sentence would gain a space mid-way. The lint (eslint.config.mjs) keeps react-native's Text out of the app.
 */
const InText = createContext(false);

/** react-native's Text, its words ending in the hanging space, and Android's simple line breaks, as the sketch's. */
export function Text(props: TextProps): React.JSX.Element {
  const nested = useContext(InText);
  if (nested) return <NativeText textBreakStrategy="simple" {...props} />;
  return (
    <InText.Provider value={true}>
      <NativeText textBreakStrategy="simple" {...props}>
        {withHang(props.children)}
      </NativeText>
    </InText.Provider>
  );
}
