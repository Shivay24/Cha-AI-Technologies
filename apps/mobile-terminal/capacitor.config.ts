import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.chaai.forensicterminal',
  appName: 'Cha-AI PMS Tech',
  webDir: 'out',
  server: {
    url: 'https://cha-ai-technologies-tchs.vercel.app',
    cleartext: false,
    allowNavigation: [
      'cha-ai-technologies-tchs.vercel.app',
      'quant-engine-final.vercel.app',
      '*.supabase.co'
    ]
  },
  plugins: {
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert']
    }
  },
  android: {
    allowMixedContent: false
  }
};

export default config;
