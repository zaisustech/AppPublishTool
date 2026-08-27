import analytics from "@react-native-firebase/analytics";

export function trackScreenView(screen: string) {
  analytics().logEvent("screen_view", { screen });
}
