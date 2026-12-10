import { useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, View, type LayoutChangeEvent } from 'react-native';
import { dropIndex, type RowBox } from '../storefront/rules';

/**
 * E2 (F-24, G-37): a list whose rows are pressed and held, then dragged to a new place, as the sketch draws a lifted
 * row ("চেপে ধরে টেনে সরান"). A long press lifts the row; the finger moves it, the rows it passes make room, and letting
 * go hands the move to `onMove`. The page's scroll stops while a row is held (`onHolding`), so the finger moves the row.
 * React Native's own PanResponder and Animated: the app carries no gesture library.
 */
export function DragList<T>(props: {
  items: readonly T[];
  keyOf: (item: T) => string;
  /** One row; `lifted` while it is held (drawn raised, as G-37's sketch draws the row being moved). */
  render: (item: T, at: number, lifted: boolean) => React.ReactNode;
  onMove: (from: number, to: number) => void;
  /** A row held (true) or let go (false): the page stops and starts its scrolling. */
  onHolding?: (holding: boolean) => void;
  /** Nothing moves (a search typed, a save on its way). */
  disabled?: boolean;
  /** Whether a row can be lifted ("সব প্রোডাক্ট" never moves); every row by default. */
  canLift?: (item: T) => boolean;
  /** The space between rows, in dp, if any. */
  gap?: number;
}): React.JSX.Element {
  const boxes = useRef<RowBox[]>([]);
  const held = useRef<number | null>(null);
  // Whether the list took the finger over (it moved after the long press); a row let go unmoved is put back.
  const granted = useRef(false);
  const [heldAt, setHeldAt] = useState<number | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const dy = useRef(new Animated.Value(0)).current;
  const latest = useRef(props);
  latest.current = props;

  const release = (moved: boolean, distance: number): void => {
    const from = held.current;
    held.current = null;
    granted.current = false;
    setHeldAt(null);
    setTarget(null);
    dy.setValue(0);
    latest.current.onHolding?.(false);
    if (from === null || !moved) return;
    const to = dropIndex(boxes.current, from, distance);
    if (to !== from) latest.current.onMove(from, to);
  };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponderCapture: () => held.current !== null,
        onMoveShouldSetPanResponderCapture: () => held.current !== null,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          granted.current = true;
        },
        onPanResponderMove: (_, gesture) => {
          const from = held.current;
          if (from === null) return;
          dy.setValue(gesture.dy);
          setTarget(dropIndex(boxes.current, from, gesture.dy));
        },
        onPanResponderRelease: (_, gesture) => {
          release(true, gesture.dy);
        },
        onPanResponderTerminate: () => {
          release(false, 0);
        },
      }),
    // `release` reads the latest props through a ref; the responder is made once.
    [dy],
  );

  const lift = (at: number): void => {
    if (latest.current.disabled) return;
    const item = latest.current.items[at];
    if (item === undefined || latest.current.canLift?.(item) === false) return;
    held.current = at;
    dy.setValue(0);
    setHeldAt(at);
    setTarget(at);
    latest.current.onHolding?.(true);
  };

  const gap = props.gap ?? 0;
  const heldBox = heldAt === null ? undefined : boxes.current[heldAt];
  const room = (heldBox?.height ?? 0) + gap;

  return (
    <View {...responder.panHandlers}>
      {props.items.map((item, at) => {
        const lifted = heldAt === at;
        // The rows between where the held row was and where it would land step aside by its height.
        let shift = 0;
        if (heldAt !== null && target !== null && !lifted) {
          if (heldAt < target && at > heldAt && at <= target) shift = -room;
          if (heldAt > target && at < heldAt && at >= target) shift = room;
        }
        return (
          <Animated.View
            key={props.keyOf(item)}
            onLayout={(event: LayoutChangeEvent) => {
              const { y, height } = event.nativeEvent.layout;
              boxes.current[at] = { y, height };
            }}
            style={[
              gap > 0 && at > 0 ? { marginTop: gap } : null,
              lifted
                ? { transform: [{ translateY: dy }], zIndex: 2, elevation: 6 }
                : shift !== 0
                  ? { transform: [{ translateY: shift }] }
                  : null,
            ]}
          >
            <Held
              onLongPress={() => {
                lift(at);
              }}
              disabled={props.disabled === true}
              onEnd={() => {
                if (held.current !== null && !granted.current) release(false, 0);
              }}
            >
              {props.render(item, at, lifted)}
            </Held>
          </Animated.View>
        );
      })}
    </View>
  );
}

/** A row's long press, which lifts it; a short tap still reaches what the row holds (its switch, its open). */
function Held(props: {
  onLongPress: () => void;
  disabled: boolean;
  /** The finger lifted from the row (a row held but never moved goes back). */
  onEnd: () => void;
  children: React.ReactNode;
}): React.JSX.Element {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const clear = (): void => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
  };
  return (
    <View
      onTouchStart={(event) => {
        if (props.disabled) return;
        start.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY };
        timer.current = setTimeout(() => {
          timer.current = null;
          props.onLongPress();
        }, LONG_PRESS_MS);
      }}
      onTouchMove={(event) => {
        const from = start.current;
        if (!from || !timer.current) return;
        // A finger that moves before the press is long scrolls the page, as a list does.
        if (
          Math.abs(event.nativeEvent.pageX - from.x) > SLOP ||
          Math.abs(event.nativeEvent.pageY - from.y) > SLOP
        )
          clear();
      }}
      onTouchEnd={() => {
        clear();
        props.onEnd();
      }}
      onTouchCancel={clear}
    >
      {props.children}
    </View>
  );
}

/** Android's own long press. */
const LONG_PRESS_MS = 400;
/** How far a finger may wander, in dp, and still be pressing. */
const SLOP = 8;
