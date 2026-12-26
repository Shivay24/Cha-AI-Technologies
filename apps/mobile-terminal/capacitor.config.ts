import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.chaai.forensicterminal',
  appName: 'Cha-AI Technologies',
  webDir: 'out',
  server: {
    url: 'https://cha-ai-technologies.pages.dev',
    cleartext: false,
    allowNavigation: [
      'https://cha-ai-technologies.pages.dev',
      'https://*.cha-ai-technologies.pages.dev',
      'https://cha-ai-technologies.onrender.com',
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
