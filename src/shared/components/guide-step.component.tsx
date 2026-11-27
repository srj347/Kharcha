import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { styles } from './guide-step.styles';

export interface GuideStepData {
  // Words between ** are shown in bold: the names the user taps or types.
  text: string;
  visual: ReactNode;
  key?: boolean;
}

function StepText({ text }: { text: string }) {
  return (
    <Text style={styles.text}>
      {text.split('**').map((part, index) =>
        index % 2 === 1 ? (
          <Text key={index} style={styles.bold}>
            {part}
          </Text>
        ) : (
          part
        ),
      )}
    </Text>
  );
}

// One numbered setup step: a short caption and a drawn screen. A key step
// (one that people often get wrong) has a green border and an IMPORTANT label.
export function GuideStep({ step, number }: { step: GuideStepData; number: number }) {
  return (
    <View style={[styles.card, step.key && styles.keyCard]}>
      <View style={styles.header}>
        <View style={[styles.number, step.key && styles.keyNumber]}>
          <Text style={[styles.numberText, step.key && styles.keyNumberText]}>{number}</Text>
        </View>
        <View style={styles.body}>
          {step.key ? <Text style={styles.keyLabel}>IMPORTANT</Text> : null}
          <StepText text={step.text} />
        </View>
      </View>
      {step.visual}
    </View>
  );
}
