import { apple } from '@react-native-ai/apple';

import { createExtractor, type PromptSet } from '@/features/extract/model-extractor';
import { withSimulatorStandIn } from '@/features/extract/simulator-stand-in';

import { buildSmsInstructions, buildSmsPrompt, SMS_IS_EXPENSE_DESCRIPTION } from './sms-prompt';

export const smsPrompts: PromptSet = {
  instructions: buildSmsInstructions,
  prompt: buildSmsPrompt,
  isExpenseDescription: SMS_IS_EXPENSE_DESCRIPTION,
};

export const extractFromSms = withSimulatorStandIn(createExtractor(() => apple(), smsPrompts));
