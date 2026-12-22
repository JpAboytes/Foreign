// Permisos mínimos para la revisión de App Store / Google Play: solo fotos, sin micrófono ni galería completa.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const config = require('../app.config.js').default.expo;

type PluginEntry = string | [string, Record<string, unknown>];

const pluginOptions = (name: string): Record<string, unknown> => {
  const entry = (config.plugins as PluginEntry[]).find((p) => (Array.isArray(p) ? p[0] : p) === name);
  return Array.isArray(entry) ? entry[1] : {};
};

describe('app.config.js: permisos mínimos', () => {
  it('no declara micrófono ni lectura de la galería en android.permissions', () => {
    const permissions: string[] = config.android.permissions;
    expect(permissions).not.toContain('RECORD_AUDIO');
    expect(permissions).not.toContain('READ_MEDIA_IMAGES');
    expect(permissions).not.toContain('android.permission.RECORD_AUDIO');
    expect(permissions).not.toContain('android.permission.READ_MEDIA_IMAGES');
  });

  it('bloquea los permisos heredados que no se usan', () => {
    const blocked: string[] = config.android.blockedPermissions;
    for (const name of [
      'RECORD_AUDIO',
      'READ_MEDIA_IMAGES',
      'READ_MEDIA_VIDEO',
      'READ_MEDIA_AUDIO',
      'READ_EXTERNAL_STORAGE',
      'WRITE_EXTERNAL_STORAGE',
      'SYSTEM_ALERT_WINDOW',
    ]) {
      expect(blocked).toContain(`android.permission.${name}`);
    }
  });

  it('no bloquea permisos que sí se usan', () => {
    const blocked: string[] = config.android.blockedPermissions;
    for (const name of ['CAMERA', 'ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'POST_NOTIFICATIONS', 'INTERNET', 'VIBRATE']) {
      expect(blocked).not.toContain(`android.permission.${name}`);
    }
  });

  it('desactiva el micrófono en expo-camera y expo-image-picker', () => {
    expect(pluginOptions('expo-camera').microphonePermission).toBe(false);
    expect(pluginOptions('expo-camera').recordAudioAndroid).toBe(false);
    expect(pluginOptions('expo-image-picker').microphonePermission).toBe(false);
  });

  it('expo-location solo pide ubicación en primer plano', () => {
    const location = pluginOptions('expo-location');
    expect(typeof location.locationWhenInUsePermission).toBe('string');
    expect(location.locationAlwaysAndWhenInUsePermission).toBe(false);
    expect(location.locationAlwaysPermission).toBe(false);
    expect(location.motionUsagePermission).toBe(false);
    expect(location.locationFullAccuracyPermission).toBe(false);
  });

  it('no define NSMicrophoneUsageDescription en infoPlist', () => {
    expect(config.ios.infoPlist.NSMicrophoneUsageDescription).toBeUndefined();
  });
});
