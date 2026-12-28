
// Sentry: el plugin solo se incluye si hay org/project (la subida de sourcemaps además necesita
// SENTRY_AUTH_TOKEN como secreto de EAS; nunca en git).
const sentryPlugin =
  process.env.SENTRY_ORG && process.env.SENTRY_PROJECT
    ? [
        [
          "@sentry/react-native/expo",
          { organization: process.env.SENTRY_ORG, project: process.env.SENTRY_PROJECT },
        ],
      ]
    : [];

// Google Maps: sin clave el módulo nativo no puede dibujar el mapa. Son claves distintas por plataforma,
// restringidas en Google Cloud al package/bundle ID. Cambiarlas requiere un build nuevo.
const androidGoogleMapsApiKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY;
const iosGoogleMapsApiKey = process.env.GOOGLE_MAPS_IOS_API_KEY;
const mapsPlugin =
  androidGoogleMapsApiKey || iosGoogleMapsApiKey
    ? [["react-native-maps", { androidGoogleMapsApiKey, iosGoogleMapsApiKey }]]
    : [];

// Push en Android (FCM): ruta a google-services.json. En EAS es una variable de tipo archivo.
const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;

export default {
  expo: {
    name: "Foreign",
    slug: "foreign",
    version: "1.0.0",
    orientation: "portrait",
    icon: "./assets/images/icon.png",
    // "mx.foreign.app" es el esquema al que regresa el login de Google (expo-auth-session usa <bundleId>:/oauthredirect).
    scheme: ["foreign", "mx.foreign.app"],
    userInterfaceStyle: "automatic",
    owner: "jpdessens",
    ios: {
      bundleIdentifier: "mx.foreign.app",
      usesAppleSignIn: true,
      // La app siempre es oscura: en modo claro, iOS ponía la hora y la batería en negro sobre negro.
      userInterfaceStyle: "dark",
      supportsTablet: true,
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
        NSLocationWhenInUseUsageDescription:
          "Foreign usa tu ubicación para mostrarte lugares y recomendaciones cerca de ti en el mapa.",
        NSCameraUsageDescription:
          "Foreign usa la cámara para que puedas tomar fotos para tu perfil y tus publicaciones.",
        NSPhotoLibraryUsageDescription:
          "Foreign accede a tus fotos para que puedas elegir imágenes para tu perfil y tus publicaciones.",
      },
      privacyManifests: {
        NSPrivacyAccessedAPITypes: [
          {
            NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryUserDefaults",
            NSPrivacyAccessedAPITypeReasons: ["CA92.1"],
          },
          {
            NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryFileTimestamp",
            NSPrivacyAccessedAPITypeReasons: ["C617.1"],
          },
          {
            NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryDiskSpace",
            NSPrivacyAccessedAPITypeReasons: ["E174.1"],
          },
          {
            NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategorySystemBootTime",
            NSPrivacyAccessedAPITypeReasons: ["35F9.1"],
          },
        ],
      },
    },
    android: {
      package: "mx.foreign.app",
      ...(googleServicesFile ? { googleServicesFile } : {}),
      permissions: [
        "ACCESS_COARSE_LOCATION",
        "ACCESS_FINE_LOCATION",
        "CAMERA",
      ],
      // Solo fotos: expo-image-picker usa el Photo Picker del sistema, así que no se necesita acceso
      // a toda la galería ni al micrófono. Se bloquean para que ninguna librería los vuelva a añadir
      // (Google Play exige formulario de declaración para READ_MEDIA_*).
      blockedPermissions: [
        "android.permission.READ_MEDIA_IMAGES",
        "android.permission.READ_MEDIA_VIDEO",
        "android.permission.READ_MEDIA_AUDIO",
        "android.permission.READ_EXTERNAL_STORAGE",
        "android.permission.WRITE_EXTERNAL_STORAGE",
        "android.permission.RECORD_AUDIO",
        "android.permission.SYSTEM_ALERT_WINDOW",
      ],
      adaptiveIcon: {
        foregroundImage: "./assets/images/adaptive-icon.png",
        monochromeImage: "./assets/images/adaptive-icon-mono.png",
        backgroundColor: "#1d1233",
      },
    },
    web: {
      bundler: "metro",
      // "single" solo para el recorrido de e2e-web: el mapa nativo no se puede prerenderizar.
      output: process.env.WEB_OUTPUT === "single" ? "single" : "static",
      favicon: "./assets/images/favicon.png",
    },
    plugins: [
      "expo-router",
      "expo-web-browser",
      "expo-apple-authentication",
      [
        "expo-notifications",
        {
          // Android solo usa la silueta: blanco sobre transparente.
          icon: "./assets/images/notification-icon.png",
          color: "#bb86fc",
        },
      ],
      [
        "expo-location",
        {
          locationWhenInUsePermission:
            "Foreign usa tu ubicación para mostrarte lugares y recomendaciones cerca de ti en el mapa.",
          // Solo ubicación en primer plano: sin "siempre", movimiento ni precisión temporal
          // (el plugin añadiría textos genéricos en inglés que la app nunca usa).
          locationAlwaysAndWhenInUsePermission: false,
          locationAlwaysPermission: false,
          motionUsagePermission: false,
          locationFullAccuracyPermission: false,
        },
      ],
      [
        "expo-camera",
        {
          cameraPermission:
            "Foreign usa la cámara para que puedas tomar fotos para tu perfil y tus publicaciones.",
          // Solo se toman fotos: sin micrófono ni grabación de audio.
          microphonePermission: false,
          recordAudioAndroid: false,
        },
      ],
      [
        "expo-image-picker",
        {
          photosPermission:
            "Foreign accede a tus fotos para que puedas elegir imágenes para tu perfil y tus publicaciones.",
          cameraPermission:
            "Foreign usa la cámara para que puedas tomar fotos para tu perfil y tus publicaciones.",
          microphonePermission: false,
        },
      ],
      // `npx expo install --fix` exige que estos dos plugins estén aquí: no puede editar este archivo.
      [
        "expo-splash-screen",
        {
          image: "./assets/images/splash-icon.png",
          imageWidth: 200,
          resizeMode: "contain",
          // Mismo fondo que la app (colors.background), para que no parpadee en blanco al abrir.
          backgroundColor: "#121212",
        },
      ],
      "expo-sqlite",
      ...mapsPlugin,
      ...sentryPlugin,
    ],
    experiments: {
      typedRoutes: true,
    },
    runtimeVersion: {
      policy: "appVersion",
    },
    updates: {
      url: "https://u.expo.dev/7e63cfef-2003-4bc5-b30b-abc44735a8a2",
      // Explícito (son los valores por defecto): busca al cargar y nunca bloquea el arranque
      // esperando un update; la política de descarga/recarga vive en services/updatesService.ts.
      checkAutomatically: "ON_LOAD",
      fallbackToCacheTimeout: 0,
    },
    extra: {
      // Se fija al publicar: `EXPO_UPDATE_CRITICAL=1 eas update ...` fuerza recarga inmediata.
      critical: process.env.EXPO_UPDATE_CRITICAL === "1",
      router: {
        origin: false,
      },
      eas: {
        projectId: "7e63cfef-2003-4bc5-b30b-abc44735a8a2",
      },
    },
  },
};
