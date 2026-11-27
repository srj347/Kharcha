import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';

import { addPaymentAttachment, deletePaymentAttachment, listPaymentAttachments } from '@/db/payment-methods.repo';
import type { PaymentAttachment } from '@/db/types';
import { createId } from '@/shared/utils/id';

// Attachment files live in Documents/payment-attachments/<method id>/. The
// database keeps the path relative to Documents: the absolute app folder
// changes between installs and updates.
const ROOT = 'payment-attachments';

export enum AttachmentSource {
  Camera = 'camera',
  Photos = 'photos',
  Files = 'files',
}

interface Picked {
  uri: string;
  name: string;
  mimeType: string;
}

function extensionOf(name: string, mimeType: string): string {
  const fromName = /\.([a-z0-9]{1,5})$/i.exec(name)?.[1];
  if (fromName) return fromName.toLowerCase();
  if (mimeType === 'application/pdf') return 'pdf';
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/heic') return 'heic';
  return 'jpg';
}

async function pick(source: AttachmentSource): Promise<Picked[]> {
  if (source === AttachmentSource.Files) {
    const result = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], multiple: true, copyToCacheDirectory: true });
    if (result.canceled) return [];
    return result.assets.map((asset) => ({ uri: asset.uri, name: asset.name, mimeType: asset.mimeType ?? 'application/octet-stream' }));
  }
  if (source === AttachmentSource.Camera) {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new CameraPermissionError();
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: 'images', quality: 0.8, allowsMultipleSelection: source === AttachmentSource.Photos };
  const result = source === AttachmentSource.Camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) return [];
  return result.assets.map((asset, index) => ({
    uri: asset.uri,
    name: asset.fileName ?? `Photo ${index + 1}.jpg`,
    mimeType: asset.mimeType ?? 'image/jpeg',
  }));
}

export class CameraPermissionError extends Error {
  constructor() {
    super('Camera access is off for Kharcha.');
    this.name = 'CameraPermissionError';
  }
}

// Picks files and copies them into the app. Returns the new attachments
// (none when the user cancels).
export async function addAttachments(methodId: string, source: AttachmentSource): Promise<PaymentAttachment[]> {
  const picked = await pick(source);
  if (picked.length === 0) return [];
  const folder = new Directory(Paths.document, ROOT, methodId);
  folder.create({ intermediates: true, idempotent: true });
  const added: PaymentAttachment[] = [];
  for (const item of picked) {
    const id = createId();
    const fileName = `${id}.${extensionOf(item.name, item.mimeType)}`;
    await new File(item.uri).copy(new File(folder, fileName));
    added.push(addPaymentAttachment({ id, methodId, name: item.name, mimeType: item.mimeType, path: `${ROOT}/${methodId}/${fileName}` }));
  }
  return added;
}

export function attachmentFile(attachment: Pick<PaymentAttachment, 'path'>): File {
  return new File(Paths.document, ...attachment.path.split('/'));
}

export function isImage(attachment: Pick<PaymentAttachment, 'mimeType'>): boolean {
  return attachment.mimeType.startsWith('image/');
}

// Opens the share sheet for one file (WhatsApp, AirDrop, Save to Files…).
export async function shareAttachment(attachment: PaymentAttachment): Promise<void> {
  await Sharing.shareAsync(attachmentFile(attachment).uri, { mimeType: attachment.mimeType, dialogTitle: attachment.name });
}

export function removeAttachment(attachment: PaymentAttachment): void {
  deletePaymentAttachment(attachment.id);
  const file = attachmentFile(attachment);
  if (file.exists) file.delete();
}

// Removes every file of a method (when the method is removed).
export function removeAllAttachments(methodId: string): void {
  listPaymentAttachments(methodId).forEach((attachment) => deletePaymentAttachment(attachment.id));
  const folder = new Directory(Paths.document, ROOT, methodId);
  if (folder.exists) folder.delete();
}
