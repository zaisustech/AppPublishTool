import Purchases from "react-native-purchases";

export function initPurchases(apiKey: string) {
  Purchases.configure({ apiKey });
}
