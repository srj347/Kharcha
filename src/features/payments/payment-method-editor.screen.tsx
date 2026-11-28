import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Alert, Pressable, ScrollView, Switch, Text, TextInput, View, type TextInputProps } from 'react-native';
import Animated from 'react-native-reanimated';

import {
  getDefaultPaymentMethodId,
  getPaymentMethod,
  MAX_PAYMENT_LABEL_LENGTH,
  PaymentLabelError,
  setDefaultPaymentMethodId,
} from '@/db/payment-methods.repo';
import { CardNetwork, CATEGORY_TINTS, PaymentKind, type CategoryTint } from '@/db/types';
import { HeaderButton } from '@/shared/components/header-button.component';
import { fadeIn, layout } from '@/shared/motion/motion';
import { cardColors, colors } from '@/shared/styles/tokens';

import { NetworkMark, PaymentCard } from './payment-card.component';
import {
  cardLength,
  detectNetwork,
  digitsOnly,
  formatCardNumber,
  formatExpiryInput,
  isCard,
  isValidExpiry,
  isValidIfsc,
  isValidUpiId,
  KIND_LABELS,
  lastFour,
  luhnValid,
  NETWORK_LABELS,
  suggestedLabel,
  type PaymentSecret,
} from './payment-format';
import { styles } from './payment-method-editor.styles';
import { savePaymentMethod } from './payment-methods.service';
import { secretStore } from './payment-secrets';

const NEW_KINDS = [PaymentKind.CreditCard, PaymentKind.DebitCard, PaymentKind.BankAccount, PaymentKind.Upi];
const NETWORKS = [CardNetwork.Visa, CardNetwork.Mastercard, CardNetwork.Rupay, CardNetwork.Amex, CardNetwork.Diners, CardNetwork.Other];

// Common issuers, each with a card colour close to its brand, so a new card
// looks right without picking a colour.
const BANKS: { name: string; tint: CategoryTint }[] = [
  { name: 'HDFC Bank', tint: 'blue' },
  { name: 'ICICI Bank', tint: 'orange' },
  { name: 'SBI', tint: 'teal' },
  { name: 'Axis Bank', tint: 'rose' },
  { name: 'Kotak', tint: 'rose' },
  { name: 'IDFC First', tint: 'rose' },
  { name: 'American Express', tint: 'teal' },
  { name: 'IndusInd', tint: 'amber' },
  { name: 'Yes Bank', tint: 'blue' },
  { name: 'AU Bank', tint: 'orange' },
  { name: 'RBL Bank', tint: 'slate' },
  { name: 'OneCard', tint: 'slate' },
];
// Keep in step with UPI_APP_NAMES (payment-groups.ts).
const UPI_APPS: { name: string; tint: CategoryTint }[] = [
  { name: 'GPay', tint: 'blue' },
  { name: 'PhonePe', tint: 'purple' },
  { name: 'Paytm', tint: 'teal' },
  { name: 'BHIM', tint: 'orange' },
  { name: 'Amazon Pay', tint: 'amber' },
  { name: 'CRED', tint: 'slate' },
];

const MIN_CARD_DIGITS = 12;
const MIN_PIN_DIGITS = 4;
const MIN_ACCOUNT_DIGITS = 6;

function toKind(value: string | undefined): PaymentKind {
  return NEW_KINDS.find((kind) => kind === value) ?? PaymentKind.CreditCard;
}

function isDayOfMonth(text: string): boolean {
  const day = Number(text);
  return Number.isInteger(day) && day >= 1 && day <= 31;
}

function close() {
  router.back();
}

interface FieldProps extends TextInputProps {
  label: string;
  error?: string | null;
  trailing?: ReactNode;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
}

function Field({ label, error, trailing, style, inputRef, ...input }: FieldProps) {
  return (
    <View style={styles.fieldBlock}>
      <View style={[styles.field, error ? styles.fieldError : null]}>
        <View style={styles.fieldInner}>
          <Text style={styles.fieldLabel}>{label}</Text>
          <TextInput ref={inputRef} placeholderTextColor={colors.textMuted} style={[styles.input, style]} accessibilityLabel={label} {...input} />
        </View>
        {trailing}
      </View>
      {error ? (
        <Animated.Text entering={fadeIn()} style={styles.errorText}>
          {error}
        </Animated.Text>
      ) : null}
    </View>
  );
}

export function PaymentMethodEditorScreen() {
  const params = useLocalSearchParams<{ id?: string; kind?: string }>();
  const [existing] = useState(() => (params.id ? getPaymentMethod(params.id) : null));
  const [kind, setKind] = useState<PaymentKind>(existing?.kind ?? toKind(params.kind));
  const [label, setLabel] = useState(existing?.label ?? '');
  const [issuer, setIssuer] = useState(existing?.issuer ?? '');
  const [holderName, setHolderName] = useState(existing?.holderName ?? '');
  const [number, setNumber] = useState('');
  const [cvv, setCvv] = useState('');
  const [showCvv, setShowCvv] = useState(false);
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [statementDay, setStatementDay] = useState(existing?.statementDay ? String(existing.statementDay) : '');
  const [dueDay, setDueDay] = useState(existing?.dueDay ? String(existing.dueDay) : '');
  const [expiry, setExpiry] = useState(existing?.expiry ?? '');
  const [ifsc, setIfsc] = useState(existing?.ifsc ?? '');
  const [upiId, setUpiId] = useState(existing?.upiId ?? '');
  const [chosenNetwork, setChosenNetwork] = useState<CardNetwork | null>(existing?.network ?? null);
  const [tint, setTint] = useState<CategoryTint>(existing?.tint ?? 'blue');
  const [tintPicked, setTintPicked] = useState(existing !== null);
  const [wasDefault] = useState(() => existing !== null && getDefaultPaymentMethodId() === existing.id);
  // A first saved method becomes the default unless the user turns it off.
  const [isDefault, setIsDefault] = useState(() => wasDefault || (existing === null && getDefaultPaymentMethodId() === null));
  const [saving, setSaving] = useState(false);
  const expiryRef = useRef<ComponentRef<typeof TextInput>>(null);
  const cvvRef = useRef<ComponentRef<typeof TextInput>>(null);

  const card = isCard(kind);
  const hasSecret = card || kind === PaymentKind.BankAccount;
  // Editing: the stored number and CVV load from the Keychain (the detail
  // screen already asked for Face ID).
  const [secretLoaded, setSecretLoaded] = useState(!existing || !hasSecret);
  useEffect(() => {
    if (!existing || secretLoaded) return;
    let active = true;
    secretStore()
      .get(existing.id)
      .then((secret) => {
        if (!active) return;
        setNumber(secret?.number ? (isCard(existing.kind) ? formatCardNumber(secret.number, existing.network) : secret.number) : '');
        setCvv(secret?.cvv ?? '');
        setPin(secret?.pin ?? '');
        setSecretLoaded(true);
      })
      .catch((error: unknown) => {
        console.warn('[payments] could not read the Keychain', error);
        if (active) setSecretLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [existing, secretLoaded]);

  const digits = digitsOnly(number);
  const detected = detectNetwork(digits);
  const network = card ? (chosenNetwork ?? detected) : null;
  const finalLabel = label.trim() || suggestedLabel(kind, issuer);

  // Checks. A wrong Luhn digit is a warning only, in case of an unusual card.
  const numberError = (() => {
    if (!hasSecret || !digits) return null;
    if (card && digits.length >= MIN_CARD_DIGITS && !luhnValid(digits)) return 'This card number looks wrong. Check the digits.';
    return null;
  })();
  const expiryError = card && expiry && !isValidExpiry(expiry) ? 'Use MM/YY, like 08/29.' : null;
  const ifscError = kind === PaymentKind.BankAccount && ifsc && !isValidIfsc(ifsc) ? 'An IFSC has 11 characters, like HDFC0001234.' : null;
  const upiError = kind === PaymentKind.Upi && upiId && !isValidUpiId(upiId) ? 'A UPI ID looks like name@okhdfcbank.' : null;
  const pinError = card && pin && pin.length < MIN_PIN_DIGITS ? 'A card PIN has 4 to 6 digits.' : null;
  const statementError = kind === PaymentKind.CreditCard && statementDay && !isDayOfMonth(statementDay) ? 'Use a day from 1 to 31.' : null;
  const dueError = kind === PaymentKind.CreditCard && dueDay && !isDayOfMonth(dueDay) ? 'Use a day from 1 to 31.' : null;
  const numberOk = !hasSecret || (card ? digits.length >= MIN_CARD_DIGITS : digits.length >= MIN_ACCOUNT_DIGITS);
  const canSave =
    secretLoaded &&
    !saving &&
    numberOk &&
    !expiryError &&
    !ifscError &&
    !pinError &&
    !statementError &&
    !dueError &&
    (kind !== PaymentKind.Upi || (upiId.length > 0 && !upiError));

  function pickIssuer(name: string, issuerTint: CategoryTint) {
    setIssuer(name);
    if (!tintPicked) setTint(issuerTint);
    void Haptics.selectionAsync();
  }

  function pickTint(value: CategoryTint) {
    setTint(value);
    setTintPicked(true);
    void Haptics.selectionAsync();
  }

  // Card numbers stop at the network's length; a complete, valid number
  // moves the cursor on to the expiry, so typing a card is one flow.
  function changeNumber(text: string) {
    if (!card) {
      setNumber(digitsOnly(text).slice(0, 20));
      return;
    }
    const cardNetwork = chosenNetwork ?? detectNetwork(text);
    const clean = digitsOnly(text).slice(0, cardLength(cardNetwork));
    setNumber(formatCardNumber(clean, cardNetwork));
    if (clean.length === cardLength(cardNetwork) && luhnValid(clean) && clean.length > digits.length) expiryRef.current?.focus();
  }

  function changeExpiry(text: string) {
    const next = formatExpiryInput(text);
    setExpiry(next);
    if (next.length === 5 && isValidExpiry(next) && next.length > expiry.length) cvvRef.current?.focus();
  }

  async function save() {
    if (!canSave) return;
    setSaving(true);
    const input = {
      kind,
      label: finalLabel,
      issuer,
      holderName,
      last4: hasSecret ? lastFour(digits) : null,
      network: card ? (network ?? CardNetwork.Other) : null,
      expiry: card ? expiry : null,
      ifsc: kind === PaymentKind.BankAccount ? ifsc : null,
      upiId: kind === PaymentKind.Upi ? upiId.trim() : null,
      tint,
      statementDay: statementDay ? Number(statementDay) : null,
      dueDay: dueDay ? Number(dueDay) : null,
    };
    const secret: PaymentSecret | undefined = hasSecret
      ? { number: digits, cvv: card && cvv ? cvv : undefined, pin: card && pin ? pin : undefined }
      : existing
        ? {}
        : undefined;
    try {
      const saved = await savePaymentMethod(existing?.id ?? null, input, secret);
      if (isDefault) setDefaultPaymentMethodId(saved.id);
      else if (wasDefault) setDefaultPaymentMethodId(null);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      close();
    } catch (error: unknown) {
      setSaving(false);
      if (error instanceof PaymentLabelError) {
        Alert.alert('Cannot save', error.message);
        return;
      }
      console.warn('[payments] save failed', error);
      Alert.alert('Cannot save', 'The details could not be saved in the Keychain. Try again.');
    }
  }

  function CancelButton() {
    return <HeaderButton label="Cancel" onPress={close} />;
  }

  function SaveButton() {
    return <HeaderButton label="Save" onPress={() => void save()} disabled={!canSave} />;
  }

  const preview = {
    kind,
    label: finalLabel,
    issuer: issuer.trim() || (kind === PaymentKind.Cash ? 'Cash' : KIND_LABELS[kind]),
    holderName,
    last4: lastFour(digits),
    network,
    expiry: isValidExpiry(expiry) ? expiry : null,
    ifsc: ifsc || null,
    upiId: upiId || null,
    tint,
  };
  const chips = kind === PaymentKind.Upi ? UPI_APPS : BANKS;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      style={styles.scroll}
      contentContainerStyle={styles.content}>
      <Stack.Screen
        options={{ title: existing ? `Edit ${KIND_LABELS[kind].toLowerCase()}` : 'New payment method', headerLeft: CancelButton, headerRight: SaveButton }}
      />

      <Animated.View layout={layout()}>
        <PaymentCard method={preview} number={digits ? number : null} isDefault={isDefault} />
      </Animated.View>

      {!existing ? (
        <View style={styles.segments} accessibilityRole="tablist">
          {NEW_KINDS.map((value) => {
            const selected = value === kind;
            return (
              <Pressable
                key={value}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => {
                  setKind(value);
                  void Haptics.selectionAsync();
                }}
                style={[styles.segment, selected && styles.segmentSelected]}>
                <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>
                  {value === PaymentKind.CreditCard ? 'Credit' : value === PaymentKind.DebitCard ? 'Debit' : value === PaymentKind.BankAccount ? 'Bank' : 'UPI'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {kind !== PaymentKind.Cash ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
          {chips.map((chip) => {
            const selected = chip.name === issuer;
            return (
              <Pressable
                key={chip.name}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => pickIssuer(chip.name, chip.tint)}
                style={[styles.chip, selected && { backgroundColor: cardColors[chip.tint], borderColor: cardColors[chip.tint] }]}>
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{chip.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      <Animated.View key={kind} entering={fadeIn()} style={styles.form}>
        {card ? (
          <>
            <Field
              label="Card number"
              value={number}
              onChangeText={changeNumber}
              placeholder="0000 0000 0000 0000"
              keyboardType="number-pad"
              textContentType="creditCardNumber"
              autoComplete="cc-number"
              autoFocus={!existing}
              maxLength={23}
              style={styles.numberInput}
              error={numberError}
              trailing={network ? <NetworkMark network={network} small /> : null}
            />
            <View style={styles.fieldPair}>
              <Field
                label="Expiry"
                value={expiry}
                inputRef={expiryRef}
                onChangeText={changeExpiry}
                placeholder="MM/YY"
                keyboardType="number-pad"
                autoComplete="cc-exp"
                maxLength={5}
                style={styles.numberInput}
                error={expiryError}
              />
              <Field
                label="CVV"
                value={cvv}
                inputRef={cvvRef}
                onChangeText={(text) => setCvv(digitsOnly(text).slice(0, 4))}
                placeholder="•••"
                keyboardType="number-pad"
                autoComplete="cc-csc"
                secureTextEntry={!showCvv}
                maxLength={4}
                style={styles.numberInput}
                trailing={
                  <Pressable accessibilityRole="button" accessibilityLabel={showCvv ? 'Hide CVV' : 'Show CVV'} hitSlop={10} onPress={() => setShowCvv(!showCvv)}>
                    <SymbolView name={showCvv ? 'eye.slash' : 'eye'} size={17} tintColor={colors.textMuted} />
                  </Pressable>
                }
              />
            </View>
            <Field label="Name on card" value={holderName} onChangeText={setHolderName} placeholder="As printed on the card" autoComplete="cc-name" autoCapitalize="words" />
            <Field
              label="ATM PIN (optional)"
              value={pin}
              onChangeText={(text) => setPin(digitsOnly(text).slice(0, 6))}
              placeholder="••••"
              keyboardType="number-pad"
              textContentType="none"
              autoComplete="off"
              secureTextEntry={!showPin}
              maxLength={6}
              style={styles.numberInput}
              error={pinError}
              trailing={
                <Pressable accessibilityRole="button" accessibilityLabel={showPin ? 'Hide PIN' : 'Show PIN'} hitSlop={10} onPress={() => setShowPin(!showPin)}>
                  <SymbolView name={showPin ? 'eye.slash' : 'eye'} size={17} tintColor={colors.textMuted} />
                </Pressable>
              }
            />
          </>
        ) : null}

        {kind === PaymentKind.CreditCard ? (
          <>
            <View style={styles.fieldPair}>
              <Field
                label="Bill made on day"
                value={statementDay}
                onChangeText={(text) => setStatementDay(digitsOnly(text).slice(0, 2))}
                placeholder="5"
                keyboardType="number-pad"
                maxLength={2}
                style={styles.numberInput}
                error={statementError}
              />
              <Field
                label="Payment due on day"
                value={dueDay}
                onChangeText={(text) => setDueDay(digitsOnly(text).slice(0, 2))}
                placeholder="23"
                keyboardType="number-pad"
                maxLength={2}
                style={styles.numberInput}
                error={dueError}
              />
            </View>
            <Text style={styles.hint}>Days of the month, from your card bill. Kharcha shows the next due date. They are not shared.</Text>
          </>
        ) : null}

        {kind === PaymentKind.BankAccount ? (
          <>
            <Field
              label="Account number"
              value={number}
              onChangeText={changeNumber}
              placeholder="Account number"
              keyboardType="number-pad"
              autoFocus={!existing}
              style={styles.numberInput}
              error={numberError}
            />
            <Field
              label="IFSC"
              value={ifsc}
              onChangeText={(text) => setIfsc(text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11))}
              placeholder="HDFC0001234"
              autoCapitalize="characters"
              autoCorrect={false}
              style={styles.numberInput}
              error={ifscError}
            />
            <Field label="Account holder" value={holderName} onChangeText={setHolderName} placeholder="Name on the account" autoCapitalize="words" />
          </>
        ) : null}

        {kind === PaymentKind.Upi ? (
          <>
            <Field
              label="UPI ID"
              value={upiId}
              onChangeText={(text) => setUpiId(text.trim())}
              placeholder="name@okhdfcbank"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus={!existing}
              error={upiError}
            />
            <Field label="Name" value={holderName} onChangeText={setHolderName} placeholder="Name the payer sees" autoCapitalize="words" />
          </>
        ) : null}

        {kind !== PaymentKind.Cash ? (
          <Field label={kind === PaymentKind.Upi ? 'App or bank' : 'Bank'} value={issuer} onChangeText={setIssuer} placeholder="Pick above or type" autoCapitalize="words" />
        ) : null}

        <Field
          label="Name in Kharcha"
          value={label}
          onChangeText={setLabel}
          placeholder={suggestedLabel(kind, issuer)}
          maxLength={MAX_PAYMENT_LABEL_LENGTH}
          autoCapitalize="words"
        />
        <Text style={styles.hint}>Say this name with an expense, like “900 dinner with {finalLabel}”, and Kharcha records how you paid.</Text>

        {card ? (
          <>
            <Text style={styles.sectionLabel}>NETWORK</Text>
            <View style={styles.networks}>
              {NETWORKS.map((value) => {
                const selected = value === network;
                return (
                  <Pressable
                    key={value}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => setChosenNetwork(value)}
                    style={[styles.networkChip, selected && styles.networkChipSelected]}>
                    <Text style={[styles.networkChipText, selected && styles.networkChipTextSelected]}>{NETWORK_LABELS[value]}</Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}

        <Text style={styles.sectionLabel}>COLOUR</Text>
        <View style={styles.tints}>
          {CATEGORY_TINTS.map((value) => (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityLabel={value}
              accessibilityState={{ selected: value === tint }}
              onPress={() => pickTint(value)}
              style={[styles.tint, { backgroundColor: cardColors[value] }, value === tint && styles.tintSelected]}>
              {value === tint ? <SymbolView name="checkmark" size={14} weight="bold" tintColor="#FFFFFF" /> : null}
            </Pressable>
          ))}
        </View>

        <View style={styles.switchRow}>
          <View style={styles.switchText}>
            <Text style={styles.switchLabel}>Default for new expenses</Text>
            <Text style={styles.switchHint}>Every new expense gets it, unless you say another way to pay.</Text>
          </View>
          <Switch style={{ alignSelf: 'center' }} value={isDefault} onValueChange={setIsDefault} trackColor={{ true: colors.accent }} accessibilityLabel="Default for new expenses" />
        </View>

        {hasSecret ? (
          <View style={styles.lockNote}>
            <SymbolView name="lock.fill" size={13} tintColor={colors.textMuted} />
            <Text style={styles.lockText}>
              The full number{card ? ', CVV and PIN are' : ' is'} kept in the iOS Keychain. Only the last 4 digits show in lists.{card ? ' The PIN is never shared.' : ''}
            </Text>
          </View>
        ) : null}
      </Animated.View>
    </ScrollView>
  );
}
