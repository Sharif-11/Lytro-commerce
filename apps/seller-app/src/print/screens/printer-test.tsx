import {
  StackActions,
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHub, type RootParams } from '../../hub/hub-context';
import { AppBar, Btn, Note, T } from '../../hub/ui/kit';
import { color, HANG } from '../../ui/theme';
import { printFailure } from '../failure';
import { TestLabel, type LabelView } from '../label';
import type { Paper } from '../paper';
import { keepPrinter, printLabels, tagOf } from '../print-job';
import { afterTest, firstTest, type TestAnswer, type TestRun } from '../setup';
import { LabelFrame } from '../ui';
import { pw } from '../words';

/** Where the test stands: being sent, asked about, sent again the other way, or failed twice (check the printer). */
export type TestPhase = 'sending' | 'asking' | 'again' | 'check' | 'failed';

/** The test label's size on screen: the sketch's 190dp square for 3 × 3, the rest to their shape. */
export function testLabelSize(paper: Paper): { width: number; height: number } {
  if (paper === '23') return { width: Math.round((190 * 2) / 3), height: 190 };
  if (paper === 'roll58') return { width: 170, height: 170 };
  return { width: 190, height: 190 };
}

/** The paper as the test label names it ("3 × 3 ইঞ্চি", "রোল 58 mm"). */
export function testPaperName(paper: Paper): string {
  return paper === '23'
    ? pw('size23')
    : paper === '33'
      ? pw('size33')
      : paper === 'roll58'
        ? pw('paperRoll58')
        : pw('paperRoll80');
}

/**
 * C-56: the test print (SA-21). It goes in the paper's language as the page opens; then the seller says how it came out.
 * ঠিক আছে keeps the printer, its paper and that language; লেখা ভাঙা বা কাটা goes back to the paper (C-55); কিছুই বের
 * হয়নি sends it once more in the other language, and nothing again asks the seller to check the printer.
 */
export function PrinterTestScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<NavigationProp<RootParams>>();
  const route = useRoute<RouteProp<RootParams, 'PrinterTest'>>();
  const { address, name, paper } = route.params;
  const [run, setRun] = useState<TestRun>(() => firstTest(paper));
  const [phase, setPhase] = useState<TestPhase>('sending');
  const [error, setError] = useState<string | null>(null);
  const label = useRef<LabelView | null>(null);
  const sentOnce = useRef(false);

  const send = (next: TestRun, after: TestPhase): void => {
    const tag = tagOf(label.current);
    setPhase('sending');
    setError(null);
    printLabels(tag === null ? [] : [tag], { address, paper: next.paper, language: next.language })
      .then(() => {
        setPhase(after);
      })
      .catch((failure: unknown) => {
        setError(printFailure(failure));
        setPhase('failed');
      });
  };

  /** Back to the print page that asked for a printer (or wherever finding one began). */
  const backToPrint = (): void => {
    const routes = navigation.getState().routes;
    const at = routes.map((each) => each.name).lastIndexOf('PrinterFind');
    const count = at >= 0 ? routes.length - at : 2;
    navigation.dispatch(StackActions.pop(count));
  };

  const answer = (said: TestAnswer): void => {
    const next = afterTest(run, said);
    if (next.kind === 'keep') {
      void keepPrinter({ address, name, paper: next.paper, language: next.language }).then(() => {
        hub.toast(pw('printerSaved', { name }));
        backToPrint();
      });
    } else if (next.kind === 'paper') {
      navigation.goBack();
    } else if (next.kind === 'again') {
      setRun(next.run);
      send(next.run, 'again');
    } else {
      setPhase('check');
    }
  };

  return (
    <TestBody
      shopName={hub.me?.tenant?.shopName ?? ''}
      paper={paper}
      phase={phase}
      error={error}
      viewRef={(view) => {
        label.current = view;
      }}
      onLaidOut={() => {
        if (sentOnce.current) return;
        sentOnce.current = true;
        send(run, 'asking');
      }}
      onBack={() => {
        navigation.goBack();
      }}
      onAnswer={answer}
      onRetry={() => {
        const first = firstTest(paper);
        setRun(first);
        send(first, 'asking');
      }}
      onOtherPrinter={backToFind(navigation)}
    />
  );
}

/** "অন্য প্রিন্টার সিলেক্ট করুন": back to the printers (C-54). */
function backToFind(navigation: NavigationProp<RootParams>): () => void {
  return () => {
    const routes = navigation.getState().routes;
    const at = routes.map((each) => each.name).lastIndexOf('PrinterFind');
    navigation.dispatch(StackActions.pop(at >= 0 ? routes.length - 1 - at : 2));
  };
}

/** C-56 as drawn, from its values alone. */
export function TestBody(props: {
  shopName: string;
  paper: Paper;
  phase: TestPhase;
  error: string | null;
  viewRef?: (view: LabelView | null) => void;
  onLaidOut?: () => void;
  onBack: () => void;
  onAnswer: (answer: TestAnswer) => void;
  onRetry: () => void;
  onOtherPrinter: () => void;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const size = testLabelSize(props.paper);
  const { phase } = props;
  const failed = phase === 'check' || phase === 'failed';
  const footBottom = 30 + insets.bottom - Math.min(insets.bottom, 20);
  return (
    <View style={styles.screen}>
      <AppBar title={pw('testTitle')} onBack={props.onBack} />
      <View style={styles.labelRow}>
        <LabelFrame>
          <View onLayout={props.onLaidOut}>
            <TestLabel
              title={pw('testLabelHead')}
              boxLine={pw('testLabelBox')}
              shopName={props.shopName}
              paperName={testPaperName(props.paper)}
              width={size.width}
              height={size.height}
              viewRef={props.viewRef}
            />
          </View>
        </LabelFrame>
      </View>
      {phase === 'sending' ? (
        <View style={styles.sending}>
          <ActivityIndicator color={color.primary} />
          <T size={14} color={color.onSurfaceVariant}>
            {pw('sending')}
          </T>
        </View>
      ) : failed ? (
        <Note kind="err" icon="warn">
          {phase === 'check' ? pw('checkPrinter') : (props.error ?? pw('cantConnect'))}
        </Note>
      ) : (
        <>
          <T size={18} weight={700} style={styles.question}>
            {phase === 'again' ? pw('testAgainSent') : `${pw('testQuestion')}${HANG}`}
          </T>
          <T size={13.5} color={color.onSurfaceVariant} style={styles.line}>
            {pw('testLine')}
          </T>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              props.onAnswer('nothing');
            }}
            hitSlop={8}
            style={styles.nothing}
          >
            <T size={14} weight={600} color={color.primary} clip>
              {pw('testNothing')}
            </T>
          </Pressable>
        </>
      )}
      <View style={[styles.foot, { bottom: footBottom }]}>
        {failed ? (
          <>
            <Btn label={pw('testRetry')} onPress={props.onRetry} />
            <Btn tone="outline" label={pw('otherPrinter')} onPress={props.onOtherPrinter} />
          </>
        ) : (
          <>
            <Btn
              label={pw('testOk')}
              disabled={phase === 'sending'}
              onPress={() => {
                props.onAnswer('ok');
              }}
            />
            <Btn
              tone="outline"
              label={pw('testBroken')}
              disabled={phase === 'sending'}
              onPress={() => {
                props.onAnswer('broken');
              }}
            />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  labelRow: { alignItems: 'center', marginTop: 6, marginBottom: 14 },
  question: { textAlign: 'center', paddingHorizontal: 24 },
  line: { textAlign: 'center', paddingHorizontal: 28, paddingTop: 6 },
  nothing: { alignSelf: 'center', marginTop: 14, paddingVertical: 8, paddingHorizontal: 10 },
  sending: { flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' },
  foot: { position: 'absolute', left: 16, right: 16, gap: 6 },
});
