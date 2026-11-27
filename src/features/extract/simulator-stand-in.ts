import * as Device from 'expo-device';

import type { ExtractFn, ModelExtraction } from './extraction.types';

// DEVELOPMENT ONLY. The iOS simulator cannot run Apple's on-device model
// (it fails with "promptTemplateNotFound"). So that the auto-save flow can be
// tested in the simulator, this stand-in answers the sentences of the eval sets
// (tools/eval/phrases.json, tools/eval/bank-sms.json) with their expected
// results. It is never used on a real iPhone or in a release build, and only
// after the real model has failed.

interface EvalPhrase {
  sentence: string;
  amount?: number | null;
  category?: string[];
  expense?: boolean;
  note?: string;
  split?: string[];
  ways?: number;
  includeMe?: boolean;
}

const NUMBER_OR_FILLER = /^(\d[\d,.]*k?|rs|rupees|spent|paid|on|for|from|at|to|the|bought)$/i;

function noteFrom(sentence: string): string {
  return sentence
    .split(/\s+/)
    .filter((word) => !NUMBER_OR_FILLER.test(word))
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

// The split fields the model fills when the Split feature is on.
function splitAnswer(found: EvalPhrase, withSplit: boolean): Partial<ModelExtraction> {
  if (!withSplit) return {};
  return {
    splitWith: found.split && found.split.length > 0 ? found.split.join(', ') : 'None',
    splitWays: found.ways ?? 0,
    splitIncludesMe: found.includeMe ?? true,
  };
}

function lookup(sentence: string, withSplit: boolean): ModelExtraction | null {
  const phrases: EvalPhrase[] = require('../../../tools/eval/phrases.json');
  const splits: EvalPhrase[] = require('../../../tools/eval/splits.json');
  const bankSms: EvalPhrase[] = require('../../../tools/eval/bank-sms.json');
  const text = sentence.trim();
  const spoken = text.toLowerCase();
  const found =
    phrases.find((phrase) => phrase.sentence === spoken) ??
    splits.find((phrase) => phrase.sentence === spoken) ??
    bankSms.find((sms) => sms.sentence === text);
  if (!found) return null;
  if (found.expense === false) {
    return { note: '', amountRupees: 0, amountUnsure: true, category: 'Other', categoryUnsure: true, isExpense: false, ...splitAnswer(found, withSplit) };
  }
  return {
    note: found.note ?? noteFrom(found.sentence),
    amountRupees: found.amount ?? 0,
    amountUnsure: found.amount === null || found.amount === undefined,
    category: found.category?.[0] ?? 'Other',
    categoryUnsure: false,
    isExpense: true,
    ...splitAnswer(found, withSplit),
  };
}

export function withSimulatorStandIn(real: ExtractFn): ExtractFn {
  if (!__DEV__ || Device.isDevice) return real;
  return async (sentence, categories, examples, activities, paymentMethods, withSplit = false, rules) => {
    try {
      return await real(sentence, categories, examples, activities, paymentMethods, withSplit, rules);
    } catch (error: unknown) {
      const answer = lookup(sentence, withSplit);
      if (!answer) throw error;
      console.warn('[extract] simulator stand-in answered (the real model cannot run in the simulator)');
      return answer;
    }
  };
}
