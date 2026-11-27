import { presentContactPickerAsync, type PhoneNumber } from 'expo-contacts/legacy';

import { findOrCreatePerson } from '@/db/splits.repo';
import type { Person } from '@/db/types';

import { normalizePhone } from './split-format';

function preferredPhone(phones: PhoneNumber[]): string | null {
  const mobile = phones.find((phone) => /mobile|iphone|cell|whatsapp/i.test(phone.label ?? ''));
  const raw = (mobile ?? phones[0])?.number ?? '';
  return raw ? normalizePhone(raw) : null;
}

// The iOS contact picker runs outside the app, so it needs no Contacts
// permission: the app sees only the one contact the user taps.
export async function pickPersonFromContacts(): Promise<Person | null> {
  const contact = await presentContactPickerAsync();
  if (!contact) return null;
  const name = contact.name?.trim() || [contact.firstName, contact.lastName].filter(Boolean).join(' ').trim() || contact.company?.trim() || 'Friend';
  return findOrCreatePerson({ name, phone: preferredPhone(contact.phoneNumbers ?? []) });
}

export function addPersonByName(name: string): Person | null {
  return name.trim() ? findOrCreatePerson({ name, phone: null }) : null;
}
