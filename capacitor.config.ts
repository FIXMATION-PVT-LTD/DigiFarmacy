import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.digifarmacy.app',
  appName: 'DigiFarmacy',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  },
  plugins: {
    InAppBilling: {
      publicKey: process.env.GOOGLE_PLAY_PUBLIC_KEY || '',
    }
  }
};

export default config;
