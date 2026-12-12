import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import {
  AlfredInput, Chips, FormField, ModalScreen, PrimaryButton, useTheme,
} from '../src/design/components';
import { useAlfred } from '../src/data/store';
import { eurosToCents } from '../src/domain/money';
import { eurosText, parseEuros, useRun } from '../src/design/screenHelpers';

const MONTH_PILLS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun',
  'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];

/**
 * Ajouter / modifier une charge — gas/modals/PrevLine.html :
 * Libellé, Montant avec bouton signe −/+, Type (compte), Règle
 * budgétaire en pills, Période Début/Fin, Récurrence en pills de mois.
 * Le type devient le compte dynamique, la règle la pochette ; un
 * transfert d'épargne récurrent reste possible (fondamental nouveau).
 */
export default function ChargeScreen() {
  const router = useRouter();
  const run = useRun();
  const theme = useTheme();
  const store = useAlfred();
  const params = useLocalSearchParams<{ id?: string }>();
  const existing = params.id
    ? store.data.recurring.find((f) => f.id === params.id) : undefined;

  const [label, setLabel] = useState(existing?.label ?? '');
  const [amount, setAmount] = useState(
    existing ? eurosText(existing.amountCents) : '',
  );
  const [sign, setSign] = useState<1 | -1>(
    existing && existing.amountCents > 0 && existing.kind === 'income' ? 1 : -1,
  );
  const [kind, setKind] = useState<'expense' | 'income' | 'transfer'>(
    existing?.kind ?? 'expense',
  );
  const [accountId, setAccountId] = useState<string | undefined>(
    existing?.accountId ?? existing?.fromAccountId,
  );
  const [toAccountId, setToAccountId] = useState<string | undefined>(
    existing?.toAccountId,
  );
  const [pocketId, setPocketId] = useState<string | undefined>(existing?.pocketId);
  const [day, setDay] = useState(
    String(existing?.dayOfMonth ?? Number(existing?.startDate.slice(8, 10) ?? 5)),
  );
  const [interval, setInterval] = useState(String(existing?.intervalMonths ?? 1));
  const [startMonth, setStartMonth] = useState(
    existing?.startDate.slice(0, 7) ?? store.today.slice(0, 7),
  );
  const [endMonth, setEndMonth] = useState(existing?.endDate?.slice(0, 7) ?? '');
  const [activeMonths, setActiveMonths] = useState<number[]>(
    existing?.activeMonths ?? [],
  );

  const accounts = store.data.accounts.filter((a) => !a.archivedAt);
  const pockets = store.data.pockets.filter((p) => !p.archivedAt);
  const effectiveAccount = accountId ?? store.mainAccount?.id;

  const toggleMonth = (month: number) => {
    setActiveMonths((prev) => (prev.includes(month)
      ? prev.filter((m) => m !== month)
      : [...prev, month].sort((a, b) => a - b)));
  };

  return (
    <ModalScreen
      title={existing ? 'Modifier la charge' : 'Ajouter une charge'}
      onBack={() => router.back()}
    >
      <FormField label="Libellé">
        <AlfredInput
          value={label} onChangeText={setLabel}
          placeholder="Netflix, Loyer, Salaire…"
          accessibilityLabel="Libellé de la charge"
        />
      </FormField>

      <FormField label="Montant">
        <View style={styles.amountRow}>
          <Pressable
            accessibilityRole="button" accessibilityLabel="Basculer signe"
            onPress={() => {
              const next = sign === 1 ? -1 : 1;
              setSign(next as 1 | -1);
              if (kind !== 'transfer') setKind(next === 1 ? 'income' : 'expense');
            }}
            style={[styles.signBtn, {
              borderColor: theme.border, backgroundColor: theme.surfaceSoft,
            }, sign === 1 && { backgroundColor: theme.successSoft }]}
          >
            <Text style={[styles.signText, { color: theme.text }]}>
              {sign === 1 ? '+' : '−'}
            </Text>
          </Pressable>
          <View style={{ flex: 1 }}>
            <AlfredInput
              value={amount} onChangeText={setAmount}
              placeholder="0.00" keyboardType="decimal-pad"
              accessibilityLabel="Montant de la charge en euros"
            />
          </View>
        </View>
      </FormField>

      <Chips
        options={[
          { id: 'expense', label: 'Charge' },
          { id: 'income', label: 'Revenu (paie…)' },
          { id: 'transfer', label: 'Transfert épargne' },
        ]}
        value={kind}
        onChange={(id) => {
          const next = id as 'expense' | 'income' | 'transfer';
          setKind(next);
          if (next === 'income') setSign(1);
          if (next === 'expense') setSign(-1);
        }}
      />

      <FormField label={kind === 'transfer' ? 'Depuis (compte)' : 'Type (compte)'}>
        <Chips
          options={accounts.map((a) => ({ id: a.id, label: a.name, color: a.color }))}
          value={effectiveAccount}
          onChange={setAccountId}
        />
      </FormField>
      {kind === 'transfer' ? (
        <FormField label="Vers (compte)">
          <Chips
            options={accounts.map((a) => ({ id: a.id, label: a.name, color: a.color }))}
            value={toAccountId}
            onChange={setToAccountId}
          />
        </FormField>
      ) : null}

      <FormField label="Règle budgétaire">
        <Chips
          options={[
            { id: '', label: '—' },
            ...pockets.map((p) => ({ id: p.id, label: p.name, color: p.color })),
          ]}
          value={pocketId ?? ''}
          onChange={(id) => setPocketId(id || undefined)}
        />
      </FormField>

      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <FormField label="Début">
            <AlfredInput
              value={startMonth} onChangeText={setStartMonth}
              placeholder="AAAA-MM" accessibilityLabel="Mois de début"
            />
          </FormField>
        </View>
        <View style={{ flex: 1 }}>
          <FormField label="Fin (optionnel)">
            <AlfredInput
              value={endMonth} onChangeText={setEndMonth}
              placeholder="AAAA-MM" accessibilityLabel="Mois de fin"
            />
          </FormField>
        </View>
      </View>

      <FormField label="Jour du mois (paie : entre 25 et 30)">
        <AlfredInput
          value={day} onChangeText={setDay}
          placeholder="Jour (1-31)" keyboardType="number-pad"
          accessibilityLabel="Jour du mois"
        />
      </FormField>
      <FormField label="Fréquence">
        <Chips
          options={[
            { id: '1', label: 'Mensuel' },
            { id: '3', label: 'Trimestriel' },
            { id: '12', label: 'Annuel' },
          ]}
          value={interval}
          onChange={setInterval}
        />
      </FormField>

      <FormField label="Récurrence (vide = tous les mois)">
        <Chips
          options={MONTH_PILLS.map((labelText, i) => ({
            id: String(i + 1), label: labelText,
          }))}
          value={undefined}
          onChange={(id) => toggleMonth(Number(id))}
        />
        {activeMonths.length > 0 ? (
          <Text style={{ color: theme.muted, fontSize: 13 }}>
            Mois actifs : {activeMonths.map((m) => MONTH_PILLS[m - 1]).join(', ')}
          </Text>
        ) : null}
      </FormField>

      <PrimaryButton
        label="Enregistrer"
        onPress={() => run(async () => {
          const value = parseEuros(amount);
          if (!Number.isFinite(value) || value <= 0) throw new Error('Montant invalide');
          if (!label.trim()) throw new Error('Libellé ou montant requis');
          const dayNumber = Number(day);
          if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 31) {
            throw new Error('Jour invalide.');
          }
          if (!/^\d{4}-\d{2}$/.test(startMonth.trim())) {
            throw new Error('Mois de début invalide (AAAA-MM).');
          }
          if (endMonth.trim() && !/^\d{4}-\d{2}$/.test(endMonth.trim())) {
            throw new Error('Mois de fin invalide (AAAA-MM).');
          }
          if (!effectiveAccount) throw new Error('Aucun compte.');
          if (kind === 'transfer' && !toAccountId) {
            throw new Error('Choisis le compte de destination.');
          }
          const cents = eurosToCents(value);
          const startDate = existing && existing.startDate.slice(0, 7) === startMonth.trim()
            ? existing.startDate
            : `${startMonth.trim()}-${String(Math.min(dayNumber, 28)).padStart(2, '0')}`;
          const forecast = {
            label: label.trim(),
            kind,
            amountCents: kind === 'transfer' ? cents : sign * cents,
            accountId: kind === 'transfer' ? undefined : effectiveAccount,
            fromAccountId: kind === 'transfer' ? effectiveAccount : undefined,
            toAccountId: kind === 'transfer' ? toAccountId : undefined,
            pocketId,
            intervalMonths: Number(interval),
            dayOfMonth: dayNumber,
            startDate,
            endDate: endMonth.trim() ? `${endMonth.trim()}-28` : undefined,
            activeMonths: activeMonths.length ? activeMonths : undefined,
          };
          if (existing) {
            await store.updateRecurring({ ...existing, ...forecast });
            router.back();
            return '✅ Charge modifiée';
          }
          await store.addRecurring(forecast);
          router.back();
          return '✅ Charge ajoutée';
        })}
      />
    </ModalScreen>
  );
}

const styles = StyleSheet.create({
  amountRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  signBtn: {
    width: 48, height: 48, borderRadius: 10, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  signText: { fontSize: 22, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 12 },
});
