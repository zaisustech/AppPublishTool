import { Camera } from "expo-camera";

export async function requestCameraAccess() {
  await Camera.requestCameraPermissionsAsync();
}
