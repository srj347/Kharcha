import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { listCategories } from '@/db/categories.repo';
import { listPaymentMethods } from '@/db/payment-methods.repo';
import { createRecurring, deleteRecurring, getRecurring, MAX_PLAN_NAME_LENGTH, PlanInputError, updateRecurring, type RecurringInput } from '@/db/plan.repo';
import { CATEGORY_TINTS, RecurringKind, type CategoryTint } from '@/db/types';
import { pillLabel } from '@/features/payments/payment-format';
import { CategoryIcon } from '@/shared/components/category-icon.component';
import { HeaderButton } from '@/shared/components/header-button.component';
import { PLAN_SYMBOLS } from '@/shared/constants/category-icons';
import { colors, tintColors } from '@/shared/styles/tokens';
import { dayKey } from '@/shared/utils/date';
import { paiseToInputText, parseAmountInput } from '@/shared/utils/money';

import { ActionButton, AmountField, Chips, DateRow, Group, Hint, SectionLabel, SwitchRow, TextRow, type ChipOption } from './plan-form.component';
import { styles } from './plan-form.styles';
import { EVERY_OPTIONS, KIND_LABELS, KIND_ORDER, KIND_STYLES, monthYear, parseRate, rateLabel, REMIND_OPTIONS } from './plan-format';
import { lastDueDate, nextDueDate, paymentsDueBy } from './plan-math';
import { askForReminders, remindersBlocked, syncPlanReminders } from './plan-reminders';
import { cleanAccountNumber, lastFourOf, setAccountNumber } from './recurring-secrets';
import { runPlanUpkeep } from './use-plan-upkeep.hook';

interface EditorParams {
  [key: string]: string | undefined;
  id?: string;
  name?: string;
  kind?: string;
  icon?: string;
  everyMonths?: string;
  varies?: string;
}

const LAYOUT = LinearTransition.springify().damping(20);

function toKind(value: string | undefined): RecurringKind {
  return KIND_ORDER.find((kind) => kind === value) ?? RecurringKind.Other;
}

function categoryIdByName(name: string): string {
  const categories = listCategories();
  return (categories.find((category) => category.name === name) ?? categories.find((category) => category.name === 'Other') ?? categories[0]).id;
}

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/insights?view=plan');
}

export function RecurringEditorScreen() {
  const params = useLocalSearchParams<EditorParams>();
  const [existing] = useState(() => (params.id ? getRecurring(params.id) : null));
  const [todayKey] = useState(() => dayKey(Date.now()));
  const startKind = existing?.kind ?? toKind(params.kind);
  const [kind, setKind] = useState(startKind);
  const [name, setName] = useState(existing?.name ?? params.name ?? '');
  const [icon, setIcon] = useState(existing?.icon ?? params.icon ?? KIND_STYLES[startKind].icon);
  const [tint, setTint] = useState<CategoryTint>(existing?.tint ?? KIND_STYLES[startKind].tint);
  const [amountText, setAmountText] = useState(existing ? paiseToInputText(existing.amountPaise) : '');
  const [varies, setVaries] = useState(existing?.amountVaries ?? params.varies === '1');
  const [everyMonths, setEveryMonths] = useState(existing?.everyMonths ?? (Number(params.everyMonths) || 1));
  // A loan shows its first EMI (for the progress); anything else its next due date.
  const [dueOn, setDueOn] = useState(() => {
    if (!existing) return todayKey;
    if (existing.kind === RecurringKind.Loan) return existing.firstDue;
    return nextDueDate(existing, todayKey) ?? existing.firstDue;
  });
  const [dueChanged, setDueChanged] = useState(false);
  const [countText, setCountText] = useState(existing?.paymentsCount ? String(existing.paymentsCount) : '');
  const [methodId, setMethodId] = useState<string | null>(existing?.paymentMethodId ?? null);
  const [categoryId, setCategoryId] = useState(existing?.categoryId ?? categoryIdByName(KIND_STYLES[startKind].category));
  const [autoLog, setAutoLog] = useState(existing?.autoLog ?? KIND_STYLES[startKind].autoLog);
  const [remindDays, setRemindDays] = useState<number | null>(existing ? existing.remindDays : 2);
  const [provider, setProvider] = useState(existing?.provider ?? '');
  const [accountText, setAccountText] = useState('');
  const [principalText, setPrincipalText] = useState(existing?.principalPaise ? paiseToInputText(existing.principalPaise) : '');
  const [rateText, setRateText] = useState(existing?.rateBp !== null && existing?.rateBp !== undefined ? rateLabel(existing.rateBp).replace('%', '') : '');
  const [phone, setPhone] = useState(existing?.supportPhone ?? '');
  const [email, setEmail] = useState(existing?.supportEmail ?? '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [showDetails, setShowDetails] = useState(Boolean(existing?.provider || existing?.accountLast4 || existing?.principalPaise || existing?.supportPhone || startKind === RecurringKind.Loan));
  const [blocked, setBlocked] = useState(false);
  const [methods] = useState(() => listPaymentMethods());

  useEffect(() => {
    remindersBlocked()
      .then(setBlocked)
      .catch(() => setBlocked(false));
  }, []);
  const [categories] = useState(() => listCategories());

  const isLoan = kind === RecurringKind.Loan;
  const amountPaise = parseAmountInput(amountText);
  const paymentsCount = isLoan && countText ? Number(countText) : null;
  const countValid = !isLoan || !countText || (Number.isInteger(paymentsCount) && (paymentsCount ?? 0) > 0 && (paymentsCount ?? 0) <= 600);
  const principalPaise = principalText ? parseAmountInput(principalText) : null;
  const rateBp = rateText ? parseRate(rateText) : null;
  const detailsValid = (!principalText || principalPaise !== null) && (!rateText || rateBp !== null);
  const canSave = name.trim().length > 0 && amountPaise !== null && countValid && detailsValid;

  // For a loan with a first EMI and tenure: "Ends Mar 2043 · 38 paid, 202 left".
  const schedule = { firstDue: dueOn, everyMonths, paymentsCount: paymentsCount && countValid ? paymentsCount : null };
  const loanLine =
    isLoan && schedule.paymentsCount
      ? `Ends ${monthYear(lastDueDate(schedule) ?? dueOn)} · ${paymentsDueBy(schedule, todayKey)} paid, ${schedule.paymentsCount - paymentsDueBy(schedule, todayKey)} left`
      : null;

  function chooseKind(next: RecurringKind) {
    setKind(next);
    const style = KIND_STYLES[next];
    // Only change what the user has not picked themselves.
    if (!existing) {
      setIcon(style.icon);
      setTint(style.tint);
      setCategoryId(categoryIdByName(style.category));
      setAutoLog(style.autoLog);
    }
    if (next === RecurringKind.Loan) setShowDetails(true);
  }

  async function save() {
    if (!canSave || amountPaise === null) return;
    const accountNumber = cleanAccountNumber(accountText);
    const firstDue = existing && !dueChanged ? existing.firstDue : dueOn;
    const input: RecurringInput = {
      name,
      kind,
      icon,
      tint,
      amountPaise,
      amountVaries: varies,
      everyMonths,
      firstDue,
      paymentsCount: isLoan ? paymentsCount : null,
      categoryId,
      paymentMethodId: methodId,
      autoLog,
      remindDays,
      provider,
      accountLast4: accountNumber ? lastFourOf(accountNumber) : (existing?.accountLast4 ?? null),
      principalPaise: isLoan ? principalPaise : null,
      rateBp: isLoan ? rateBp : null,
      supportPhone: phone,
      supportEmail: email,
      note,
    };
    try {
      let id = existing?.id;
      // A new schedule: its dates up to today are not logged again.
      const scheduleChanged = existing !== null && (existing.firstDue !== firstDue || existing.everyMonths !== everyMonths);
      if (existing) updateRecurring(existing.id, input, scheduleChanged ? todayKey : undefined);
      else id = createRecurring(input, todayKey);
      if (id && accountNumber) await setAccountNumber(id, accountNumber);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      close();
      runPlanUpkeep();
      if (remindDays !== null) await askForReminders();
      void syncPlanReminders();
    } catch (error: unknown) {
      Alert.alert('Cannot save', error instanceof PlanInputError ? error.message : 'The payment could not be saved.');
    }
  }

  function confirmDelete() {
    if (!existing) return;
    Alert.alert(`Delete ${existing.name}?`, 'Expenses already logged for it stay in History. You cannot undo this.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteRecurring(existing.id);
          void setAccountNumber(existing.id, '');
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          void syncPlanReminders();
          router.dismissTo('/insights?view=plan');
        },
      },
    ]);
  }

  const kindOptions: ChipOption<RecurringKind>[] = KIND_ORDER.map((value) => ({ value, label: KIND_LABELS[value], icon: KIND_STYLES[value].icon }));
  const methodOptions: ChipOption<string | null>[] = [{ value: null, label: 'Not set' }, ...methods.map((method) => ({ value: method.id, label: pillLabel(method) }))];
  const categoryOptions: ChipOption<string>[] = categories.map((category) => ({ value: category.id, label: category.name }));

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      style={styles.scroll}
      contentContainerStyle={styles.content}>
      <Stack.Screen
        options={{
          title: existing ? 'Edit payment' : 'Recurring payment',
          headerLeft: () => <HeaderButton label="Cancel" onPress={close} />,
          headerRight: () => <HeaderButton label="Save" onPress={() => void save()} disabled={!canSave} />,
        }}
      />

      <View style={styles.preview}>
        <CategoryIcon icon={icon} tint={tint} />
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Name, e.g. Home Loan EMI"
          placeholderTextColor={colors.textMuted}
          style={styles.nameInput}
          maxLength={MAX_PLAN_NAME_LENGTH}
          autoFocus={!existing && !params.name}
          accessibilityLabel="Name"
        />
      </View>

      <AmountField label={varies ? 'ABOUT HOW MUCH' : isLoan ? 'EMI' : 'AMOUNT'} value={amountText} onChange={setAmountText} autoFocus={!existing && Boolean(params.name)} />
      <Group>
        <SwitchRow first label="Amount changes each time" hint="Like electricity. You confirm the real amount with one tap." value={varies} onChange={setVaries} />
      </Group>

      <SectionLabel>TYPE</SectionLabel>
      <Chips label="Type" options={kindOptions} selected={kind} onSelect={chooseKind} />

      <SectionLabel>WHEN</SectionLabel>
      <Chips label="Repeats" options={EVERY_OPTIONS.map((option) => ({ value: option.months, label: option.label }))} selected={everyMonths} onSelect={setEveryMonths} wrap />
      <Group>
        <DateRow
          first
          label={isLoan ? 'First EMI' : 'Next due'}
          value={dueOn}
          onChange={(key) => {
            setDueOn(key);
            setDueChanged(true);
          }}
        />
        {isLoan ? <TextRow label="Total EMIs" value={countText} onChange={(text) => setCountText(text.replace(/\D/g, ''))} placeholder="e.g. 240" keyboardType="number-pad" maxLength={3} /> : null}
      </Group>
      {loanLine ? <Hint>{loanLine}</Hint> : null}
      {!countValid ? <Hint tone="error">Enter the number of EMIs, up to 600.</Hint> : null}

      <SectionLabel>PAID FROM</SectionLabel>
      <Chips label="Paid from" options={methodOptions} selected={methodId} onSelect={setMethodId} />
      <Hint>A bank SMS from this account with the same amount marks it paid.</Hint>

      <SectionLabel>ON THE DUE DATE</SectionLabel>
      <Group>
        <SwitchRow
          first
          label="Add to my expenses"
          hint={varies ? 'You get a “Mark paid” button with the amount filled in.' : 'Kharcha logs it by itself on the date. Undo any time.'}
          value={autoLog}
          onChange={setAutoLog}
        />
      </Group>
      {!autoLog ? <Hint>It still comes out of your free-to-spend, but stays out of your expenses. Good for SIPs and savings.</Hint> : null}
      {autoLog ? <Chips label="Category" options={categoryOptions} selected={categoryId} onSelect={setCategoryId} /> : null}

      <SectionLabel>REMIND ME</SectionLabel>
      <Chips label="Remind me" options={REMIND_OPTIONS.map((option) => ({ value: option.days, label: option.label }))} selected={remindDays} onSelect={setRemindDays} />
      {blocked && remindDays !== null ? (
        <Pressable accessibilityRole="link" onPress={() => void Linking.openSettings()}>
          <Hint tone="error">Notifications are off for Kharcha. Tap to turn them on in Settings.</Hint>
        </Pressable>
      ) : null}

      <Pressable accessibilityRole="button" accessibilityState={{ expanded: showDetails }} onPress={() => setShowDetails(!showDetails)} style={[styles.preview, styles.detailsRow]}>
        <SymbolView name="doc.text" size={18} tintColor={colors.accent} />
        <Text style={styles.detailsToggle}>{isLoan ? 'Loan details' : 'Details to keep handy'}</Text>
        <SymbolView name={showDetails ? 'chevron.up' : 'chevron.down'} size={13} weight="semibold" tintColor={colors.textMuted} />
      </Pressable>

      {showDetails ? (
        <Animated.View entering={FadeIn} exiting={FadeOut.duration(120)} layout={LAYOUT} style={styles.content}>
          <Group>
            <TextRow first label={isLoan ? 'Lender' : 'Provider'} value={provider} onChange={setProvider} placeholder={isLoan ? 'HDFC Bank' : 'Tata Power'} />
            <TextRow
              label={isLoan ? 'Loan number' : 'Account no.'}
              value={accountText}
              onChange={setAccountText}
              placeholder={existing?.accountLast4 ? `•••• ${existing.accountLast4} saved` : 'Kept in the Keychain'}
              maxLength={30}
              keyboardType="default"
            />
            {isLoan ? (
              <>
                <TextRow label="Loan amount" value={principalText} onChange={(text) => setPrincipalText(text.replace(/[^\d.]/g, ''))} placeholder="₹" keyboardType="decimal-pad" maxLength={10} />
                <TextRow label="Interest rate" value={rateText} onChange={(text) => setRateText(text.replace(/[^\d.]/g, ''))} placeholder="8.5" keyboardType="decimal-pad" maxLength={6} suffix="%" />
              </>
            ) : null}
            <TextRow label="Customer care" value={phone} onChange={setPhone} placeholder="1800 …" keyboardType="phone-pad" maxLength={20} />
            <TextRow label="Email" value={email} onChange={setEmail} placeholder="support@…" keyboardType="email-address" maxLength={80} />
            <TextRow label="Note" value={note} onChange={setNote} placeholder="Branch, policy no., anything" maxLength={200} />
          </Group>
          {!detailsValid ? <Hint tone="error">Check the loan amount and the interest rate.</Hint> : null}
          <Hint>The loan or account number is kept in the iPhone Keychain. Face ID is needed to see, copy or share it.</Hint>
        </Animated.View>
      ) : null}

      <SectionLabel>ICON</SectionLabel>
      <View style={styles.icons}>
        {PLAN_SYMBOLS.map((symbol) => {
          const selected = symbol === icon;
          return (
            <Pressable
              key={symbol}
              accessibilityRole="radio"
              accessibilityLabel={symbol.replace(/\./g, ' ')}
              accessibilityState={{ selected }}
              onPress={() => setIcon(symbol)}
              style={[styles.iconCell, selected && { backgroundColor: tintColors[tint].background, borderColor: tintColors[tint].foreground }]}>
              <SymbolView name={symbol} size={19} tintColor={selected ? tintColors[tint].foreground : colors.textMuted} />
            </Pressable>
          );
        })}
      </View>
      <View style={styles.tints}>
        {CATEGORY_TINTS.map((value) => (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityLabel={value}
            accessibilityState={{ selected: value === tint }}
            onPress={() => setTint(value)}
            style={[styles.tint, { backgroundColor: tintColors[value].foreground }, value === tint && styles.tintSelected]}>
            {value === tint ? <SymbolView name="checkmark" size={13} weight="bold" tintColor={colors.onAccent} /> : null}
          </Pressable>
        ))}
      </View>

      {existing ? (
        <View style={styles.actions}>
          <ActionButton label="Delete payment" onPress={confirmDelete} tone="danger" />
        </View>
      ) : null}
    </ScrollView>
  );
}
