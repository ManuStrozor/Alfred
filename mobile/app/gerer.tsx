import React, { useState } from 'react';
import {
  Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useRouter } from 'expo-router';

import { GlassCard, theme } from '../src/design/components';
import { neon } from '../src/design/tokens';
import { useAlfred } from '../src/data/store';
import { ACCOUNT_TEMPLATES } from '../src/domain/templates';
import { generateOccurrences } from '../src/domain/forecast';
import { addDays } from '../src/domain/dates';
import { formatEUR, eurosToCents } from '../src/domain/money';
import { pocketBalance } from '../src/domain/pockets';
import type { Transaction } from '../src/domain/types';

/**
 * Écran Gérer (menu ☰) — CRUD du jalon 3, dans l'esprit Alfred :
 * transaction (ajout, édition, suppression), charges récurrentes
 * (créer, lister avec prochaine occurrence, supprimer), transferts
 * typés entre comptes, allocations de pochettes, compte depuis un
 * modèle, pochette. Tout passe par la couche repository (SQLite).
 * Jalon 4 (décisions Manu) : pochettes-sous-comptes tenues par Alfred
 * pour n'importe quelle banque, alimentées à la paie, prélèvements
 * rattachés par organisme ; paie déclarée ou détectée puis confirmée,
 * aucun jour par défaut, bascule discrète sans écran bilan.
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

function Row(props: {
  label: string;
  detail?: string;
  color?: string;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.rowMain}>
        <Text style={[styles.rowText, props.color ? { color: props.color } : null]}>
          {props.label}
        </Text>
        {props.detail ? <Text style={styles.muted}>{props.detail}</Text> : null}
      </View>
      {props.onEdit ? (
        <Pressable onPress={props.onEdit} accessibilityRole="button"
          accessibilityLabel={`Éditer ${props.label}`} style={styles.smallButton}>
          <Text style={styles.smallButtonText}>Éditer</Text>
        </Pressable>
      ) : null}
      {props.onDelete ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Supprimer ${props.label}`}
          style={styles.smallButton}
          onPress={() => Alert.alert(
            'Supprimer ?', props.label,
            [
              { text: 'Annuler', style: 'cancel' },
              { text: 'Supprimer', style: 'destructive', onPress: props.onDelete },
            ],
          )}
        >
          <Text style={[styles.smallButtonText, { color: theme.danger }]}>Suppr.</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function parseEuros(text: string): number {
  return Number(text.replace(/\s/g, '').replace(',', '.'));
}

export default function GererScreen() {
  const router = useRouter();
  const store = useAlfred();
  const { data, today } = store;
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Transaction (ajout ou édition)
  const [editingTxId, setEditingTxId] = useState<string | undefined>(undefined);
  const [txLabel, setTxLabel] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState('');
  const [txKind, setTxKind] = useState<'expense' | 'income'>('expense');
  const [txAccount, setTxAccount] = useState<string | undefined>(undefined);
  const [txPocket, setTxPocket] = useState<string | undefined>(undefined);

  // Charge récurrente
  const [chargeLabel, setChargeLabel] = useState('');
  const [chargeAmount, setChargeAmount] = useState('');
  const [chargeKind, setChargeKind] = useState<'expense' | 'income'>('expense');
  const [chargeDay, setChargeDay] = useState('5');
  const [chargeInterval, setChargeInterval] = useState('1');
  const [chargeAccount, setChargeAccount] = useState<string | undefined>(undefined);
  const [chargePocket, setChargePocket] = useState<string | undefined>(undefined);

  // Transfert
  const [trLabel, setTrLabel] = useState('');
  const [trAmount, setTrAmount] = useState('');
  const [trFrom, setTrFrom] = useState<string | undefined>(undefined);
  const [trTo, setTrTo] = useState<string | undefined>(undefined);

  // Allocation pochette
  const [allocPocket, setAllocPocket] = useState<string | undefined>(undefined);
  const [allocAmount, setAllocAmount] = useState('');
  const [allocSign, setAllocSign] = useState<'in' | 'out'>('in');

  // Compte
  const [templateId, setTemplateId] = useState('livret-a');
  const [accountName, setAccountName] = useState('');
  const [opening, setOpening] = useState('');

  // Paie
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState('');

  // Pochette
  const [pocketName, setPocketName] = useState('');
  const [pocketColor, setPocketColor] = useState<string>(neon.cyan);
  const [pocketFunding, setPocketFunding] = useState('');
  const [pocketMerchants, setPocketMerchants] = useState('');
  const [configPocket, setConfigPocket] = useState<string | undefined>(undefined);
  const [configFunding, setConfigFunding] = useState('');
  const [configMerchants, setConfigMerchants] = useState('');

  const run = async (fn: () => Promise<string>) => {
    setError(null);
    setMessage(null);
    try {
      setMessage(await fn());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const accounts = data.accounts.filter((a) => !a.archivedAt);
  const pockets = data.pockets.filter((p) => !p.archivedAt);
  const accountId = txAccount ?? store.mainAccount?.id;
  const accountOptions = accounts.map((a) => ({ id: a.id, label: a.name, color: a.color }));
  const pocketOptions = [
    { id: '', label: 'Aucune' },
    ...pockets.map((p) => ({ id: p.id, label: p.name, color: p.color })),
  ];

  const startEditTx = (tx: Transaction) => {
    setEditingTxId(tx.id);
    setTxLabel(tx.label);
    setTxAmount(String(Math.abs(tx.amountCents) / 100).replace('.', ','));
    setTxDate(tx.date);
    setTxKind(tx.amountCents < 0 ? 'expense' : 'income');
    setTxAccount(tx.accountId);
    setTxPocket(tx.pocketAssignments[0]?.pocketId);
    setMessage(`Édition de « ${tx.label} » : modifie puis enregistre.`);
  };

  const recentTx = [...data.transactions]
    .sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 20);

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


      <GlassCard title="Paie">
        <Text style={styles.muted}>
          Aucun jour de paie par défaut : déclare-la quand elle arrive, ou
          confirme celle qu'Alfred détecte sur ton compte. À la bascule,
          tes pochettes sont alimentées et le reste est ton reste à vivre.
        </Text>
        {store.payCandidates.map((candidate) => (
          <View key={candidate.transactionId}>
            <Text style={styles.rowText}>
              Paie détectée ? {formatEUR(candidate.amountCents)} le {candidate.date}
              {' '}({candidate.reasons.join(', ')})
            </Text>
            <Pressable
              style={styles.button} accessibilityRole="button"
              onPress={() => run(async () => {
                const result = await store.confirmDetectedPay(candidate.transactionId);
                return `Paie confirmée pour ${result.fundsMonth} : `
                  + `${formatEUR(Math.round(result.reservedEuros * 100))} réservés en pochettes, `
                  + `reste à vivre ${formatEUR(Math.round(result.resteAVivreEuros * 100))}.`;
              })}
            >
              <Text style={styles.buttonText}>Oui, c'est ma paie</Text>
            </Pressable>
          </View>
        ))}
        <TextInput value={payAmount} onChangeText={setPayAmount}
          placeholder="Montant de la paie en €" placeholderTextColor={theme.muted}
          style={styles.input} keyboardType="decimal-pad"
          accessibilityLabel="Montant de la paie en euros" />
        <TextInput value={payDate} onChangeText={setPayDate}
          placeholder={`Date de réception AAAA-MM-JJ (défaut ${today})`}
          placeholderTextColor={theme.muted} style={styles.input}
          accessibilityLabel="Date de réception de la paie" />
        <Pressable
          style={styles.button} accessibilityRole="button"
          onPress={() => run(async () => {
            const accId = store.mainAccount?.id;
            if (!accId) throw new Error('Aucun compte principal.');
            const amount = parseEuros(payAmount);
            if (!Number.isFinite(amount) || amount <= 0) throw new Error('Montant invalide.');
            const result = await store.declarePay({
              amountEuros: amount, accountId: accId,
              date: payDate.trim() || today,
            });
            setPayAmount(''); setPayDate('');
            return `Paie déclarée pour ${result.fundsMonth} : `
              + `${formatEUR(Math.round(result.reservedEuros * 100))} réservés en pochettes, `
              + `reste à vivre ${formatEUR(Math.round(result.resteAVivreEuros * 100))}.`;
          })}
        >
          <Text style={styles.buttonText}>J'ai reçu ma paie</Text>
        </Pressable>
        {data.transactions
          .filter((tx) => tx.payConfirmed)
          .sort((a, b) => (a.date < b.date ? 1 : -1))
          .slice(0, 3)
          .map((tx) => (
            <Row
              key={tx.id}
              label={`Paie confirmée · ${formatEUR(tx.amountCents)}`}
              detail={tx.date}
              onDelete={() => run(async () => {
                await store.undoPay(tx.id);
                return 'Paie annulée, allocations de paie retirées.';
              })}
            />
          ))}
      </GlassCard>

      <GlassCard title={editingTxId ? 'Éditer la transaction' : 'Ajouter une transaction'}>
        <TextInput value={txLabel} onChangeText={setTxLabel} placeholder="Libellé"
          placeholderTextColor={theme.muted} style={styles.input}
          accessibilityLabel="Libellé de la transaction" />
        <TextInput value={txAmount} onChangeText={setTxAmount} placeholder="Montant en €"
          placeholderTextColor={theme.muted} style={styles.input} keyboardType="decimal-pad"
          accessibilityLabel="Montant en euros" />
        <TextInput value={txDate} onChangeText={setTxDate}
          placeholder={`Date AAAA-MM-JJ (défaut ${today})`}
          placeholderTextColor={theme.muted} style={styles.input}
          accessibilityLabel="Date de la transaction" />
        <Chips
          options={[{ id: 'expense', label: 'Dépense' }, { id: 'income', label: 'Revenu' }]}
          value={txKind}
          onChange={(id) => setTxKind(id as 'expense' | 'income')}
        />
        <Text style={styles.label}>Compte</Text>
        <Chips options={accountOptions} value={accountId} onChange={setTxAccount} />
        <Text style={styles.label}>Pochette (optionnel)</Text>
        <Chips options={pocketOptions} value={txPocket ?? ''}
          onChange={(id) => setTxPocket(id || undefined)} />
        <Pressable
          style={styles.button} accessibilityRole="button"
          onPress={() => run(async () => {
            if (!accountId) throw new Error('Aucun compte : ajoute d’abord un compte.');
            const amount = parseEuros(txAmount);
            if (!Number.isFinite(amount) || amount <= 0) throw new Error('Montant invalide.');
            const date = txDate.trim() || today;
            if (editingTxId) {
              const original = data.transactions.find((t) => t.id === editingTxId);
              if (!original) throw new Error('Transaction introuvable.');
              const cents = eurosToCents(amount);
              await store.updateTransaction({
                ...original,
                label: txLabel.trim() || original.label,
                date,
                accountId,
                amountCents: txKind === 'expense' ? -cents : cents,
                pocketAssignments: txPocket
                  ? [{ pocketId: txPocket, amountCents: cents }]
                  : [],
              });
              setEditingTxId(undefined);
              setTxLabel(''); setTxAmount(''); setTxDate('');
              return 'Transaction mise à jour.';
            }
            await store.addTransaction({
              label: txLabel, amountEuros: amount, kind: txKind,
              accountId, pocketId: txPocket, date,
            });
            setTxLabel(''); setTxAmount(''); setTxDate('');
            return 'Transaction ajoutée.';
          })}
        >
          <Text style={styles.buttonText}>
            {editingTxId ? 'Enregistrer' : 'Ajouter la transaction'}
          </Text>
        </Pressable>
        {editingTxId ? (
          <Pressable style={styles.cancelButton} accessibilityRole="button"
            onPress={() => { setEditingTxId(undefined); setTxLabel(''); setTxAmount(''); setTxDate(''); }}>
            <Text style={styles.cancelText}>Annuler l’édition</Text>
          </Pressable>
        ) : null}
      </GlassCard>

      <GlassCard title="Transactions récentes">
        {recentTx.length === 0 ? <Text style={styles.muted}>Aucune transaction.</Text> : null}
        {recentTx.map((tx) => (
          <Row
            key={tx.id}
            label={`${tx.label} · ${formatEUR(tx.amountCents)}`}
            detail={tx.date}
            onEdit={() => startEditTx(tx)}
            onDelete={() => run(async () => {
              await store.deleteTransaction(tx.id);
              return 'Transaction supprimée.';
            })}
          />
        ))}
      </GlassCard>

      <GlassCard title="Charges récurrentes">
        <TextInput value={chargeLabel} onChangeText={setChargeLabel}
          placeholder="Libellé (ex. Loyer, Salaire)"
          placeholderTextColor={theme.muted} style={styles.input}
          accessibilityLabel="Libellé de la charge" />
        <TextInput value={chargeAmount} onChangeText={setChargeAmount}
          placeholder="Montant en €" placeholderTextColor={theme.muted}
          style={styles.input} keyboardType="decimal-pad"
          accessibilityLabel="Montant de la charge en euros" />
        <Chips
          options={[{ id: 'expense', label: 'Charge' }, { id: 'income', label: 'Revenu (paie…)' }]}
          value={chargeKind}
          onChange={(id) => setChargeKind(id as 'expense' | 'income')}
        />
        <Text style={styles.label}>Jour du mois (paie : entre 25 et 30)</Text>
        <TextInput value={chargeDay} onChangeText={setChargeDay}
          placeholder="Jour (1-31)" placeholderTextColor={theme.muted}
          style={styles.input} keyboardType="number-pad"
          accessibilityLabel="Jour du mois" />
        <Text style={styles.label}>Fréquence</Text>
        <Chips
          options={[
            { id: '1', label: 'Mensuel' }, { id: '3', label: 'Trimestriel' },
            { id: '12', label: 'Annuel' },
          ]}
          value={chargeInterval}
          onChange={setChargeInterval}
        />
        <Text style={styles.label}>Compte</Text>
        <Chips options={accountOptions}
          value={chargeAccount ?? store.mainAccount?.id} onChange={setChargeAccount} />
        <Text style={styles.label}>Pochette (optionnel)</Text>
        <Chips options={pocketOptions} value={chargePocket ?? ''}
          onChange={(id) => setChargePocket(id || undefined)} />
        <Pressable
          style={styles.button} accessibilityRole="button"
          onPress={() => run(async () => {
            const accId = chargeAccount ?? store.mainAccount?.id;
            if (!accId) throw new Error('Aucun compte.');
            const amount = parseEuros(chargeAmount);
            if (!Number.isFinite(amount) || amount <= 0) throw new Error('Montant invalide.');
            const day = Number(chargeDay);
            if (!Number.isInteger(day) || day < 1 || day > 31) throw new Error('Jour invalide.');
            const cents = eurosToCents(amount);
            await store.addRecurring({
              label: chargeLabel.trim(),
              kind: chargeKind,
              amountCents: chargeKind === 'expense' ? -cents : cents,
              accountId: accId,
              pocketId: chargePocket,
              intervalMonths: Number(chargeInterval),
              dayOfMonth: day,
              startDate: today,
            });
            setChargeLabel(''); setChargeAmount('');
            return 'Charge récurrente créée.';
          })}
        >
          <Text style={styles.buttonText}>Créer la charge</Text>
        </Pressable>
        {data.recurring.map((f) => {
          const next = generateOccurrences(f, today, addDays(today, 400))[0];
          return (
            <Row
              key={f.id}
              label={`${f.label} · ${formatEUR(f.amountCents)}`}
              detail={next ? `Prochaine : ${next.date}` : 'Aucune occurrence à venir'}
              onDelete={() => run(async () => {
                await store.deleteRecurring(f.id);
                return 'Charge supprimée.';
              })}
            />
          );
        })}
      </GlassCard>

      <GlassCard title="Transfert entre comptes">
        <TextInput value={trLabel} onChangeText={setTrLabel}
          placeholder="Libellé (ex. Versement Livret A)"
          placeholderTextColor={theme.muted} style={styles.input}
          accessibilityLabel="Libellé du transfert" />
        <TextInput value={trAmount} onChangeText={setTrAmount}
          placeholder="Montant en € (toujours positif)"
          placeholderTextColor={theme.muted} style={styles.input}
          keyboardType="decimal-pad" accessibilityLabel="Montant du transfert en euros" />
        <Text style={styles.label}>Depuis</Text>
        <Chips options={accountOptions}
          value={trFrom ?? store.mainAccount?.id} onChange={setTrFrom} />
        <Text style={styles.label}>Vers</Text>
        <Chips options={accountOptions} value={trTo} onChange={setTrTo} />
        <Pressable
          style={styles.button} accessibilityRole="button"
          onPress={() => run(async () => {
            const from = trFrom ?? store.mainAccount?.id;
            if (!from || !trTo) throw new Error('Choisis source et destination.');
            const amount = parseEuros(trAmount);
            if (!Number.isFinite(amount) || amount <= 0) throw new Error('Montant invalide.');
            await store.addTransfer({
              label: trLabel, amountEuros: amount,
              fromAccountId: from, toAccountId: trTo,
            });
            setTrLabel(''); setTrAmount('');
            return 'Transfert enregistré.';
          })}
        >
          <Text style={styles.buttonText}>Enregistrer le transfert</Text>
        </Pressable>
        {[...data.transfers].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 10)
          .map((tr) => (
            <Row
              key={tr.id}
              label={`${tr.label} · ${formatEUR(tr.amountCents)}`}
              detail={`${tr.date} · ${accounts.find((a) => a.id === tr.fromAccountId)?.name ?? ''} → ${accounts.find((a) => a.id === tr.toAccountId)?.name ?? ''}`}
              onDelete={() => run(async () => {
                await store.deleteTransfer(tr.id);
                return 'Transfert supprimé.';
              })}
            />
          ))}
      </GlassCard>

      <GlassCard title="Allocations pochettes">
        <Text style={styles.muted}>
          Mettre de côté dans une pochette : intention budgétaire, aucun
          mouvement bancaire. Solde = allocations − dépenses affectées.
        </Text>
        <Chips
          options={pockets.map((p) => ({ id: p.id, label: p.name, color: p.color }))}
          value={allocPocket ?? pockets[0]?.id}
          onChange={setAllocPocket}
        />
        <TextInput value={allocAmount} onChangeText={setAllocAmount}
          placeholder="Montant en €" placeholderTextColor={theme.muted}
          style={styles.input} keyboardType="decimal-pad"
          accessibilityLabel="Montant de l’allocation en euros" />
        <Chips
          options={[{ id: 'in', label: 'Allouer' }, { id: 'out', label: 'Désallouer' }]}
          value={allocSign}
          onChange={(id) => setAllocSign(id as 'in' | 'out')}
        />
        <Pressable
          style={styles.button} accessibilityRole="button"
          onPress={() => run(async () => {
            const pocketId = allocPocket ?? pockets[0]?.id;
            if (!pocketId) throw new Error('Aucune pochette.');
            const amount = parseEuros(allocAmount);
            if (!Number.isFinite(amount) || amount <= 0) throw new Error('Montant invalide.');
            await store.addAllocation(pocketId, allocSign === 'in' ? amount : -amount);
            setAllocAmount('');
            return 'Allocation enregistrée.';
          })}
        >
          <Text style={styles.buttonText}>Enregistrer l’allocation</Text>
        </Pressable>
        {pockets.map((p) => (
          <Row
            key={p.id}
            label={`● ${p.name}`}
            color={p.color}
            detail={`Solde pochette : ${formatEUR(pocketBalance(p.id, data.allocations, data.transactions))}`}
          />
        ))}
        {[...data.allocations].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 10)
          .map((al) => (
            <Row
              key={al.id}
              label={`${pockets.find((p) => p.id === al.pocketId)?.name ?? 'Pochette'} · ${formatEUR(al.amountCents)}`}
              detail={al.date}
              onDelete={() => run(async () => {
                await store.deleteAllocation(al.id);
                return 'Allocation supprimée.';
              })}
            />
          ))}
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
        <Text style={styles.muted}>
          Sous-compte virtuel tenu par Alfred, quelle que soit ta banque :
          alimenté automatiquement à la paie, les prélèvements des
          organismes rattachés y puisent.
        </Text>
        <TextInput value={pocketName} onChangeText={setPocketName}
          placeholder="Nom (ex. Vacances)" placeholderTextColor={theme.muted}
          style={styles.input} accessibilityLabel="Nom de la pochette" />
        <TextInput value={pocketFunding} onChangeText={setPocketFunding}
          placeholder="Alimenté à chaque paie en € (optionnel)"
          placeholderTextColor={theme.muted} style={styles.input}
          keyboardType="decimal-pad"
          accessibilityLabel="Montant alimenté à chaque paie en euros" />
        <TextInput value={pocketMerchants} onChangeText={setPocketMerchants}
          placeholder="Organismes rattachés, séparés par des virgules (ex. EDF, Netflix)"
          placeholderTextColor={theme.muted} style={styles.input}
          accessibilityLabel="Organismes rattachés à la pochette" />
        <Chips
          options={Object.entries(neon).map(([name, color]) => ({ id: color, label: '●', color }))}
          value={pocketColor}
          onChange={setPocketColor}
        />
        <Pressable
          style={styles.button} accessibilityRole="button"
          onPress={() => run(async () => {
            if (!pocketName.trim()) throw new Error('Nom de pochette manquant.');
            const funding = pocketFunding.trim() ? parseEuros(pocketFunding) : undefined;
            if (funding !== undefined && (!Number.isFinite(funding) || funding < 0)) {
              throw new Error('Montant d’alimentation invalide.');
            }
            const pocket = await store.addPocket(pocketName, pocketColor, {
              accountId: store.mainAccount?.id,
              paydayFundingEuros: funding,
              merchantPatterns: pocketMerchants.split(',').map((m) => m.trim()).filter(Boolean),
            });
            setPocketName(''); setPocketFunding(''); setPocketMerchants('');
            return `Pochette « ${pocket.name} » créée.`;
          })}
        >
          <Text style={styles.buttonText}>Créer la pochette</Text>
        </Pressable>
      </GlassCard>


      <GlassCard title="Configurer une pochette">
        <Chips
          options={pockets.map((p) => ({ id: p.id, label: p.name, color: p.color }))}
          value={configPocket ?? pockets[0]?.id}
          onChange={(id) => {
            setConfigPocket(id);
            const pocket = pockets.find((p) => p.id === id);
            setConfigFunding(pocket?.paydayFundingCents !== undefined
              ? String(pocket.paydayFundingCents / 100).replace('.', ',') : '');
            setConfigMerchants((pocket?.merchantPatterns ?? []).join(', '));
          }}
        />
        {pockets.map((p) => (
          <Row
            key={p.id}
            label={`● ${p.name}`}
            color={p.color}
            detail={`Solde ${formatEUR(pocketBalance(p.id, data.allocations, data.transactions))}`
              + (p.paydayFundingCents ? ` · +${formatEUR(p.paydayFundingCents)} à la paie` : '')
              + (p.merchantPatterns?.length ? ` · prélèvements : ${p.merchantPatterns.join(', ')}` : '')}
          />
        ))}
        <TextInput value={configFunding} onChangeText={setConfigFunding}
          placeholder="Alimenté à chaque paie en € (vide = frais fixes connus)"
          placeholderTextColor={theme.muted} style={styles.input}
          keyboardType="decimal-pad"
          accessibilityLabel="Montant alimenté à chaque paie en euros" />
        <TextInput value={configMerchants} onChangeText={setConfigMerchants}
          placeholder="Organismes rattachés, séparés par des virgules"
          placeholderTextColor={theme.muted} style={styles.input}
          accessibilityLabel="Organismes rattachés à la pochette" />
        <Pressable
          style={styles.button} accessibilityRole="button"
          onPress={() => run(async () => {
            const pocket = pockets.find((p) => p.id === (configPocket ?? pockets[0]?.id));
            if (!pocket) throw new Error('Aucune pochette.');
            const funding = configFunding.trim() ? parseEuros(configFunding) : undefined;
            if (funding !== undefined && (!Number.isFinite(funding) || funding < 0)) {
              throw new Error('Montant d’alimentation invalide.');
            }
            await store.updatePocket({
              ...pocket,
              accountId: pocket.accountId ?? store.mainAccount?.id,
              paydayFundingCents: funding !== undefined
                ? eurosToCents(funding) : undefined,
              merchantPatterns: configMerchants.split(',').map((m) => m.trim()).filter(Boolean),
            });
            return `Pochette « ${pocket.name} » configurée.`;
          })}
        >
          <Text style={styles.buttonText}>Enregistrer la configuration</Text>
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
  cancelButton: { marginTop: 10, alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  cancelText: { color: theme.muted, fontSize: 15, fontWeight: '600' },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingVertical: 8, borderTopColor: theme.border, borderTopWidth: 1,
  },
  rowMain: { flex: 1 },
  rowText: { color: theme.text, fontSize: 15, paddingVertical: 4 },
  smallButton: {
    borderColor: theme.border, borderWidth: 1, borderRadius: 999,
    paddingHorizontal: 10, paddingVertical: 6, minHeight: 36, justifyContent: 'center',
  },
  smallButtonText: { color: theme.primary, fontSize: 13, fontWeight: '700' },
});
