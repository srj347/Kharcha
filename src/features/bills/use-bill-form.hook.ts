import { useEffect, useRef, useState } from 'react';

import { getBill } from '@/db/bills.repo';
import { getSplitShares } from '@/db/splits.repo';
import type { Person, TransactionRow } from '@/db/types';
import { createId } from '@/shared/utils/id';
import { paiseToInputText } from '@/shared/utils/money';

import { readBillForm, toggleEveryone, togglePerson, type ExtraRow, type ItemRow } from './bill-form';
import { deleteBillPhoto } from './bill-photos';
import type { ScannedBill } from './receipt-parser';

export interface BillPerson {
  id: string;
  name: string;
}

// Who a tap on an item adds: the user (null), one person, or everyone.
export const EVERYONE = 'everyone';
export type Brush = string | null;

function blankItem(): ItemRow {
  return { key: createId(), name: '', quantityText: '', amountText: '', people: [] };
}

function isBlank(row: ItemRow): boolean {
  return !row.name.trim() && !row.amountText;
}

// The list always ends with one blank row to type the next item into.
function withBlankLast(items: ItemRow[]): ItemRow[] {
  const last = items.at(-1);
  return last && isBlank(last) ? items : [...items, blankItem()];
}

function initialState(expense: TransactionRow | null) {
  const bill = expense ? getBill(expense.id) : null;
  const people = new Map<string, BillPerson>();
  if (expense) getSplitShares(expense.id).forEach((share) => people.set(share.personId, { id: share.personId, name: share.personName }));
  bill?.items.forEach((item) =>
    item.people.forEach((person) => {
      if (person.personId && person.name) people.set(person.personId, { id: person.personId, name: person.name });
    }),
  );
  const items: ItemRow[] = (bill?.items ?? []).map((item) => ({
    key: item.id,
    name: item.name,
    quantityText: item.quantity === 1 ? '' : String(item.quantity),
    amountText: paiseToInputText(item.amountPaise),
    people: item.people.map((person) => person.personId),
  }));
  const extras: ExtraRow[] = (bill?.extras ?? []).map((extra) => ({
    key: createId(),
    label: extra.label,
    amountText: paiseToInputText(Math.abs(extra.amountPaise)),
    negative: extra.amountPaise < 0,
  }));
  return {
    items: withBlankLast(items),
    extras,
    totalText: expense ? paiseToInputText(expense.amountPaise) : '',
    people: [...people.values()],
    photoPath: bill?.photoPath ?? null,
  };
}

export function useBillForm(expense: TransactionRow | null) {
  const [initial] = useState(() => initialState(expense));
  const [items, setItems] = useState(initial.items);
  const [extras, setExtras] = useState(initial.extras);
  const [totalText, setTotalText] = useState(initial.totalText);
  const [people, setPeople] = useState<BillPerson[]>(initial.people);
  const [brush, setBrush] = useState<Brush>(initial.people[0]?.id ?? null);
  const [photoPath, setPhotoPath] = useState(initial.photoPath);

  // A photo is a file, so it outlives the form. When the editor closes, the
  // file that the saved bill does not use is deleted: a new photo when the
  // bill is not saved, or the old one when a saved bill got a new photo.
  const photo = useRef({ path: initial.photoPath, saved: false });
  useEffect(() => {
    photo.current.path = photoPath;
  }, [photoPath]);
  useEffect(() => {
    const kept = initial.photoPath;
    const state = photo.current;
    return () => {
      if (state.saved && kept !== state.path) deleteBillPhoto(kept);
      if (!state.saved && state.path !== kept) deleteBillPhoto(state.path);
    };
  }, [initial.photoPath]);

  const outcome = readBillForm({ items, extras, totalText, photoPath });

  // A new photo replaces the one taken before it in this editor.
  function attachPhoto(path: string | null) {
    if (photoPath !== initial.photoPath) deleteBillPhoto(photoPath);
    setPhotoPath(path);
  }

  function markSaved() {
    photo.current.saved = true;
  }

  // What the receipt parser read replaces the items, charges and total.
  function fillFromScan(scan: ScannedBill) {
    const rows: ItemRow[] = scan.items.map((item) => ({
      key: createId(),
      name: item.name,
      quantityText: item.quantity === 1 ? '' : String(item.quantity),
      amountText: paiseToInputText(item.amountPaise),
      people: [],
    }));
    setItems(withBlankLast(rows));
    setExtras(
      scan.extras.map((extra) => ({ key: createId(), label: extra.label, amountText: paiseToInputText(Math.abs(extra.amountPaise)), negative: extra.amountPaise < 0 })),
    );
    setTotalText(scan.totalPaise === null ? '' : paiseToInputText(scan.totalPaise));
  }

  function changeItem(key: string, changes: Partial<ItemRow>) {
    setItems((current) => current.map((item) => (item.key === key ? { ...item, ...changes } : item)));
  }

  // A field of a row got the focus. When it is the last row, the next blank
  // row comes now, before any typing: mounting a row while the user types
  // drops the letters typed in that moment. Blank rows left behind go.
  function focusRow(key: string) {
    setItems((current) => {
      const kept = current.filter((item, index) => item.key === key || !isBlank(item) || index === current.length - 1);
      return kept.at(-1)?.key === key ? [...kept, blankItem()] : withBlankLast(kept);
    });
  }

  function removeItem(key: string) {
    setItems((current) => withBlankLast(current.filter((item) => item.key !== key)));
  }

  function addExtra(label = '', negative = false) {
    setExtras((current) => [...current, { key: createId(), label, amountText: '', negative }]);
  }

  function changeExtra(key: string, changes: Partial<ExtraRow>) {
    setExtras((current) => current.map((extra) => (extra.key === key ? { ...extra, ...changes } : extra)));
  }

  function removeExtra(key: string) {
    setExtras((current) => current.filter((extra) => extra.key !== key));
  }

  function addPerson(person: Person) {
    setPeople((current) => (current.some((item) => item.id === person.id) ? current : [...current, { id: person.id, name: person.name }]));
    setBrush(person.id);
  }

  // The person leaves the bill and every item they were on.
  function removePerson(id: string) {
    setPeople((current) => current.filter((person) => person.id !== id));
    setItems((current) => current.map((item) => ({ ...item, people: item.people.filter((personId) => personId !== id) })));
    setBrush((current) => (current === id ? null : current));
  }

  // A tap on an item with the chosen brush.
  function tapItem(key: string) {
    const everyone: (string | null)[] = [null, ...people.map((person) => person.id)];
    setItems((current) =>
      current.map((item) => {
        if (item.key !== key) return item;
        return { ...item, people: brush === EVERYONE ? toggleEveryone(item.people, everyone) : togglePerson(item.people, brush) };
      }),
    );
  }

  return {
    isEmpty: items.every(isBlank),
    items,
    extras,
    totalText,
    setTotalText,
    people,
    brush,
    setBrush,
    outcome,
    changeItem,
    focusRow,
    removeItem,
    addExtra,
    changeExtra,
    removeExtra,
    addPerson,
    removePerson,
    tapItem,
    photoPath,
    attachPhoto,
    markSaved,
    fillFromScan,
  };
}
