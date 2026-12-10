import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { RootParams } from '../../hub/hub-context';
import { Btn } from '../../hub/ui/kit';
import { Lead, Page } from '../../settings/kit';
import { PAPERS, type Paper } from '../paper';
import { kindOf } from '../printers';
import { savedPrinter } from '../print-job';
import { PAPER_WORDS, PaperChoice } from '../ui';
import { pw } from '../words';

/** The paper a printer's name suggests before the seller picks: a roll printer's 58 mm, else the 3 × 3 sticker. */
export function guessPaper(name: string): Paper {
  return kindOf(name) === 'roll' ? 'roll58' : '33';
}

/**
 * C-55: the paper, not the printer's language (SA-21): stickers 2 × 3 or 3 × 3 inches, or a 58 or 80 mm roll. The
 * phone remembers it with the printer once the test print comes out right (C-56).
 */
export function PrinterPaperScreen(): React.JSX.Element {
  const navigation = useNavigation<NavigationProp<RootParams>>();
  const route = useRoute<RouteProp<RootParams, 'PrinterPaper'>>();
  const { address, name } = route.params;
  const [paper, setPaper] = useState<Paper>(route.params.paper ?? guessPaper(name));
  useEffect(() => {
    if (route.params.paper) return;
    void savedPrinter().then((saved) => {
      if (saved?.address === address) setPaper(saved.paper);
    });
  }, [address, route.params.paper]);
  return (
    <PaperBody
      name={name}
      paper={paper}
      onPaper={setPaper}
      onTest={() => {
        navigation.navigate('PrinterTest', { address, name, paper });
      }}
    />
  );
}

/** C-55 as drawn, from its values alone. */
export function PaperBody(props: {
  name: string;
  paper: Paper;
  onPaper: (paper: Paper) => void;
  onTest: () => void;
  onBack?: () => void;
}): React.JSX.Element {
  return (
    <Page
      title={pw('paperTitle')}
      {...(props.onBack ? { onBack: props.onBack } : {})}
      foot={<Btn label={pw('testPrint')} onPress={props.onTest} style={styles.wide} />}
    >
      <Lead bottom={12}>{pw('paperLead', { name: props.name })}</Lead>
      <View>
        {PAPERS.map((each) => (
          <PaperChoice
            key={each}
            on={props.paper === each}
            title={pw(PAPER_WORDS[each][0])}
            sub={pw(PAPER_WORDS[each][1])}
            onPress={() => {
              props.onPaper(each);
            }}
          />
        ))}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({ wide: { flex: 1 } });
