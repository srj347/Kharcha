import { Settings } from 'react-native';

// The SMS inbox that the "Read Bank SMS" App Intent fills in UserDefaults
// (plugins/ios/BankMessageQueue.swift). Each side owns one key: Swift writes
// the messages, JS writes the highest `seq` it has finished.
export const QUEUE_KEY = 'kharcha.bankMessages';
export const PROCESSED_KEY = 'kharcha.bankMessagesProcessedSeq';

export interface QueuedMessage {
  seq: number;
  text: string;
  receivedAt: number; // ms since 1970
}

function isQueuedMessage(value: unknown): value is QueuedMessage {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.seq === 'number' &&
    Number.isInteger(item.seq) &&
    typeof item.text === 'string' &&
    item.text.trim().length > 0 &&
    typeof item.receivedAt === 'number'
  );
}

// The messages still to read, oldest first. Anything malformed is skipped.
export function pendingMessages(queue: unknown, processedSeq: unknown): QueuedMessage[] {
  if (!Array.isArray(queue)) return [];
  const done = typeof processedSeq === 'number' ? processedSeq : 0;
  return queue
    .filter(isQueuedMessage)
    .filter((message) => message.seq > done)
    .sort((a, b) => a.seq - b.seq);
}

export function readPendingMessages(): QueuedMessage[] {
  return pendingMessages(Settings.get(QUEUE_KEY), Settings.get(PROCESSED_KEY));
}

export function markProcessed(seq: number): void {
  Settings.set({ [PROCESSED_KEY]: seq });
}
