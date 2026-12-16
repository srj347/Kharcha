import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

import { listBillPhotoPaths } from '@/db/bills.repo';
import { CameraPermissionError } from '@/features/payments/payment-attachments';
import { createId } from '@/shared/utils/id';

// Bill photos live in Documents/bill-photos/. The database keeps the path
// relative to Documents: the absolute app folder changes between installs
// and updates.
const ROOT = 'bill-photos';

export enum PhotoSource {
  Camera = 'camera',
  Photos = 'photos',
}

// Opens the camera or the photo library. Returns the photo, or null when
// the user cancels.
export async function pickBillPhoto(source: PhotoSource): Promise<string | null> {
  if (source === PhotoSource.Camera) {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new CameraPermissionError();
  }
  // Full size: small print reads better.
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: 'images', quality: 0.8 };
  const result = source === PhotoSource.Camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) return null;
  return result.assets[0]?.uri ?? null;
}

// Copies a picked photo into the app. Returns its path for the database.
export async function storeBillPhoto(uri: string): Promise<string> {
  const folder = new Directory(Paths.document, ROOT);
  folder.create({ intermediates: true, idempotent: true });
  const fileName = `${createId()}.jpg`;
  await new File(uri).copy(new File(folder, fileName));
  return `${ROOT}/${fileName}`;
}

export function billPhotoFile(path: string): File {
  return new File(Paths.document, ...path.split('/'));
}

export function deleteBillPhoto(path: string | null): void {
  if (!path) return;
  try {
    const file = billPhotoFile(path);
    if (file.exists) file.delete();
  } catch (error: unknown) {
    console.warn('[bill] could not delete the photo', error);
  }
}

// Deletes photo files that no saved bill uses: a bill deleted from a list
// or by Undo, or an editor that closed when the app was killed. Runs once
// at app start, before any bill editor is open.
export function removeUnusedBillPhotos(): void {
  try {
    const folder = new Directory(Paths.document, ROOT);
    if (!folder.exists) return;
    const used = new Set(listBillPhotoPaths());
    for (const entry of folder.list()) {
      if (entry instanceof File && !used.has(`${ROOT}/${entry.name}`)) entry.delete();
    }
  } catch (error: unknown) {
    console.warn('[bill] could not clean up the photos', error);
  }
}
