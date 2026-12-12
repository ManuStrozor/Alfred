import React, { useMemo, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';

import {
  AlfredInput, Chips, FormField, ModalScreen, PrimaryButton,
} from '../src/design/components';
import { useAlfred } from '../src/data/store';
import { eurosToCents } from '../src/domain/money';
import { eurosText, parseEuros, useRun } from '../src/design/screenHelpers';

/**
 * Ajouter / modifier une transaction — gas/modals/Transaction.html :
 * Montant (€), Date, Libellé, Règle (facultatif), Catégorie
 * (facultatif). La règle est la pochette d'affectation ; le compte
 * (fondamental dynamique) est choisi en plus.
 */
export default function TransactionScreen() {
  const router = useRouter();
  const run = useRun();
  const store = useAlfred();
  const params = useLocalSearchParams<{ id?: string }>();
  const existing = params.id
    ? store.data.transactions.find((t) => t.id === params.id) : undefined;

  const [amount, setAmount] = useState(
    existing ? eurosText(existing.amountCents) : '',
  );
  const [sign, setSign] = useState<'expense' | 'income'>(
    existing && existing.amountCents > 0 ? 'income' : 'expense',
  );
  const [date, setDate] = useState(existing?.date ?? store.today);
  const [label, setLabel] = useState(existing?.label ?? '');
  const [accountId, setAccountId] = useState<string | undefined>(existing?.accountId);
  const [pocketId, setPocketId] = useState<string | undefined>(
    existing?.pocketAssignments[0]?.pocketId,
  );
  const [category, setCategory] = useState(existing?.categoryId ?? '');

  const accounts = store.data.accounts.filter((a) => !a.archivedAt);
  const pockets = store.data.pockets.filter((p) => !p.archivedAt);
  const effectiveAccount = accountId ?? store.mainAccount?.id;
  const title = useMemo(
    () => (existing ? 'Modifier la transaction' : 'Ajouter une transaction'),
    [existing],
  );

  return (
    <ModalScreen title={title} onBack={() => router.back()}>
      <FormField label="Montant (€)">
        <AlfredInput
          value={amount} onChangeText={setAmount}
          placeholder="0,00" keyboardType="decimal-pad"
          accessibilityLabel="Montant en euros"
        />
      </FormField>
      <Chips
        options={[
          { id: 'expense', label: 'Dépense' },
          { id: 'income', label: 'Revenu' },
        ]}
        value={sign}
        onChange={(id) => setSign(id as 'expense' | 'income')}
      />
      <FormField label="Date">
        <AlfredInput
          value={date} onChangeText={setDate}
          placeholder="AAAA-MM-JJ" accessibilityLabel="Date de la transaction"
        />
      </FormField>
      <FormField label="Libellé">
        <AlfredInput
          value={label} onChangeText={setLabel}
          placeholder="Ikea, Leclerc, Retrait…" maxLength={80}
          accessibilityLabel="Libellé de la transaction"
        />
      </FormField>
      <FormField label="Compte">
        <Chips
          options={accounts.map((a) => ({ id: a.id, label: a.name, color: a.color }))}
          value={effectiveAccount}
          onChange={setAccountId}
        />
      </FormField>
      <FormField label="Règle (facultatif)">
        <Chips
          options={[
            { id: '', label: '—' },
            ...pockets.map((p) => ({ id: p.id, label: p.name, color: p.color })),
          ]}
          value={pocketId ?? ''}
          onChange={(id) => setPocketId(id || undefined)}
        />
      </FormField>
      <FormField label="Catégorie (facultatif)">
        <AlfredInput
          value={category} onChangeText={setCategory}
          placeholder="—" accessibilityLabel="Catégorie de la transaction"
        />
      </FormField>
      <PrimaryButton
        label={existing ? 'Enregistrer' : 'Ajouter'}
        onPress={() => run(async () => {
          const value = parseEuros(amount);
          if (!Number.isFinite(value) || value <= 0 || !date.trim() || !label.trim()) {
            throw new Error('Montant, date et libellé obligatoires');
          }
          if (!effectiveAccount) throw new Error('Aucun compte : ajoute d’abord un compte.');
          if (existing) {
            const cents = eurosToCents(value);
            await store.updateTransaction({
              ...existing,
              label: label.trim(),
              date: date.trim(),
              accountId: effectiveAccount,
              amountCents: sign === 'expense' ? -cents : cents,
              categoryId: category.trim() || undefined,
              pocketAssignments: pocketId
                ? [{ pocketId, amountCents: cents }] : [],
            });
            router.back();
            return '✅ Transaction modifiée';
          }
          await store.addTransaction({
            label, amountEuros: value, kind: sign,
            accountId: effectiveAccount, pocketId, date: date.trim(),
            categoryId: category.trim() || undefined,
          });
          router.back();
          return '✅ Transaction ajoutée';
        })}
      />
    </ModalScreen>
  );
}
