import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import coin from '../../assets/credit/credit-coin.png';
import { T } from '../hub/ui/kit';

/**
 * The credit icon, option A (docs/CREDIT-ICON.md; the owner chose it 2026-12-11): the amber Lytro coin, drawn from
 * docs/brand/lytro-credit-coin.svg (assets/credit/credit-coin.png, 144 px). It goes before a credit NUMBER, never in
 * place of the word in a sentence; full colour on any background, the hero's teal included.
 */
export function CreditCoin(props: {
  size: number;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  return (
    <View style={[{ width: props.size, height: props.size }, props.style]}>
      <Image
        source={coin}
        style={{ width: props.size, height: props.size }}
        accessibilityIgnoresInvertColors
        accessible={false}
      />
    </View>
  );
}

/**
 * A ledger line's figure as the sketch's history draws it: its sign, the coin, the number ("−[coin]2,775"); the coin
 * 1dp from the sign and 2dp from the number, as `.amt .ci-ic`.
 */
export function CreditFigure(props: {
  /** `signedFigure()`'s "−2,775", "+5,000" or "120". */
  figure: string;
  size: number;
  textSize: number;
  color: string;
  weight?: 400 | 500 | 600 | 700;
  /** In place of the history's spacing: a button's coin sits 5dp from its number (`.ci-btn`). */
  coinStyle?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  const sign = /^[+−-]/.test(props.figure) ? props.figure.slice(0, 1) : '';
  const number = props.figure.slice(sign.length);
  return (
    <View style={styles.row}>
      {sign ? (
        <T size={props.textSize} weight={props.weight ?? 700} color={props.color}>
          {sign}
        </T>
      ) : null}
      <CreditCoin size={props.size} style={props.coinStyle ?? styles.figureCoin} />
      <T size={props.textSize} weight={props.weight ?? 700} color={props.color}>
        {number}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  figureCoin: { marginLeft: 1, marginRight: 2 },
});
