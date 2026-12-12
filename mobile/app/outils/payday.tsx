import React, { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import {
  ActionItem, AlfredInput, FormField, GhostButton, ModalScreen,
  PrimaryButton, WarningBox, useFmt, useTheme,
} from '../../src/design/components';
import type { Theme } from '../../src/design/tokens';
import { useAlfred } from '../../src/data/store';
import { parseEuros, useRun } from '../../src/design/screenHelpers';

/**
 * Outils · Passer en paie — gas/modals/Payday.html, fondamentaux
 * nouveaux : aucun jour de paie par défaut, pas de clôture destructive
 * ni d'écran bilan. On déclare la paie reçue (ou on confirme celle
 * détectée), la bascule est discrète et les pochettes sont alimentées.
 * Annulation possible, comme au jalon 4.
 */
export default function PaydayScreen() {
  const router = useRouter();
  const theme = useTheme();
  const fmt = useFmt();
  const run = useRun();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const store = useAlfred();
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState('');
  const [confirming, setConfirming] = useState(false);

  const displayMonth = store.payPeriod.current.displayMonth;
  const confirmedPays = store.data.transactions
    .filter((tx) => tx.payConfirmed)
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 3);

  const declare = () => run(async () => {
    const accId = store.mainAccount?.id;
    if (!accId) throw new Error('Aucun compte principal.');
    const value = parseEuros(amount);
    if (!Number.isFinite(value) || value <= 0) {
      throw new Error('Veuillez saisir un montant de salaire valide.');
    }
    const result = await store.declarePay({
      amountEuros: value, accountId: accId,
      date: date.trim() || store.today,
    });
    setAmount(''); setDate(''); setConfirming(false);
    return `✅ Paie déclarée pour ${result.fundsMonth} : `
      + `${fmt(Math.round(result.reservedEuros * 100))} réservés en pochettes, `
      + `reste à vivre ${fmt(Math.round(result.resteAVivreEuros * 100))}.`;
  });

  return (
    <ModalScreen title="Outils · Passer en paie" onBack={() => router.back()}>
      <Text style={styles.info}>
        Budget en cours : {displayMonth.slice(5, 7)}/{displayMonth.slice(0, 4)}
      </Text>
      <Text style={styles.muted}>
        Aucun jour de paie par défaut : déclare-la quand elle arrive, ou
        confirme celle qu'Alfred détecte sur ton compte. À la bascule,
        tes pochettes sont alimentées et le reste est ton reste à vivre.
      </Text>

      {store.payCandidates.map((candidate) => (
        <View key={candidate.transactionId} style={styles.candidate}>
          <Text style={styles.candidateText}>
            Paie détectée ? {fmt(candidate.amountCents)} le {candidate.date}
            {' '}({candidate.reasons.join(', ')})
          </Text>
          <PrimaryButton
            label="Oui, c'est ma paie"
            onPress={() => run(async () => {
              const result = await store.confirmDetectedPay(candidate.transactionId);
              return `✅ Paie confirmée pour ${result.fundsMonth} : `
                + `${fmt(Math.round(result.reservedEuros * 100))} réservés en pochettes, `
                + `reste à vivre ${fmt(Math.round(result.resteAVivreEuros * 100))}.`;
            })}
          />
        </View>
      ))}

      <FormField label="Salaire reçu (€)">
        <AlfredInput
          value={amount} onChangeText={setAmount}
          placeholder="0.00" keyboardType="decimal-pad"
          accessibilityLabel="Salaire reçu en euros"
        />
      </FormField>
      <FormField label="Date de réception">
        <AlfredInput
          value={date} onChangeText={setDate}
          placeholder={`AAAA-MM-JJ (défaut ${store.today})`}
          accessibilityLabel="Date de réception de la paie"
        />
      </FormField>

      {confirming ? (
        <View style={{ gap: 10 }}>
          <WarningBox>
            ⚠️ La période bascule sur le mois financé par cette paie et
            tes pochettes sont alimentées. Rien n'est archivé ni effacé,
            et tu pourras annuler cette paie ci-dessous.
          </WarningBox>
          <View style={styles.confirmRow}>
            <View style={{ flex: 1 }}>
              <PrimaryButton label="✅ Confirmer" onPress={declare} />
            </View>
            <View style={{ flex: 1 }}>
              <GhostButton label="Annuler" onPress={() => setConfirming(false)} />
            </View>
          </View>
        </View>
      ) : (
        <PrimaryButton
          label="J'ai reçu ma paie"
          onPress={() => {
            const value = parseEuros(amount);
            if (!Number.isFinite(value) || value <= 0) {
              run(async () => { throw new Error('Veuillez saisir un montant de salaire valide.'); });
              return;
            }
            setConfirming(true);
          }}
        />
      )}

      {confirmedPays.length > 0 ? (
        <View style={{ gap: 8, marginTop: 8 }}>
          <Text style={styles.sectionTitle}>Paies confirmées</Text>
          {confirmedPays.map((tx) => (
            <ActionItem
              key={tx.id}
              icon="💰"
              label={fmt(tx.amountCents)}
              desc={tx.date}
              right={(
                <Text
                  style={styles.undo}
                  onPress={() => Alert.alert(
                    'Annuler cette paie ?',
                    'Ses allocations de paie seront retirées.',
                    [
                      { text: 'Annuler', style: 'cancel' },
                      {
                        text: 'Annuler la paie', style: 'destructive',
                        onPress: () => run(async () => {
                          await store.undoPay(tx.id);
                          return '✅ Paie annulée, allocations de paie retirées.';
                        }),
                      },
                    ],
                  )}
                >
                  Annuler
                </Text>
              )}
            />
          ))}
        </View>
      ) : null}
    </ModalScreen>
  );
}

function makeStyles(theme: Theme) {
  return StyleSheet.create({
    info: { color: theme.muted, fontSize: 14 },
    muted: { color: theme.muted, fontSize: 13, lineHeight: 19 },
    candidate: { gap: 10 },
    candidateText: { color: theme.text, fontSize: 15, fontWeight: '600' },
    confirmRow: { flexDirection: 'row', gap: 8 },
    sectionTitle: {
      color: theme.muted, fontSize: 11, fontWeight: '700',
      letterSpacing: 1.1, textTransform: 'uppercase',
    },
    undo: { color: theme.danger, fontSize: 13, fontWeight: '700', padding: 6 },
  });
}
