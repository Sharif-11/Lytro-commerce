import type { ViewStyle } from 'react-native';
import { color } from '../../ui/theme';

/**
 * The five tabs' bar (the sketch's `nav`): surface-container, no line or shadow, 76dp over Android's own bar. One
 * definition, so a screen that hides it for a while (C-53's picking) puts the same one back.
 */
export function tabBarStyle(bottomInset: number): ViewStyle {
  return {
    backgroundColor: color.surfaceContainer,
    borderTopWidth: 0,
    elevation: 0,
    height: 76 + bottomInset,
    paddingBottom: bottomInset,
  };
}
