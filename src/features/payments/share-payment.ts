import { Linking, Share } from 'react-native';

const WHATSAPP_URL = 'whatsapp://send';

// Opens WhatsApp with the message typed in, so the user only picks the chat.
// Without WhatsApp, the iOS share sheet opens instead.
export async function shareOnWhatsApp(text: string): Promise<void> {
  const url = `${WHATSAPP_URL}?text=${encodeURIComponent(text)}`;
  // canOpenURL rejects (not just answers false) when the scheme is missing
  // from LSApplicationQueriesSchemes, so any failure falls back too.
  const hasWhatsApp = await Linking.canOpenURL(url).catch(() => false);
  if (hasWhatsApp) {
    await Linking.openURL(url);
    return;
  }
  await shareText(text);
}

export async function shareText(text: string): Promise<void> {
  await Share.share({ message: text });
}
