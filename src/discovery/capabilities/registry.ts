export type CapabilityId =
  | "push-notifications"
  | "in-app-purchases"
  | "revenuecat"
  | "react-native-iap"
  | "apple-auth"
  | "google-auth"
  | "location"
  | "camera"
  | "microphone"
  | "image-picker"
  | "media-library"
  | "analytics"
  | "crash-reporting"
  | "advertising"
  | "account-login"
  | "backend-network";

export interface CapabilityDefinition {
  id: CapabilityId;
  label: string;
  /** npm package names whose presence in dependencies counts as "installed". */
  packageNames: string[];
  /** Patterns matched against source file text to detect an import/require of this capability. */
  importPatterns: RegExp[];
  /** Patterns matched against source file text to detect an actual call site (stronger than import). */
  usagePatterns: RegExp[];
  /** Expo config plugin names (as they appear in the resolved config's `plugins` array) that configure this capability. */
  expoPlugins?: string[];
  /** iOS Info.plist keys whose presence counts as "configured". */
  iosPermissionKeys?: string[];
  /** Android manifest permission strings whose presence counts as "configured". */
  androidPermissions?: string[];
}

export const CAPABILITY_REGISTRY: CapabilityDefinition[] = [
  {
    id: "push-notifications",
    label: "Push notifications",
    packageNames: ["expo-notifications", "react-native-push-notification", "@react-native-firebase/messaging"],
    importPatterns: [/from ["']expo-notifications["']/, /require\(["']expo-notifications["']\)/, /from ["']react-native-push-notification["']/],
    usagePatterns: [/Notifications\.(scheduleNotificationAsync|requestPermissionsAsync|getExpoPushTokenAsync)/],
    expoPlugins: ["expo-notifications"],
  },
  {
    id: "in-app-purchases",
    label: "In-app purchases",
    packageNames: ["expo-in-app-purchases", "react-native-iap"],
    importPatterns: [/from ["']expo-in-app-purchases["']/, /from ["']react-native-iap["']/],
    usagePatterns: [/InAppPurchases\.(connectAsync|purchaseItemAsync)/, /RNIap\.(initConnection|requestPurchase)/],
  },
  {
    id: "revenuecat",
    label: "RevenueCat",
    packageNames: ["react-native-purchases"],
    importPatterns: [/from ["']react-native-purchases["']/, /require\(["']react-native-purchases["']\)/],
    usagePatterns: [/Purchases\.(configure|getOfferings|purchasePackage)/],
  },
  {
    id: "react-native-iap",
    label: "React Native IAP",
    packageNames: ["react-native-iap"],
    importPatterns: [/from ["']react-native-iap["']/],
    usagePatterns: [/(initConnection|requestPurchase|getProducts)\(/],
  },
  {
    id: "apple-auth",
    label: "Apple authentication",
    packageNames: ["expo-apple-authentication", "@invertase/react-native-apple-authentication"],
    importPatterns: [/from ["']expo-apple-authentication["']/],
    usagePatterns: [/AppleAuthentication\.(signInAsync|isAvailableAsync)/],
    expoPlugins: ["expo-apple-authentication"],
  },
  {
    id: "google-auth",
    label: "Google authentication",
    packageNames: ["expo-auth-session", "@react-native-google-signin/google-signin"],
    importPatterns: [/from ["']@react-native-google-signin\/google-signin["']/, /from ["']expo-auth-session\/providers\/google["']/],
    usagePatterns: [/GoogleSignin\.(configure|signIn)/],
  },
  {
    id: "location",
    label: "Location",
    packageNames: ["expo-location", "react-native-geolocation-service"],
    importPatterns: [/from ["']expo-location["']/],
    usagePatterns: [/Location\.(getCurrentPositionAsync|watchPositionAsync|requestForegroundPermissionsAsync)/],
    expoPlugins: ["expo-location"],
    iosPermissionKeys: ["NSLocationWhenInUseUsageDescription", "NSLocationAlwaysAndWhenInUseUsageDescription"],
    androidPermissions: ["android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION"],
  },
  {
    id: "camera",
    label: "Camera",
    packageNames: ["expo-camera"],
    importPatterns: [/from ["']expo-camera["']/],
    usagePatterns: [/Camera\.(requestCameraPermissionsAsync|takePictureAsync)/, /<CameraView/],
    expoPlugins: ["expo-camera"],
    iosPermissionKeys: ["NSCameraUsageDescription"],
    androidPermissions: ["android.permission.CAMERA"],
  },
  {
    id: "microphone",
    label: "Microphone",
    packageNames: ["expo-av"],
    importPatterns: [/from ["']expo-av["']/],
    usagePatterns: [/Audio\.(requestPermissionsAsync|Recording)/],
    iosPermissionKeys: ["NSMicrophoneUsageDescription"],
    androidPermissions: ["android.permission.RECORD_AUDIO"],
  },
  {
    id: "image-picker",
    label: "Image picker",
    packageNames: ["expo-image-picker"],
    importPatterns: [/from ["']expo-image-picker["']/],
    usagePatterns: [/ImagePicker\.(launchImageLibraryAsync|launchCameraAsync)/],
    expoPlugins: ["expo-image-picker"],
  },
  {
    id: "media-library",
    label: "Media library",
    packageNames: ["expo-media-library"],
    importPatterns: [/from ["']expo-media-library["']/],
    usagePatterns: [/MediaLibrary\.(saveToLibraryAsync|createAssetAsync)/],
    expoPlugins: ["expo-media-library"],
    iosPermissionKeys: ["NSPhotoLibraryUsageDescription"],
    androidPermissions: ["android.permission.READ_EXTERNAL_STORAGE"],
  },
  {
    id: "analytics",
    label: "Analytics",
    packageNames: ["expo-firebase-analytics", "@react-native-firebase/analytics", "@amplitude/react-native", "posthog-react-native"],
    importPatterns: [/from ["']@react-native-firebase\/analytics["']/, /from ["']posthog-react-native["']/],
    usagePatterns: [/(analytics\(\)\.logEvent|posthog\.capture)\(/],
  },
  {
    id: "crash-reporting",
    label: "Crash reporting",
    packageNames: ["@sentry/react-native", "@react-native-firebase/crashlytics"],
    importPatterns: [/from ["']@sentry\/react-native["']/, /from ["']@react-native-firebase\/crashlytics["']/],
    usagePatterns: [/Sentry\.(init|captureException)/, /crashlytics\(\)\.(recordError|log)/],
  },
  {
    id: "advertising",
    label: "Advertising",
    packageNames: ["react-native-google-mobile-ads", "expo-ads-admob"],
    importPatterns: [/from ["']react-native-google-mobile-ads["']/],
    usagePatterns: [/(BannerAd|InterstitialAd|RewardedAd)\.(createForAdRequest|show)/],
  },
  {
    id: "account-login",
    label: "Account / login",
    packageNames: ["expo-auth-session", "firebase", "@react-native-firebase/auth"],
    importPatterns: [/from ["']@react-native-firebase\/auth["']/, /from ["']expo-auth-session["']/],
    usagePatterns: [/(signInWithEmailAndPassword|createUserWithEmailAndPassword)\(/],
  },
  {
    id: "backend-network",
    label: "Backend / network usage",
    packageNames: ["axios", "graphql-request", "@apollo/client"],
    importPatterns: [/from ["']axios["']/, /from ["']@apollo\/client["']/],
    usagePatterns: [/fetch\(|axios\.(get|post|put|delete)\(/],
  },
];
