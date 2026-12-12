import React, { useState } from 'react';
import {
  Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useRouter } from 'expo-router';

import { GlassCard, theme } from '../src/design/components';
import { neon } from '../src/design/tokens';
import { useAlfred } from '../src/data/store';
import { ACCOUNT_TEMPLATES } from '../src/domain/templates';

/**
 * Écran Gérer (menu ☰) — CRUD minimal du jalon 2, dans l'esprit Alfred :
 * ajouter une transaction, un compte depuis un modèle, une pochette.
 * Tout passe par la couche repository (SQLite), rien n'est codé en dur.
 */

function Chips(props: {
  options: { id: string; label: string; color?: string }[];
  value: string | undefined;
  onChange: (id: string) => void;
}) {
  return (
    <View style={styles.chips}>
      {props.options.map((o) => {
        const active = o.id === props.value;
        return (
          <Pressable
            key={o.id}
            onPress={() => props.onChange(o.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.chip, active && styles.chipActive]}
          >
            <Text style={[styles.chipText, active && styles.chipTextActive,
              o.color ? { color: o.color } : null]}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function parseEuros(text: string): number {
  return Number(text.replace(/\s/g, '').replace(',', '.'));
}

export default function GererScreen() {
  const router = useRouter();
  const store = useAlfred();
  const { data } = store;
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Transaction
  const [txLabel, setTxLabel] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txKind, setTxKind] = useState<'expense' | 'income'>('expense');
  const [txAccount, setTxAccount] = useState<string | undefined>(undefined);
  const [txPocket, setTxPocket] = useState<string | undefined>(undefined);

  // Compte
  const [templateId, setTemplateId] = useState('livret-a');
  const [accountName, setAccountName] = useState('');
  const [opening, setOpening] = useState('');

  // Pochette
  const [pocketName, setPocketName] = useState('');
  const [pocketColor, setPocketColor] = useState<string>(neon.cyan);

  const run = async (fn: () => Promise<string>) => {
    setError(null);
    setMessage(null);
    try {
      setMessage(await fn());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const accountId = txAccount ?? store.mainAccount?.id;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Pressable onPress={() => router.back()} accessibilityRole="button" style={styles.back}>
        <Text style={styles.backText}>‹ Retour</Text>
      </Pressable>
      <Text style={styles.title}>Gérer</Text>
      {message ? <Text style={styles.ok}>{message}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!store.persistent ? (
        <Text style={styles.error}>
          Base SQLite non active : les ajouts ne seront pas conservés après fermeture.
        </Text>
      ) : null}

      <GlassCard title="Ajouter une transaction">
        <TextInput value={txLabel} onChangeText={setTxLabel} placeholder="Libellé"
          placeholderTextColor={theme.muted} style={styles.input}
          accessibilityLabel="Libellé de la transaction" />
        <TextInput value={txAmount} onChangeText={setTxAmount} placeholder="Montant en €"
          placeholderTextColor={theme.muted} style={styles.input} keyboardType="decimal-pad"
          accessibilityLabel="Montant en euros" />
        <Chips
          options={[
            { id: 'expense', label: 'Dépense' },
            { id: 'income', label: 'Revenu' },
          ]}
          value={txKind}
          onChange={(id) => setTxKind(id as 'expense' | 'income')}
        />
        <Text style={styles.label}>Compte</Text>
        <Chips
          options={data.accounts.filter((a) => !a.archivedAt)
            .map((a) => ({ id: a.id, label: a.name, color: a.color }))}
          value={accountId}
          onChange={setTxAccount}
        />
        <Text style={styles.label}>Pochette (optionnel)</Text>
        <Chips
          options={[{ id: '', label: 'Aucune' },
            ...data.pockets.filter((p) => !p.archivedAt)
              .map((p) => ({ id: p.id, label: p.name, color: p.color }))]}
          value={txPocket ?? ''}
          onChange={(id) => setTxPocket(id || undefined)}
        />
        <Pressable
          style={styles.button} accessibilityRole="button"
          onPress={() => run(async () => {
            if (!accountId) throw new Error('Aucun compte : ajoute d’abord un compte.');
            const amount = parseEuros(txAmount);
            if (!Number.isFinite(amount) || amount <= 0) throw new Error('Montant invalide.');
            await store.addTransaction({
              label: txLabel, amountEuros: amount, kind: txKind,
              accountId, pocketId: txPocket,
            });
            setTxLabel(''); setTxAmount('');
            return 'Transaction ajoutée.';
          })}
        >
          <Text style={styles.buttonText}>Ajouter la transaction</Text>
        </Pressable>
      </GlassCard>

      <GlassCard title="Ajouter un compte (modèle)">
        <Chips
          options={ACCOUNT_TEMPLATES.map((t) => ({ id: t.id, label: t.label }))}
          value={templateId}
          onChange={setTemplateId}
        />
        <Text style={styles.muted}>
          {ACCOUNT_TEMPLATES.find((t) => t.id === templateId)?.description}
        </Text>
        <TextInput value={accountName} onChangeText={setAccountName}
          placeholder="Nom (optionnel)" placeholderTextColor={theme.muted}
          style={styles.input} accessibilityLabel="Nom du compte" />
        <TextInput value={opening} onChangeText={setOpening}
          placeholder="Solde d'ouverture en € (optionnel)"
          placeholderTextColor={theme.muted} style={styles.input}
          keyboardType="decimal-pad" accessibilityLabel="Solde d'ouverture en euros" />
        <Pressable
          style={styles.button} accessibilityRole="button"
          onPress={() => run(async () => {
            const openingEuros = opening.trim() ? parseEuros(opening) : undefined;
            if (openingEuros !== undefined && !Number.isFinite(openingEuros)) {
              throw new Error('Solde d’ouverture invalide.');
            }
            const account = await store.addAccountFromTemplate(
              templateId, accountName || undefined, openingEuros,
            );
            setAccountName(''); setOpening('');
            return `Compte « ${account.name} » créé.`;
          })}
        >
          <Text style={styles.buttonText}>Créer le compte</Text>
        </Pressable>
      </GlassCard>

      <GlassCard title="Créer une pochette">
        <TextInput value={pocketName} onChangeText={setPocketName}
          placeholder="Nom (ex. Vacances)" placeholderTextColor={theme.muted}
          style={styles.input} accessibilityLabel="Nom de la pochette" />
        <Chips
          options={Object.entries(neon).map(([name, color]) => ({ id: color, label: '●', color }))}
          value={pocketColor}
          onChange={setPocketColor}
        />
        <Pressable
          style={styles.button} accessibilityRole="button"
          onPress={() => run(async () => {
            if (!pocketName.trim()) throw new Error('Nom de pochette manquant.');
            const pocket = await store.addPocket(pocketName, pocketColor);
            setPocketName('');
            return `Pochette « ${pocket.name} » créée.`;
          })}
        >
          <Text style={styles.buttonText}>Créer la pochette</Text>
        </Pressable>
      </GlassCard>

      <GlassCard title="Comptes et pochettes actuels">
        {data.accounts.map((a) => (
          <Text key={a.id} style={styles.rowText}>🏦 {a.name}</Text>
        ))}
        {data.pockets.map((p) => (
          <Text key={p.id} style={[styles.rowText, { color: p.color }]}>● {p.name}</Text>
        ))}
      </GlassCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.background },
  content: { paddingTop: 48, paddingBottom: 48 },
  back: { marginHorizontal: 16, minHeight: 44, justifyContent: 'center' },
  backText: { color: theme.primary, fontSize: 16, fontWeight: '700' },
  title: { color: theme.text, fontSize: 28, fontWeight: '800', marginHorizontal: 16 },
  ok: { color: theme.success, marginHorizontal: 16, marginTop: 8 },
  error: { color: theme.warning, marginHorizontal: 16, marginTop: 8 },
  label: { color: theme.muted, fontSize: 12, marginTop: 12, marginBottom: 6 },
  muted: { color: theme.muted, fontSize: 13, marginTop: 8 },
  input: {
    backgroundColor: theme.input, borderColor: theme.border, borderWidth: 1,
    borderRadius: 14, color: theme.text, fontSize: 16,
    paddingHorizontal: 14, paddingVertical: 12, marginTop: 10,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  chip: {
    borderColor: theme.border, borderWidth: 1, borderRadius: 999,
    paddingHorizontal: 12, paddingVertical: 8, minHeight: 36, justifyContent: 'center',
  },
  chipActive: { backgroundColor: theme.primarySoft, borderColor: theme.primary },
  chipText: { color: theme.muted, fontSize: 14 },
  chipTextActive: { color: theme.text, fontWeight: '700' },
  button: {
    backgroundColor: theme.primary2, borderRadius: 14, marginTop: 16,
    paddingVertical: 14, alignItems: 'center', minHeight: 48, justifyContent: 'center',
  },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  rowText: { color: theme.text, fontSize: 15, paddingVertical: 4 },
});
