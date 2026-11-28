import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { getPaymentMethod } from '@/db/payment-methods.repo';
import { IncomeRepeat, type Income, type RecurringPayment } from '@/db/types';
import { useDbQuery } from '@/db/use-db-query.hook';
import { pillLabel } from '@/features/payments/payment-format';
import { CategoryIcon } from '@/shared/components/category-icon.component';
import { enter } from '@/shared/motion/motion';
import { useNow } from '@/shared/hooks/use-now.hook';
import { colors } from '@/shared/styles/tokens';
import { addDays, dayKey, fromDayKey } from '@/shared/utils/date';
import { formatINR } from '@/shared/utils/money';

import { ComingUp } from './coming-up.component';
import { Forecast } from './forecast.component';
import { FlowStep } from './money-flow';
import { MoneyFlow } from './money-flow.component';
import { FUTURE_TEMPLATES, ordinal, relativeDay, repeatLabel, RECURRING_TEMPLATES, shortDay } from './plan-format';
import { DueState, nextDueDate, paymentsDueBy } from './plan-math';
import { openFuture, openFutureEditor, openIncomeEditor, openRecurring, openRecurringEditor } from './plan-navigation';
import { loadPlanOverview, type PlanOverview, type ReserveItem } from './plan.service';
import { ProgressRing } from './progress-ring.component';
import { styles } from './plan-view.styles';

// ── Setup ─────────────────────────────────────────────────────────────────

interface Step {
  done: boolean;
  title: string;
  hint: string;
  onPress: () => void;
}

function SetupSteps({ overview }: { overview: PlanOverview }) {
  const steps: Step[] = [
    {
      done: overview.salaryDay !== null,
      title: 'Add your salary',
      hint: 'Your plan month starts on payday',
      onPress: () => openIncomeEditor({ salary: true }),
    },
    {
      done: overview.recurring.length > 0,
      title: 'Add EMIs, rent and bills',
      hint: 'Kharcha logs them on the due date',
      onPress: () => openRecurringEditor(),
    },
    {
      done: overview.reserves.length + overview.doneFutures.length > 0,
      title: 'Plan a big cost ahead',
      hint: 'A trip or fees, saved for month by month',
      onPress: () => openFutureEditor(),
    },
  ];
  const left = steps.filter((step) => !step.done).length;
  if (left === 0) return null;
  return (
    <Animated.View entering={enter()} style={styles.setup}>
      <Text style={styles.setupTitle}>{left === 3 ? 'Three steps to your real number' : `${3 - left} of 3 done`}</Text>
      {steps.map((step, index) => (
        <Pressable
          key={step.title}
          accessibilityRole="button"
          accessibilityState={{ checked: step.done }}
          accessibilityLabel={`${step.title}${step.done ? ', done' : ''}`}
          disabled={step.done}
          onPress={step.onPress}
          style={({ pressed }) => [styles.step, pressed && styles.pressed]}>
          <View style={[styles.stepCircle, step.done && styles.stepDone]}>
            {step.done ? (
              <SymbolView name="checkmark" size={12} weight="bold" tintColor={colors.onAccent} />
            ) : (
              <Text style={styles.stepNumber}>{index + 1}</Text>
            )}
          </View>
          <View style={styles.stepText}>
            <Text style={[styles.stepTitle, step.done && styles.stepTitleDone]}>{step.title}</Text>
            {!step.done ? <Text style={styles.stepHint}>{step.hint}</Text> : null}
          </View>
          {!step.done ? <SymbolView name="chevron.right" size={13} weight="semibold" tintColor={colors.textMuted} /> : null}
        </Pressable>
      ))}
    </Animated.View>
  );
}

function Templates() {
  return (
    <View style={styles.templates}>
      {RECURRING_TEMPLATES.map((template) => (
        <Pressable
          key={template.name}
          accessibilityRole="button"
          accessibilityLabel={`Add ${template.name}`}
          onPress={() => openRecurringEditor({ template })}
          style={({ pressed }) => [styles.template, pressed && styles.pressed]}>
          <SymbolView name={template.icon} size={14} tintColor={colors.accent} />
          <Text style={styles.templateText}>{template.name}</Text>
        </Pressable>
      ))}
      {FUTURE_TEMPLATES.slice(0, 2).map((template) => (
        <Pressable
          key={template.name}
          accessibilityRole="button"
          accessibilityLabel={`Plan ${template.name}`}
          onPress={() => openFutureEditor({ template })}
          style={({ pressed }) => [styles.template, pressed && styles.pressed]}>
          <SymbolView name={template.icon} size={14} tintColor={colors.accent} />
          <Text style={styles.templateText}>{template.name}</Text>
        </Pressable>
      ))}
    </View>
  );
}

interface Starter {
  name: string;
  icon: SFSymbol;
  onPress: () => void;
}

// A few quick starts under an empty row of the money flow.
function Starters({ items }: { items: Starter[] }) {
  return (
    <View style={styles.starters}>
      {items.map((item) => (
        <Pressable
          key={item.name}
          accessibilityRole="button"
          accessibilityLabel={`Add ${item.name}`}
          onPress={item.onPress}
          style={({ pressed }) => [styles.template, styles.starter, pressed && styles.pressed]}>
          <SymbolView name={item.icon} size={12} tintColor={colors.accent} />
          <Text style={styles.starterText}>{item.name}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const RECURRING_STARTERS = ['Home Loan EMI', 'Rent', 'Electricity'];

// An empty plan is the money flow with nothing in it yet: each empty row
// opens its editor, and the user's real day-to-day spend already shows.
function EmptyPlan({ overview, onShowSpent }: { overview: PlanOverview; onShowSpent: () => void }) {
  const recurring = RECURRING_TEMPLATES.filter((template) => RECURRING_STARTERS.includes(template.name)).map((template) => ({
    name: template.name,
    icon: template.icon,
    onPress: () => openRecurringEditor({ template }),
  }));
  const futures = FUTURE_TEMPLATES.slice(0, 2).map((template) => ({
    name: template.name,
    icon: template.icon,
    onPress: () => openFutureEditor({ template }),
  }));
  return (
    <View style={styles.view}>
      <MoneyFlow
        overview={overview}
        onIncome={() => openIncomeEditor({ salary: true })}
        onRecurring={() => openRecurringEditor()}
        onReserve={() => openFutureEditor()}
        onSpent={onShowSpent}
        starters={{ [FlowStep.Recurring]: <Starters items={recurring} />, [FlowStep.Reserve]: <Starters items={futures} /> }}
      />
    </View>
  );
}

// ── Lists ─────────────────────────────────────────────────────────────────

function accountLabel(methodId: string | null): string | null {
  const method = methodId ? getPaymentMethod(methodId) : null;
  return method ? pillLabel(method) : null;
}

function RecurringRow({ payment, todayKey, first, settled }: { payment: RecurringPayment; todayKey: string; first: boolean; settled: Set<string> }) {
  // A date that is paid or skipped is done: show the one after it.
  const due = nextDueDate(payment, todayKey);
  const next = due && settled.has(`${payment.id}|${due}`) ? nextDueDate(payment, dayKey(addDays(fromDayKey(due), 1).getTime())) : due;
  const account = accountLabel(payment.paymentMethodId);
  const meta = [repeatLabel(payment), account].filter(Boolean).join(' · ');
  const paid = payment.paymentsCount !== null ? paymentsDueBy(payment, todayKey) : null;
  const fraction = paid !== null && payment.paymentsCount ? paid / payment.paymentsCount : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${payment.name}, ${formatINR(payment.amountPaise)}, ${meta}${next ? `, next ${shortDay(next, todayKey)}` : ', ended'}`}
      onPress={() => openRecurring(payment.id)}
      style={({ pressed }) => [styles.listRow, pressed && styles.pressed]}>
      {!first ? <View style={styles.divider} /> : null}
      <CategoryIcon icon={payment.icon} tint={payment.tint} />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {payment.name}
        </Text>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {meta}
        </Text>
        {fraction !== null ? (
          <View style={styles.loanLine}>
            <View style={styles.loanTrack}>
              <View style={[styles.loanFill, { width: `${Math.max(2, fraction * 100)}%` }]} />
            </View>
            <Text style={styles.loanText}>
              {paid} of {payment.paymentsCount}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={styles.rowRight}>
        <Text style={styles.rowAmount}>
          {payment.amountVaries ? '≈ ' : ''}
          {formatINR(payment.amountPaise)}
        </Text>
        <Text style={styles.rowMeta}>{next ? relativeDay(next, todayKey) : 'Ended'}</Text>
      </View>
    </Pressable>
  );
}

function FutureCard({ reserve, todayKey }: { reserve: ReserveItem; todayKey: string }) {
  const { future, partPaise, savedPaise, monthsLeft } = reserve;
  const passed = future.dueOn < todayKey;
  const fraction = savedPaise / future.amountPaise;
  let meta = `${formatINR(partPaise)} a month · ${monthsLeft} ${monthsLeft === 1 ? 'month' : 'months'}`;
  if (savedPaise >= future.amountPaise) meta = 'All set aside';
  if (passed) meta = 'Date passed · tap to finish';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${future.name}, ${formatINR(future.amountPaise)} on ${shortDay(future.dueOn, todayKey)}, ${formatINR(savedPaise)} set aside`}
      onPress={() => openFuture(future.id)}
      style={({ pressed }) => [styles.futureCard, pressed && styles.pressed]}>
      <ProgressRing fraction={fraction} icon={future.icon} tint={future.tint} />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {future.name}
        </Text>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {formatINR(savedPaise)} of {formatINR(future.amountPaise)}
        </Text>
        <Text style={[styles.rowMeta, passed && styles.warning]} numberOfLines={1}>
          {meta}
        </Text>
      </View>
      <View style={styles.rowRight}>
        <Text style={styles.rowAmount}>{shortDay(future.dueOn, todayKey)}</Text>
        <Text style={styles.rowMeta}>{relativeDay(future.dueOn, todayKey)}</Text>
      </View>
    </Pressable>
  );
}

function incomeMeta(income: Income, todayKey: string): string {
  if (income.repeat === IncomeRepeat.Once) return `Once · ${income.onDate ? shortDay(income.onDate, todayKey) : ''}`;
  const day = `${ordinal(income.day ?? 1)} of every month`;
  return income.isSalary ? `${day} · Salary` : day;
}

function IncomeRow({ income, todayKey, first }: { income: Income; todayKey: string; first: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${income.name}, ${formatINR(income.amountPaise)}, ${incomeMeta(income, todayKey)}`}
      onPress={() => openIncomeEditor({ id: income.id })}
      style={({ pressed }) => [styles.listRow, pressed && styles.pressed]}>
      {!first ? <View style={styles.divider} /> : null}
      <CategoryIcon icon={income.isSalary ? 'banknote' : 'sparkles'} tint="green" />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {income.name}
        </Text>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {incomeMeta(income, todayKey)}
        </Text>
      </View>
      <Text style={[styles.rowAmount, styles.income]}>+{formatINR(income.amountPaise)}</Text>
    </Pressable>
  );
}

function SectionHeader({ title, detail, onAdd, addLabel }: { title: string; detail?: string; onAdd?: () => void; addLabel?: string }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
      {detail ? <Text style={styles.sectionDetail}>{detail}</Text> : null}
      {onAdd ? (
        <Pressable accessibilityRole="button" accessibilityLabel={addLabel} onPress={onAdd} hitSlop={10} style={styles.sectionAdd}>
          <SymbolView name="plus" size={14} weight="semibold" tintColor={colors.accent} />
        </Pressable>
      ) : null}
    </View>
  );
}

function monthlyTotal(recurring: RecurringPayment[]): number {
  return recurring.reduce((sum, payment) => sum + Math.round(payment.amountPaise / payment.everyMonths), 0);
}

// ── View ──────────────────────────────────────────────────────────────────

interface PlanViewProps {
  onShowSpent: () => void;
  // Scrolls the screen so that `y` (in this view) is near the top.
  onScrollTo: (y: number) => void;
}

// The Plan half of Insights: the money flow, what is coming up, the next six
// months, and the lists behind each step of the flow.
export function PlanView({ onShowSpent, onScrollTo }: PlanViewProps) {
  const now = useNow();
  const todayKey = dayKey(now);
  const overview = useDbQuery(() => loadPlanOverview(now), `plan-${todayKey}`);
  const anchors = useRef<Record<'recurring' | 'saving' | 'income', number>>({ recurring: 0, saving: 0, income: 0 });
  const settled = new Set(
    overview.due.filter((item) => item.state !== DueState.Upcoming && item.state !== DueState.Due).map((item) => `${item.recurring.id}|${item.dueOn}`),
  );

  function showIncome() {
    if (overview.incomes.length === 0) openIncomeEditor({ salary: true });
    else onScrollTo(anchors.current.income);
  }

  if (overview.isEmpty) return <EmptyPlan overview={overview} onShowSpent={onShowSpent} />;

  return (
    <View style={styles.view}>
      <MoneyFlow
        overview={overview}
        onIncome={showIncome}
        onRecurring={() => onScrollTo(anchors.current.recurring)}
        onReserve={() => onScrollTo(anchors.current.saving)}
        onSpent={onShowSpent}
      />
      <SetupSteps overview={overview} />

      <SectionHeader title="COMING UP" detail="next 5 weeks" />
      <ComingUp items={overview.timeline} todayKey={todayKey} />

      <SectionHeader title="NEXT 6 MONTHS" />
      <Forecast forecast={overview.forecast} usualSpendPaise={overview.usualSpendPaise} todayKey={todayKey} />

      <View
        onLayout={(event) => {
          anchors.current.recurring = event.nativeEvent.layout.y;
        }}>
        <SectionHeader
          title="EMIS AND BILLS"
          detail={overview.recurring.length > 0 ? `${formatINR(monthlyTotal(overview.recurring))} a month` : undefined}
          onAdd={() => openRecurringEditor()}
          addLabel="Add a recurring payment"
        />
      </View>
      {overview.recurring.length > 0 ? (
        <View style={styles.group}>
          {overview.recurring.map((payment, index) => (
            <RecurringRow key={payment.id} payment={payment} todayKey={todayKey} first={index === 0} settled={settled} />
          ))}
        </View>
      ) : (
        <Templates />
      )}

      <View
        onLayout={(event) => {
          anchors.current.saving = event.nativeEvent.layout.y;
        }}>
        <SectionHeader title="SAVING FOR" onAdd={() => openFutureEditor()} addLabel="Add a future expense" />
      </View>
      {overview.reserves.length > 0 ? (
        overview.reserves.map((reserve) => <FutureCard key={reserve.future.id} reserve={reserve} todayKey={todayKey} />)
      ) : (
        <View style={styles.templates}>
          {FUTURE_TEMPLATES.map((template) => (
            <Pressable
              key={template.name}
              accessibilityRole="button"
              accessibilityLabel={`Plan ${template.name}`}
              onPress={() => openFutureEditor({ template })}
              style={({ pressed }) => [styles.template, pressed && styles.pressed]}>
              <SymbolView name={template.icon} size={14} tintColor={colors.accent} />
              <Text style={styles.templateText}>{template.name}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <View
        onLayout={(event) => {
          anchors.current.income = event.nativeEvent.layout.y;
        }}>
        <SectionHeader title="INCOME" onAdd={() => openIncomeEditor()} addLabel="Add income" />
      </View>
      {overview.incomes.length > 0 ? (
        <View style={styles.group}>
          {overview.incomes.map((income, index) => (
            <IncomeRow key={income.id} income={income} todayKey={todayKey} first={index === 0} />
          ))}
        </View>
      ) : null}

      {overview.doneFutures.length > 0 ? (
        <>
          <SectionHeader title="DONE" />
          <View style={styles.group}>
            {overview.doneFutures.map((future, index) => (
              <Pressable
                key={future.id}
                accessibilityRole="button"
                onPress={() => openFuture(future.id)}
                style={({ pressed }) => [styles.listRow, styles.doneRow, pressed && styles.pressed]}>
                {index > 0 ? <View style={styles.divider} /> : null}
                <CategoryIcon icon={future.icon} tint={future.tint} size="small" />
                <Text style={[styles.rowTitle, styles.rowText]} numberOfLines={1}>
                  {future.name}
                </Text>
                <Text style={styles.rowMeta}>{formatINR(future.amountPaise)}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}
