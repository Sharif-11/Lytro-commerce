import { StyleSheet, Text, View } from 'react-native';
import { ui } from './theme';

/**
 * The sketch's screen heading: `oHead` on the sign-in and sign-up screens (14px above, the lead at 1.5), and the
 * smaller one under a plain bar (C-05: 8px above, the lead at the phone's 1.45).
 */
export function Head(props: {
  title: string;
  lead?: string;
  under?: 'brand' | 'bar';
}): React.JSX.Element {
  const underBar = props.under === 'bar';
  return (
    <View style={underBar ? styles.underBar : styles.underBrand}>
      <Text textBreakStrategy="simple" style={ui.title}>
        {props.title}
      </Text>
      {props.lead ? (
        <Text
          textBreakStrategy="simple"
          style={[ui.lead, styles.lead, underBar && styles.leadTight]}
        >
          {props.lead}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  underBrand: { paddingTop: 14, paddingHorizontal: 20 },
  underBar: { paddingTop: 8, paddingHorizontal: 20 },
  lead: { marginTop: 6 },
  leadTight: { lineHeight: 21.03 },
});
