import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { useCameraPermission } from 'react-native-vision-camera';

import type { Mode } from '@/core/types';
import { useApp } from '@/state/appStore';
import { Button, Header, Icon, Screen, Text, radius, space, useTheme, type IconName } from '@/ui';

const enter = FadeIn.duration(240).reduceMotion(ReduceMotion.System);

function Choice({
  title,
  body,
  selected,
  onPress,
}: {
  title: string;
  body: string;
  selected: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${title}. ${body}`}
      style={[
        styles.choice,
        {
          borderColor: selected ? t.primary : t.hairline,
          borderWidth: selected ? 1.5 : StyleSheet.hairlineWidth * 2,
        },
      ]}
    >
      <View style={styles.flex}>
        <Text variant="bodyStrong">{title}</Text>
        <Text variant="caption" tone="secondary">
          {body}
        </Text>
      </View>
      <View
        style={[
          styles.radio,
          { borderColor: selected ? t.primary : t.textTertiary },
          selected && { backgroundColor: t.primary },
        ]}
      >
        {selected && <Icon name="check" size={14} color={t.onPrimary} strokeWidth={2.4} />}
      </View>
    </Pressable>
  );
}

function Point({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.point}>
      <Icon name={icon} size={20} />
      <Text variant="body" style={styles.flex}>
        {text}
      </Text>
    </View>
  );
}

export default function Onboarding() {
  const t = useTheme();
  const complete = useApp((s) => s.completeOnboarding);
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState<Mode>('athlete');
  const { hasPermission, requestPermission, canRequestPermission } = useCameraPermission();

  const finish = (useCamera: boolean) => {
    complete(mode, useCamera);
    router.replace('/');
  };

  const dots = (
    <View style={styles.dots} accessibilityLabel={`Step ${step + 1} of 3`}>
      {[0, 1, 2].map((i) => (
        <View
          key={i}
          style={[styles.dot, { backgroundColor: i === step ? t.primary : t.hairline }]}
        />
      ))}
    </View>
  );

  let body: React.ReactNode;
  let footer: React.ReactNode;

  if (step === 0) {
    body = (
      <>
        <Text variant="title" accessibilityRole="header">
          Know when your brain is ready.
        </Text>
        <Text variant="body" tone="secondary">
          Aluva combines your sleep and schedule with a 60-second reaction and eye check. Choose
          how you will use it. You can switch any time.
        </Text>
        <View style={styles.choices} accessibilityRole="radiogroup">
          <Choice
            title="Athlete"
            body="Push, hold or deload. Finds your daily peak training window."
            selected={mode === 'athlete'}
            onPress={() => setMode('athlete')}
          />
          <Choice
            title="Duty"
            body="Fit-for-duty check for pilots, drivers and shift crews."
            selected={mode === 'duty'}
            onPress={() => setMode('duty')}
          />
        </View>
      </>
    );
    footer = <Button label="Continue" onPress={() => setStep(1)} />;
  } else if (step === 1) {
    body = (
      <>
        <Text variant="title" accessibilityRole="header">
          No video ever leaves your phone.
        </Text>
        <View style={styles.points}>
          <Point icon="camera" text="The front camera measures blinks, eye closure and head position, on device, in real time." />
          <Point icon="camera-off" text="Frames are analysed and discarded immediately. Nothing is recorded or uploaded." />
          <Point icon="lock" text="A five-number face-geometry profile stays on this phone for Duty identity. No photo is stored." />
          <Point icon="info" text="Aluva is a screening aid, not a medical device. Follow your operator's fatigue rules." />
        </View>
      </>
    );
    footer = <Button label="Continue" onPress={() => setStep(2)} />;
  } else {
    body = (
      <>
        <Text variant="title" accessibilityRole="header">
          Camera, optional.
        </Text>
        <Text variant="body" tone="secondary">
          With the camera, Aluva catches microsleeps and heavy eyelids that reaction time alone can
          miss. Without it, checks use reaction time and your schedule
          {mode === 'duty' ? ', and Duty mode can show at best Caution.' : '.'}
        </Text>
      </>
    );
    footer = hasPermission ? (
      <Button label="Continue" onPress={() => finish(true)} />
    ) : (
      <>
        <Button
          label={canRequestPermission ? 'Allow camera' : 'Open system settings'}
          onPress={async () => {
            if (!canRequestPermission) {
              void Linking.openSettings();
              return;
            }
            const granted = await requestPermission();
            finish(granted);
          }}
        />
        <Button label="Not now" variant="ghost" onPress={() => finish(false)} />
      </>
    );
  }

  return (
    <Screen
      header={
        step > 0 ? <Header onBack={() => setStep(step - 1)} /> : <View style={styles.navSpacer} />
      }
      footer={footer}
    >
      <View style={styles.top}>{dots}</View>
      <Animated.View key={step} entering={enter} style={styles.body}>
        {body}
      </Animated.View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  navSpacer: { height: 52 },
  top: { paddingTop: space.sm, paddingBottom: space.xxl },
  dots: { flexDirection: 'row', gap: space.xs },
  dot: { width: 22, height: 3, borderRadius: 2 },
  body: { gap: space.lg },
  choices: { gap: space.md, marginTop: space.md },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.md,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  points: { gap: space.xl, marginTop: space.sm },
  point: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
});
