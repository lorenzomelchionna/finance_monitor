import type { ConfigContext, ExpoConfig } from 'expo/config';

const font = (name: string) =>
  `./node_modules/@expo-google-fonts/hanken-grotesk/${name}/HankenGrotesk_${name}.ttf`;

// Android refuses plain http in release builds. Only a test build aimed at
// a server on this Mac needs it; the real one always speaks https.
const localServer = process.env.EXPO_PUBLIC_API_URL?.startsWith('http://') ?? false;

// Its own app on the phone: installed over the real one, a test build would
// find the saved password and send it to the test server.
const test = process.env.APP_VARIANT === 'test';

export default (_: ConfigContext): ExpoConfig => ({
  name: test ? 'Finance Monitor Test' : 'Finance Monitor',
  slug: 'finance-monitor',
  scheme: 'financemonitor',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  platforms: ['android'],
  android: {
    package: test ? 'dev.financemonitor.app.test' : 'dev.financemonitor.app',
    versionCode: 1,
    // The password lives in the keystore of this phone and must not travel
    // with a cloud backup.
    allowBackup: false,
    predictiveBackGestureEnabled: true,
    adaptiveIcon: {
      backgroundColor: '#0a0a0a',
      foregroundImage: './assets/android-icon-foreground.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    blockedPermissions: [
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
    ],
  },
  plugins: [
    'expo-router',
    ['expo-secure-store', { configureAndroidBackup: false }],
    [
      'expo-font',
      {
        android: {
          fonts: [
            {
              fontFamily: 'Hanken Grotesk',
              fontDefinitions: [
                { path: font('400Regular'), weight: 400 },
                { path: font('500Medium'), weight: 500 },
                { path: font('600SemiBold'), weight: 600 },
                { path: font('700Bold'), weight: 700 },
              ],
            },
          ],
        },
      },
    ],
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 160,
        backgroundColor: '#f4f4f4',
        dark: { image: './assets/splash-icon.png', backgroundColor: '#000000' },
      },
    ],
    ['expo-build-properties', { android: { usesCleartextTraffic: localServer } }],
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
});
