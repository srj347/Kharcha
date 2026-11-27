import { findOrCreatePerson, listRecentPeople, saveSplit } from '@/db/splits.repo';
import { SplitMode, type Person } from '@/db/types';
import type { SentenceSplit } from '@/features/extract/extraction.types';

import { firstName } from './split-format';

const PEOPLE_TO_MATCH = 200;

export enum SplitNext {
  Detail = 'detail', // the split is saved
  Editor = 'editor', // the user picks or adds people
}

// "Rahul" finds "Rahul Sharma" from Contacts. The list is the most recent
// first, so when two people match, the one split with last wins.
function matchPerson(name: string, people: Person[]): Person | null {
  const key = name.toLowerCase();
  return (
    people.find((person) => person.name.toLowerCase() === key) ??
    people.find((person) => firstName(person.name).toLowerCase() === key) ??
    null
  );
}

// Saves an equal split for a split said with the expense. Names match saved
// people; an unknown name becomes a name-only person. With no names, or
// fewer people than the head count, the editor opens so the user adds them.
export function applySentenceSplit(transactionId: string, split: SentenceSplit): SplitNext {
  if (split.names.length === 0) return SplitNext.Editor;
  const recent = listRecentPeople(PEOPLE_TO_MATCH);
  const people = new Map<string, Person>();
  split.names.forEach((name) => {
    const person = matchPerson(name, recent) ?? findOrCreatePerson({ name, phone: null });
    people.set(person.id, person);
  });
  try {
    saveSplit(transactionId, {
      mode: SplitMode.Equal,
      includeMe: split.includeMe,
      people: [...people.keys()].map((personId) => ({ personId, sharePaise: 0 })),
    });
  } catch (error: unknown) {
    console.warn('[split] could not save the split from the sentence', error);
    return SplitNext.Editor;
  }
  const counted = people.size + (split.includeMe ? 1 : 0);
  return split.ways !== null && split.ways > counted ? SplitNext.Editor : SplitNext.Detail;
}

// The split goes through screen params as text (the confirm card).
export interface SplitParams {
  [key: string]: string | undefined;
  splitWith?: string; // names, comma separated
  splitWays?: string;
  splitIncludesMe?: string; // '1' or '0'
}

export function splitToParams(split: SentenceSplit | undefined): SplitParams {
  if (!split) return {};
  return {
    splitWith: split.names.join(','),
    splitWays: split.ways === null ? '' : String(split.ways),
    splitIncludesMe: split.includeMe ? '1' : '0',
  };
}

export function splitFromParams(params: SplitParams): SentenceSplit | null {
  if (params.splitIncludesMe === undefined) return null;
  const ways = Number(params.splitWays);
  return {
    names: (params.splitWith ?? '').split(',').filter(Boolean),
    ways: Number.isInteger(ways) && ways > 0 ? ways : null,
    includeMe: params.splitIncludesMe !== '0',
  };
}
