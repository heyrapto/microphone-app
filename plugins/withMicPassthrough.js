const { withAndroidManifest, withInfoPlist } = require('expo/config-plugins');

const ANDROID_PERMISSIONS = [
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.BLUETOOTH_CONNECT',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_MICROPHONE',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.WAKE_LOCK',
];

const MICROPHONE_USAGE_DEFAULT =
  'Microphone access is required to capture your voice and stream it live to a Bluetooth speaker.';

function withMicPassthroughIos(config, options = {}) {
  return withInfoPlist(config, (mod) => {
    mod.modResults.NSMicrophoneUsageDescription =
      options.microphonePermission ||
      mod.modResults.NSMicrophoneUsageDescription ||
      MICROPHONE_USAGE_DEFAULT;

    const existingModes = Array.isArray(mod.modResults.UIBackgroundModes)
      ? mod.modResults.UIBackgroundModes
      : [];
    if (!existingModes.includes('audio')) {
      mod.modResults.UIBackgroundModes = [...existingModes, 'audio'];
    }

    return mod;
  });
}

function withMicPassthroughAndroid(config) {
  return withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    if (!manifest['uses-permission']) {
      manifest['uses-permission'] = [];
    }

    const existingPermissions = new Set(
      manifest['uses-permission']
        .map((item) => item?.$?.['android:name'])
        .filter(Boolean)
    );

    for (const permission of ANDROID_PERMISSIONS) {
      if (!existingPermissions.has(permission)) {
        manifest['uses-permission'].push({
          $: { 'android:name': permission },
        });
      }
    }

    const application = manifest.application?.[0];
    if (application) {
      if (!application.service) {
        application.service = [];
      }
      const serviceName = 'expo.modules.micpassthrough.PassthroughService';
      const hasService = application.service.some(
        (svc) => svc?.$?.['android:name'] === serviceName
      );
      if (!hasService) {
        application.service.push({
          $: {
            'android:name': serviceName,
            'android:exported': 'false',
            'android:foregroundServiceType': 'microphone',
          },
        });
      }
    }

    return mod;
  });
}

function withMicPassthrough(config, options = {}) {
  config = withMicPassthroughIos(config, options);
  config = withMicPassthroughAndroid(config);
  return config;
}

module.exports = withMicPassthrough;
