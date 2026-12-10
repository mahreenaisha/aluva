import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type TextStyle,
} from 'react-native';

import { radius, space, Text, useTheme, type TextVariant } from '@/ui';
import type { Tone } from '@/ui/components/Text';

import { GLOSSARY, type TermId } from './glossary';

interface Anchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Tip extends Anchor {
  title: string;
  body: string;
}

const TermTipContext = createContext<((tip: Tip) => void) | null>(null);

/** One explanation at a time, drawn above the screen so a scroll view cannot clip it. */
export function TermTips({ children }: { children: ReactNode }) {
  const [tip, setTip] = useState<Tip | null>(null);
  const show = useCallback((next: Tip) => setTip(next), []);
  return (
    <TermTipContext.Provider value={show}>
      {children}
      <TipCard tip={tip} onClose={() => setTip(null)} />
    </TermTipContext.Provider>
  );
}

function TipCard({ tip, onClose }: { tip: Tip | null; onClose: () => void }) {
  const t = useTheme();
  const { width: screenW, height: screenH } = useWindowDimensions();
  if (!tip) return null;
  const cardW = Math.min(280, screenW - 32);
  const left = Math.min(Math.max(16, tip.x + tip.width / 2 - cardW / 2), screenW - 16 - cardW);
  const below = tip.y + tip.height + 8;
  const placeAbove = below > screenH - 132 && tip.y > 132;
  const position = placeAbove
    ? { bottom: screenH - tip.y + 8, left, width: cardW }
    : { top: below, left, width: cardW };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close explanation"
      />
      <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
        <View
          style={[styles.card, position, { backgroundColor: t.bg, borderColor: t.hairline }]}
          accessibilityRole="summary"
          accessibilityLabel={`${tip.title}. ${tip.body}`}
        >
          <Text variant="bodyStrong">{tip.title}</Text>
          <Text variant="body" tone="secondary">
            {tip.body}
          </Text>
        </View>
      </View>
    </Modal>
  );
}

export function Term({
  id,
  children,
  variant = 'caption',
  tone = 'secondary',
  inline = false,
}: {
  id: TermId;
  children?: string;
  variant?: TextVariant;
  tone?: Tone;
  /** Use inside another Text, for a word in the middle of a sentence. */
  inline?: boolean;
}) {
  const entry = GLOSSARY[id];
  const label = children ?? entry.title;
  const t = useTheme();
  const showTip = useContext(TermTipContext);
  const [own, setOwn] = useState<Tip | null>(null);
  const blockRef = useRef<ComponentRef<typeof Pressable>>(null);
  const inlineRef = useRef<ComponentRef<typeof Text>>(null);
  const underline = useMemo<TextStyle>(
    () => ({
      textDecorationLine: 'underline',
      textDecorationStyle: 'dotted',
      textDecorationColor: t.textTertiary,
    }),
    [t.textTertiary],
  );

  const openFrom = (
    node: {
      measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void;
    } | null,
  ) => {
    if (!node) return;
    node.measureInWindow((x, y, width, height) => {
      const tip = { title: entry.title, body: entry.body, x, y, width, height };
      if (showTip) showTip(tip);
      else setOwn(tip);
    });
  };

  if (inline) {
    return (
      <Text
        ref={inlineRef}
        variant={variant}
        tone={tone}
        style={underline}
        onPress={() => openFrom(inlineRef.current)}
        suppressHighlighting
        accessibilityRole="button"
        accessibilityLabel={entry.title}
        accessibilityHint={entry.body}
      >
        {label}
      </Text>
    );
  }

  return (
    <>
      <Pressable
        ref={blockRef}
        onPress={() => openFrom(blockRef.current)}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={entry.title}
        accessibilityHint={entry.body}
        collapsable={false}
      >
        <Text variant={variant} tone={tone} style={underline}>
          {label}
        </Text>
      </Pressable>
      {!showTip && <TipCard tip={own} onClose={() => setOwn(null)} />}
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    gap: space.xs,
  },
});
