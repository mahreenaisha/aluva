import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, StyleSheet, Switch, View } from 'react-native';
import { useCameraPermission } from 'react-native-vision-camera';

import type { Mode } from '@/core/types';
import { useApp } from '@/state/appStore';
import { setDemoData } from '@/state/demoData';
import { deviceKey, getBaseline, resetBaseline } from '@/storage/baselineStore';
import { getIdentityProfile, resetIdentityProfile } from '@/storage/identityStore';
import { clearSessions } from '@/storage/sessionStore';
import { storage } from '@/storage/mmkv';
import { Divider, Header, Row, Screen, Section, Segmented, Text, space, useTheme } from '@/ui';
import { formatMs } from '@/ui/format';
import { TIERS } from '@/vision/deviceTier';

function SwitchRow({
  label,
  detail,
  value,
  onChange,
  onPress,
  disabled,
}: {
  label: string;
  detail?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  onPress?: () => void;
  disabled?: boolean;
}) {
  const t = useTheme();
  return (
    <Row
      label={label}
      detail={detail}
      onPress={onPress}
      right={
        <Switch
          value={value}
          onValueChange={onChange}
          disabled={disabled}
          accessibilityLabel={label}
          trackColor={{ true: t.primary, false: t.hairline }}
          thumbColor={t.bg}
          ios_backgroundColor={t.hairline}
        />
      }
    />
  );
}

export default function Settings() {
  const s = useApp();
  const [, rerender] = useState(0);
  const { hasPermission, canRequestPermission, requestPermission } = useCameraPermission();
  const tier = s.benchmark?.tier ?? 'A';
  const tierBlocksCamera = tier === 'D';
  const baseline = getBaseline(tier);
  const identity = getIdentityProfile();

  const cameraEnabled = s.useCamera && hasPermission && !tierBlocksCamera;
  const onToggleCamera = async (next: boolean) => {
    if (tierBlocksCamera) {
      Alert.alert(
        'Camera unavailable',
        'This phone is too slow for live face tracking. Checks use reaction time and schedule.',
      );
      return;
    }
    if (!next) {
      s.setUseCamera(false);
      return;
    }
    if (hasPermission) {
      s.setUseCamera(true);
      return;
    }
    if (canRequestPermission) {
      const granted = await requestPermission();
      s.setUseCamera(granted);
      return;
    }
    s.setUseCamera(true);
    void Linking.openSettings();
  };

  const confirm = (title: string, message: string, action: string, run: () => void) =>
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      { text: action, style: 'destructive', onPress: run },
    ]);

  return (
    <Screen header={<Header title="Settings" onBack={() => router.back()} />}>
      <Section title="Mode">
        <Segmented
          options={[
            { value: 'athlete', label: 'Athlete' },
            { value: 'duty', label: 'Duty' },
          ]}
          value={s.mode}
          onChange={(m: Mode) => s.setMode(m)}
          accessibilityLabel="Mode"
        />
      </Section>

      <Section title="Check">
        <Divider />
        <View style={styles.segRow}>
          <Text variant="label" tone="secondary">
            Default length
          </Text>
          <Segmented
            options={[
              { value: '60s', label: '60 seconds' },
              { value: '3m', label: '3 minutes' },
            ]}
            value={s.deepCheck ? '3m' : '60s'}
            onChange={(v) => s.setDeepCheck(v === '3m')}
            accessibilityLabel="Default check length"
          />
        </View>
        <Divider />
        <SwitchRow
          label="Use camera"
          detail={
            tierBlocksCamera
              ? 'This phone is too slow for live face tracking. Checks use reaction time and schedule.'
              : hasPermission
                ? 'Eye closure, microsleeps and head nods. Processed on device.'
                : canRequestPermission
                  ? 'Camera permission is needed for eye tracking. Tap to allow.'
                  : 'Camera access is blocked. Tap to open system settings.'
          }
          value={cameraEnabled}
          onChange={onToggleCamera}
          onPress={
            tierBlocksCamera || !hasPermission ? () => void onToggleCamera(true) : undefined
          }
          disabled={tierBlocksCamera}
        />
        <Divider />
        <SwitchRow
          label="Live telemetry strip"
          detail="Shows eye openness, confidence and last reaction time during the test"
          value={s.showHud}
          onChange={s.setShowHud}
        />
        <Divider />
      </Section>

      <Section title="This device">
        <Divider />
        <Row
          label="Performance tier"
          detail={
            s.benchmark
              ? `${TIERS[s.benchmark.tier].label}${s.benchmark.p90Ms != null ? ` · p90 ${Math.round(s.benchmark.p90Ms)} ms` : ''}`
              : 'Measured automatically during your first camera check'
          }
          value={s.benchmark ? s.benchmark.tier : '–'}
        />
        {s.benchmark && (
          <Row
            label="Re-measure on next check"
            onPress={() => {
              s.setBenchmark(null);
              Alert.alert('Done', 'The tier will be measured again during your next camera check.');
            }}
          />
        )}
        <Divider />
        <Row
          label="Reaction baseline"
          detail={
            baseline.calibrating
              ? `Calibrating: ${baseline.sessions} of 3 checks. Using a ${tier}-tier prior until then.`
              : `Faster half of recent checks on ${deviceKey}. Tired checks are left out.`
          }
          value={formatMs(baseline.baseMs)}
        />
        <Row
          label="Reset baseline"
          onPress={() =>
            confirm('Reset baseline?', 'Your personal reaction baseline on this phone starts over.', 'Reset', () => {
              resetBaseline();
              rerender((n) => n + 1);
            })
          }
        />
        <Divider />
        <Row
          label="Face profile"
          detail={
            identity
              ? `Enrolled on-device from ${identity.samples} frames (no photos stored)`
              : 'Enrolled automatically during your first live camera check'
          }
          value={identity ? 'Enrolled' : '–'}
        />
        {identity && (
          <Row
            label="Reset face profile"
            onPress={() =>
              confirm('Reset face profile?', 'Your next live camera check will re-enroll your facial geometry.', 'Reset', () => {
                resetIdentityProfile();
                rerender((n) => n + 1);
              })
            }
          />
        )}
        <Divider />
      </Section>

      <Section title="Demo">
        <Divider />
        <SwitchRow
          label="Demo data"
          detail="Populate Athlete and Duty screens with sample sleeps, shifts, and check history"
          value={s.demoData}
          onChange={(on) => setDemoData(on)}
        />
        <Divider />
      </Section>

      <Section title="Data">
        <Divider />
        <Row
          label="Delete all data"
          detail="Sessions, baseline, schedule and settings"
          onPress={() =>
            confirm('Delete everything?', 'This cannot be undone.', 'Delete', () => {
              clearSessions();
              storage.clearAll();
              s.resetAll();
              router.replace('/onboarding');
            })
          }
        />
        <Divider />
      </Section>

      <View style={styles.about}>
        <Text variant="caption" tone="tertiary" align="center">
          Aluva {Constants.expoConfig?.version ?? ''} · Works fully offline. No video leaves your
          phone. A screening aid, not a medical device.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  segRow: { gap: space.sm, paddingVertical: space.md },
  about: { paddingVertical: space.xxl },
});
