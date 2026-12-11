/// <reference types="node" />
import type { ConfigContext, ExpoConfig } from 'expo/config';

const IS_DEV = process.env.APP_VARIANT === 'development';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: IS_DEV ? 'Aluva (Dev)' : 'Aluva',
  slug: 'aluva',
  scheme: 'aluva',
  version: '0.2.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  backgroundColor: '#141414',
  ios: {
    bundleIdentifier: IS_DEV ? 'app.aluva.readiness.dev' : 'app.aluva.readiness',
    supportsTablet: true,
    deploymentTarget: '16.0',
    infoPlist: {
      NSCameraUsageDescription:
        'Aluva measures eyelid and gaze movement on-device during the 60-second check. No video is stored or sent. A five-number face-geometry profile stays on-device for Duty identity.',
    },
  },
  android: {
    package: IS_DEV ? 'app.aluva.readiness.dev' : 'app.aluva.readiness',
    versionCode: 2,
    permissions: ['android.permission.CAMERA'],
    // Release builds never touch the network; dev builds need it to reach Metro.
    // Brightness only overrides the window, so WRITE_SETTINGS is not needed.
    blockedPermissions: IS_DEV
      ? ['android.permission.RECORD_AUDIO', 'android.permission.WRITE_SETTINGS']
      : [
          'android.permission.RECORD_AUDIO',
          'android.permission.INTERNET',
          'android.permission.SYSTEM_ALERT_WINDOW',
          'android.permission.WRITE_SETTINGS',
        ],
    adaptiveIcon: {
      backgroundColor: '#141414',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    'expo-router',
    'expo-status-bar',
    [
      'expo-splash-screen',
      {
        backgroundColor: '#141414',
      },
    ],
    [
      'expo-font',
      {
        fonts: [
          './assets/fonts/Inter-Regular.ttf',
          './assets/fonts/Inter-Medium.ttf',
          './assets/fonts/Inter-SemiBold.ttf',
        ],
      },
    ],
    [
      'expo-build-properties',
      {
        android: {
          minSdkVersion: 28,
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
          buildArchs: ['arm64-v8a', 'armeabi-v7a'],
        },
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
});
