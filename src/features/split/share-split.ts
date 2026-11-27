import * as Clipboard from 'expo-clipboard';
import type { ComponentRef, RefObject } from 'react';
import { Linking, Share, type View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

// Shares the card as an image with the message as its caption. Some apps
// drop the caption of an image, so the message also goes to the clipboard.
// Returns true when the user shared it.
export async function shareCardImage(card: RefObject<ComponentRef<typeof View> | null>, message: string): Promise<boolean> {
  const uri = await captureRef(card, { format: 'png', quality: 1, result: 'tmpfile' });
  await Clipboard.setStringAsync(message);
  const result = await Share.share({ url: uri, message });
  return result.action === Share.sharedAction;
}

// Opens the person's WhatsApp chat with the message typed in (text only:
// WhatsApp links cannot carry an image). Without a number, WhatsApp asks for
// the chat; without WhatsApp, the share sheet opens.
export async function sendWhatsAppText(phone: string | null, message: string): Promise<void> {
  const phonePart = phone ? `phone=${phone}&` : '';
  const url = `whatsapp://send?${phonePart}text=${encodeURIComponent(message)}`;
  const hasWhatsApp = await Linking.canOpenURL(url).catch(() => false);
  if (hasWhatsApp) {
    await Linking.openURL(url);
    return;
  }
  await Share.share({ message });
}
