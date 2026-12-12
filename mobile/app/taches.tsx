import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import {
  AlfredInput, Chips, EmptyState, FormField, ModalScreen, PrimaryButton,
  useFmt, useTheme,
} from '../src/design/components';
import type { Theme } from '../src/design/tokens';
import { neon } from '../src/design/tokens';
import { useAlfred } from '../src/data/store';
import { deriveTasks } from '../src/data/tasks';
import { pocketBalance } from '../src/domain/pockets';
import { eurosToCents } from '../src/domain/money';
import { eurosText, parseEuros, useRun } from '../src/design/screenHelpers';

/**
 * Tâches — gas/modals/Taches.html. Les tâches Google Tasks « pockets
 * Revolut » deviennent des tâches dérivées des données d'Alfred
 * (paie à confirmer, pochettes à configurer), et c'est ici que vivent
 * les pochettes-sous-comptes : création, alimentation à la paie,
 * organismes rattachés, allocations manuelles.
 */
export default function TachesScreen() {
  const router = useRouter();
  const theme = useTheme();
  const fmt = useFmt();
  const run = useRun();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const store = useAlfred();
  const { data } = store;
  const tasks = deriveTasks(data, store.payCandidates);
  const pockets = data.pockets.filter((p) => !p.archivedAt);

  const [pocketName, setPocketName] = useState('');
  const [pocketColor, setPocketColor] = useState<string>(neon.cyan);
  const [pocketFunding, setPocketFunding] = useState('');
  const [pocketMerchants, setPocketMerchants] = useState('');
  const [configPocket, setConfigPocket] = useState<string | undefined>(undefined);
  const [configFunding, setConfigFunding] = useState('');
  const [configMerchants, setConfigMerchants] = useState('');
  const [allocPocket, setAllocPocket] = useState<string | undefined>(undefined);
  const [allocAmount, setAllocAmount] = useState('');
  const [allocSign, setAllocSign] = useState<'in' | 'out'>('in');

  const selectConfigPocket = (id: string) => {
    setConfigPocket(id);
    const pocket = pockets.find((p) => p.id === id);
    setConfigFunding(pocket?.paydayFundingCents !== undefined
      ? eurosText(pocket.paydayFundingCents) : '');
    setConfigMerchants((pocket?.merchantPatterns ?? []).join(', '));
  };

  return (
    <ModalScreen title="Tâches" onBack={() => router.back()}>
      {tasks.length === 0 ? (
        <EmptyState>🎉 Aucune tâche en attente</EmptyState>
      ) : (
        <View style={styles.taskList}>
          {tasks.map((task) => (
            <Pressable
              key={task.id}
              accessibilityRole="button"
              accessibilityLabel={task.title}
              onPress={() => {
                if (task.route !== '/taches') router.push(task.route as never);
              }}
              style={({ pressed }) => [styles.taskItem, pressed && { opacity: 0.8 }]}
            >
              <View style={styles.checkbox} />
              <View style={styles.taskInfo}>
                <Text style={styles.taskTitle}>{task.title}</Text>
                {task.notes ? <Text style={styles.taskNotes}>{task.notes}</Text> : null}
              </View>
            </Pressable>
          ))}
        </View>
      )}

      <Text style={styles.sectionTitle}>Pochettes</Text>
      <Text style={styles.muted}>
        Sous-comptes virtuels tenus par Alfred, quelle que soit ta banque :
        alimentés automatiquement à la paie, les prélèvements des
        organismes rattachés y puisent. Ce qui reste sur le compte
        principal est ton reste à vivre.
      </Text>
      {pockets.map((p) => (
        <View key={p.id} style={styles.taskItem}>
          <Text style={[styles.pocketDot, { color: p.color }]}>●</Text>
          <View style={styles.taskInfo}>
            <Text style={styles.taskTitle}>{p.name}</Text>
            <Text style={styles.taskNotes}>
              Solde {fmt(pocketBalance(p.id, data.allocations, data.transactions))}
              {p.paydayFundingCents
                ? ` · +${fmt(p.paydayFundingCents)} à la paie` : ''}
              {p.merchantPatterns?.length
                ? ` · prélèvements : ${p.merchantPatterns.join(', ')}` : ''}
            </Text>
          </View>
        </View>
      ))}

      <Text style={styles.sectionTitle}>Configurer une pochette</Text>
      <Chips
        options={pockets.map((p) => ({ id: p.id, label: p.name, color: p.color }))}
        value={configPocket ?? pockets[0]?.id}
        onChange={selectConfigPocket}
      />
      <FormField label="Alimenté à chaque paie (€)">
        <AlfredInput
          value={configFunding} onChangeText={setConfigFunding}
          placeholder="Vide = frais fixes connus"
          keyboardType="decimal-pad"
          accessibilityLabel="Montant alimenté à chaque paie en euros"
        />
      </FormField>
      <FormField label="Organismes rattachés">
        <AlfredInput
          value={configMerchants} onChangeText={setConfigMerchants}
          placeholder="Séparés par des virgules (ex. EDF, Netflix)"
          accessibilityLabel="Organismes rattachés à la pochette"
        />
      </FormField>
      <PrimaryButton
        label="Enregistrer la configuration"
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
            merchantPatterns: configMerchants.split(',')
              .map((m) => m.trim()).filter(Boolean),
          });
          return `✅ Pochette « ${pocket.name} » configurée.`;
        })}
      />

      <Text style={styles.sectionTitle}>Créer une pochette</Text>
      <FormField label="Nom">
        <AlfredInput
          value={pocketName} onChangeText={setPocketName}
          placeholder="Nom (ex. Vacances)"
          accessibilityLabel="Nom de la pochette"
        />
      </FormField>
      <FormField label="Alimenté à chaque paie (€, optionnel)">
        <AlfredInput
          value={pocketFunding} onChangeText={setPocketFunding}
          placeholder="0,00" keyboardType="decimal-pad"
          accessibilityLabel="Montant alimenté à chaque paie en euros"
        />
      </FormField>
      <FormField label="Organismes rattachés (optionnel)">
        <AlfredInput
          value={pocketMerchants} onChangeText={setPocketMerchants}
          placeholder="Séparés par des virgules (ex. EDF, Netflix)"
          accessibilityLabel="Organismes rattachés à la pochette"
        />
      </FormField>
      <Chips
        options={Object.entries(neon).map(([name, color]) => ({ id: color, label: '●', color }))}
        value={pocketColor}
        onChange={setPocketColor}
      />
      <PrimaryButton
        label="Créer la pochette"
        onPress={() => run(async () => {
          if (!pocketName.trim()) throw new Error('Nom de pochette manquant.');
          const funding = pocketFunding.trim() ? parseEuros(pocketFunding) : undefined;
          if (funding !== undefined && (!Number.isFinite(funding) || funding < 0)) {
            throw new Error('Montant d’alimentation invalide.');
          }
          const pocket = await store.addPocket(pocketName, pocketColor, {
            accountId: store.mainAccount?.id,
            paydayFundingEuros: funding,
            merchantPatterns: pocketMerchants.split(',')
              .map((m) => m.trim()).filter(Boolean),
          });
          setPocketName(''); setPocketFunding(''); setPocketMerchants('');
          return `✅ Pochette « ${pocket.name} » créée.`;
        })}
      />

      <Text style={styles.sectionTitle}>Allocations pochettes</Text>
      <Text style={styles.muted}>
        Mettre de côté dans une pochette : intention budgétaire, aucun
        mouvement bancaire. Solde = allocations − dépenses affectées.
      </Text>
      <Chips
        options={pockets.map((p) => ({ id: p.id, label: p.name, color: p.color }))}
        value={allocPocket ?? pockets[0]?.id}
        onChange={setAllocPocket}
      />
      <FormField label="Montant (€)">
        <AlfredInput
          value={allocAmount} onChangeText={setAllocAmount}
          placeholder="0,00" keyboardType="decimal-pad"
          accessibilityLabel="Montant de l’allocation en euros"
        />
      </FormField>
      <Chips
        options={[{ id: 'in', label: 'Allouer' }, { id: 'out', label: 'Désallouer' }]}
        value={allocSign}
        onChange={(id) => setAllocSign(id as 'in' | 'out')}
      />
      <PrimaryButton
        label="Enregistrer l’allocation"
        onPress={() => run(async () => {
          const pocketId = allocPocket ?? pockets[0]?.id;
          if (!pocketId) throw new Error('Aucune pochette.');
          const amount = parseEuros(allocAmount);
          if (!Number.isFinite(amount) || amount <= 0) throw new Error('Montant invalide.');
          await store.addAllocation(pocketId, allocSign === 'in' ? amount : -amount);
          setAllocAmount('');
          return '✅ Allocation enregistrée.';
        })}
      />
      {[...data.allocations].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 10)
        .map((al) => (
          <View key={al.id} style={styles.taskItem}>
            <View style={styles.taskInfo}>
              <Text style={styles.taskTitle}>
                {pockets.find((p) => p.id === al.pocketId)?.name ?? 'Pochette'}
                {' · '}{fmt(al.amountCents)}
              </Text>
              <Text style={styles.taskNotes}>{al.date}</Text>
            </View>
            <Text
              style={styles.delete}
              onPress={() => run(async () => {
                await store.deleteAllocation(al.id);
                return '✅ Allocation supprimée.';
              })}
            >
              Suppr.
            </Text>
          </View>
        ))}
    </ModalScreen>
  );
}

function makeStyles(theme: Theme) {
  return StyleSheet.create({
    taskList: { gap: 10 },
    taskItem: {
      flexDirection: 'row', alignItems: 'flex-start', gap: 12,
      backgroundColor: theme.surfaceFaint,
      borderColor: theme.surfaceSoft, borderWidth: 1,
      borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14,
    },
    checkbox: {
      width: 20, height: 20, borderRadius: 5, marginTop: 2, flexShrink: 0,
      borderWidth: 2, borderColor: theme.success,
    },
    taskInfo: { flex: 1, minWidth: 0 },
    taskTitle: { color: theme.text, fontWeight: '600', fontSize: 15 },
    taskNotes: { color: theme.muted, fontSize: 13, marginTop: 3 },
    pocketDot: { fontSize: 18, marginTop: 1 },
    sectionTitle: {
      color: theme.muted, fontSize: 11, fontWeight: '700',
      letterSpacing: 1.1, textTransform: 'uppercase', marginTop: 14,
    },
    muted: { color: theme.muted, fontSize: 13, lineHeight: 19 },
    delete: { color: theme.danger, fontSize: 13, fontWeight: '700', padding: 6 },
  });
}
