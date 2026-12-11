import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, StyleSheet, View } from 'react-native';
import { useCameraPermission } from 'react-native-vision-camera';

import { newRunEntry } from '@/runner/openResult';
import { useApp } from '@/state/appStore';
import { useCheckContext } from '@/state/context';
import { Button, Header, Screen, Section, Segmented, Text, radius, space, useTheme } from '@/ui';
import { TIERS } from '@/vision/deviceTier';

function Step({ n, title, body }: { n: number; title: string; body: string }) {
  const t = useTheme();
  return (
    <View style={styles.step} accessible accessibilityLabel={`Step ${n}. ${title}. ${body}`}>
      <View style={[styles.num, { borderColor: t.hairline }]}>
        <Text variant="label" tabular>
          {n}
        </Text>
      </View>
      <View style={styles.flex}>
        <Text variant="bodyStrong">{title}</Text>
        <Text variant="caption" tone="secondary">
          {body}
        </Text>
      </View>
    </View>
  );
}

export default function PreCheck() {
  const t = useTheme();
  const { deep } = useLocalSearchParams<{ deep?: string }>();
  const preferredDeep = useApp((s) => s.deepCheck);
  const setDeepCheck = useApp((s) => s.setDeepCheck);
  const [isDeep, setIsDeep] = useState(deep === '1' ? true : preferredDeep);
  const ctx = useCheckContext();
  const prefersCamera = useApp((s) => s.useCamera);
  const setUseCamera = useApp((s) => s.setUseCamera);
  const benchmark = useApp((s) => s.benchmark);
  const { hasPermission, requestPermission, canRequestPermission } = useCameraPermission();
  const [busy, setBusy] = useState(false);

  const tierBlocksCamera = benchmark?.tier === 'D';
  const camera = prefersCamera && hasPermission && !tierBlocksCamera;

  const start = () =>
    router.replace({
      pathname: '/check/run',
      params: { camera: camera ? '1' : '0', deep: isDeep ? '1' : '0', entry: newRunEntry() },
    });

  const onDurationChoice = (v: '60s' | '3m') => {
    const next = v === '3m';
    setIsDeep(next);
    if (deep !== '1') setDeepCheck(next);
  };

  const onCameraChoice = async (v: 'on' | 'off') => {
    if (v === 'off') return setUseCamera(false);
    if (tierBlocksCamera) {
      Alert.alert(
        'Camera unavailable',
        'This phone is too slow for live face tracking. Checks use reaction time and schedule.',
      );
      return;
    }
    setUseCamera(true);
    if (!hasPermission) {
      if (canRequestPermission) {
        setBusy(true);
        try {
          const granted = await requestPermission();
          setUseCamera(granted);
        } finally {
          setBusy(false);
        }
      } else {
        void Linking.openSettings();
      }
    }
  };

  return (
    <Screen
      header={
        <Header
          title={isDeep ? (deep === '1' ? '3-minute retest' : '3-minute check') : '60-second check'}
          onBack={() => router.back()}
        />
      }
      footer={<Button label="I'm ready" onPress={start} loading={busy} />}
    >
      <View style={styles.steps}>
        <Step
          n={1}
          title="Hold the phone at eye level"
          body="About a forearm away, face inside the oval, in even light. The screen turns white to light your face."
        />
        <Step
          n={2}
          title="Tap the moment the dot appears"
          body={`For ${isDeep ? 'almost three minutes' : '45 seconds'}, a dot appears at random intervals. Tap anywhere, as fast as you can. Don't tap early.`}
        />
        <Step
          n={3}
          title="Follow the corner targets"
          body="In the last 10 seconds, look at each target as it jumps. Tap filled dots only; let hollow rings pass."
        />
      </View>

      <Section title="Duration">
        <Segmented
          options={[
            { value: '60s', label: '60 seconds' },
            { value: '3m', label: '3 minutes' },
          ]}
          value={isDeep ? '3m' : '60s'}
          onChange={onDurationChoice}
          accessibilityLabel="Check duration"
        />
        <View style={[styles.note, { backgroundColor: t.surface }]}>
          <Text variant="caption" tone="secondary">
            {isDeep
              ? 'Higher precision (~55 taps, 3× eye data). Best for Duty sign-on or borderline results.'
              : 'Fast daily screen (~15 taps + 10 s eye tracking).'}
          </Text>
        </View>
        {prefersCamera && !hasPermission && !canRequestPermission && !tierBlocksCamera && (
          <Button
            label="Open system settings"
            variant="secondary"
            size="md"
            style={styles.settingsBtn}
            onPress={() => void Linking.openSettings()}
          />
        )}
      </Section>

      <Section title="Camera">
        <Segmented
          options={[
            { value: 'on', label: 'With camera' },
            { value: 'off', label: 'Without' },
          ]}
          value={camera ? 'on' : 'off'}
          onChange={onCameraChoice}
          accessibilityLabel="Camera"
        />
        <View style={[styles.note, { backgroundColor: t.surface }]}>
          <Text variant="caption" tone="secondary">
            {tierBlocksCamera
              ? 'This phone is too slow for live face tracking, so checks use reaction time and schedule.'
              : prefersCamera && !hasPermission
                ? canRequestPermission
                  ? 'Camera permission is needed for eye tracking.'
                  : 'Camera access is blocked. Enable it in system settings, or continue without.'
                : camera
                  ? `Eye tracking on device${benchmark ? ` · ${TIERS[benchmark.tier].label}` : ''}. Nothing is recorded.`
                  : 'Reaction time and schedule only.'}
            {!camera && ctx.mode === 'duty'
              ? ' In Duty mode, the best possible verdict without camera evidence is Caution.'
              : ''}
          </Text>
        </View>
        {prefersCamera && !hasPermission && !canRequestPermission && !tierBlocksCamera && (
          <Button
            label="Open system settings"
            variant="secondary"
            size="md"
            style={styles.settingsBtn}
            onPress={() => void Linking.openSettings()}
          />
        )}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  steps: { gap: space.xl, paddingTop: space.lg },
  step: { flexDirection: 'row', gap: space.lg },
  num: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: { marginTop: space.sm, padding: space.md, borderRadius: radius.md },
  settingsBtn: { marginTop: space.sm },
});
