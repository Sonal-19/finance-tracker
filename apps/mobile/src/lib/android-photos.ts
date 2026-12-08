import { Directory, File, Paths, UploadType } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { Alert } from "react-native";

/**
 * Attachments on Android, where the iPhone's native modules (VisionKit, PhotosUI,
 * native upload) doesn't exist: the system Photo Picker / camera through
 * expo-image-picker, rotation through expo-image-manipulator, uploads through
 * expo-file-system. Photos live under Documents/receipts like on iOS, so the
 * outbox keeps working after a restart.
 */
const dir = () => {
  const d = new Directory(Paths.document, "receipts");
  if (!d.exists) d.create({ intermediates: true });
  return d;
};

/** A JPEG copy under Documents/receipts (the picker's cache file may go). */
async function keep(uri: string, rotate = 0): Promise<string> {
  const ctx = ImageManipulator.manipulate(uri);
  if (rotate) ctx.rotate(rotate);
  // Big phone photos: 2400 px is plenty for a bill and keeps uploads small.
  ctx.resize({ width: 2400 });
  const img = await (await ctx.renderAsync()).saveAsync({
    compress: 0.85,
    format: SaveFormat.JPEG,
  });
  const out = new File(
    dir(),
    `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`,
  );
  new File(img.uri).move(out);
  return out.uri;
}

async function take(from: "camera" | "library"): Promise<string | null> {
  // The camera opens through the system camera app (an intent), so SpentOwl
  // itself never holds the CAMERA permission.
  const opts: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["images"],
    quality: 1,
    exif: false,
  };
  const res =
    from === "camera"
      ? await ImagePicker.launchCameraAsync(opts)
      : await ImagePicker.launchImageLibraryAsync(opts);
  const asset = res.canceled ? null : res.assets[0];
  return asset ? keep(asset.uri) : null;
}

/** Take a photo or choose one (a Material dialog); null when cancelled. */
export function pickAndroidPhoto(): Promise<string | null> {
  return new Promise((resolve) => {
    const go = (from: "camera" | "library") => () =>
      take(from).then(resolve, (e: Error) => {
        Alert.alert("Couldn't add the photo", e.message);
        resolve(null);
      });
    Alert.alert(
      "Attach a bill or receipt",
      undefined,
      [
        { text: "Cancel", style: "cancel", onPress: () => resolve(null) },
        { text: "Take photo", onPress: go("camera") },
        { text: "Choose photo", onPress: go("library") },
      ],
      { cancelable: true, onDismiss: () => resolve(null) },
    );
  });
}

/** A quarter turn clockwise; the old file is removed. */
export async function rotateAndroid(uri: string): Promise<string> {
  const out = await keep(uri, 90);
  removeAndroidPhoto(uri);
  return out;
}

export function removeAndroidPhoto(uri: string) {
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {}
}

/** Multipart POST of a photo on disk; same answer shape as FtUpload.uploadFile. */
export async function uploadAndroid(
  url: string,
  headers: Record<string, string>,
  fields: Record<string, string>,
  uri: string,
  type: string,
): Promise<{ status: number; body: string }> {
  return new File(uri).upload(url, {
    httpMethod: "POST",
    uploadType: UploadType.MULTIPART,
    fieldName: "file",
    mimeType: type,
    headers,
    parameters: fields,
  });
}
