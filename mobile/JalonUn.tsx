import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { openSqliteRepository } from './src/data/sqliteRepository';
import type { AlfredRepository, AlfredData } from './src/data/repositories';
import { reservationView, setReservation, createTestAccount, createTestPocket, readCents } from './src/data/reservation';
import { formatEUR } from './src/domain/money';

function today() {
  const d = new Date();
  return [String(d.getFullYear()), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}
function Field({ label, value, set, numeric }: { label: string; value: string; set: (s: string) => void; numeric?: boolean }) {
  return <View style={s.field}><Text style={s.label}>{label}</Text><TextInput style={s.input} accessibilityLabel={label}
    keyboardType={numeric ? 'decimal-pad' : 'default'} value={value} onChangeText={set} /></View>;
}
function Button({ label, onPress, disabled }: { label: string; onPress: () => void; disabled: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.button, disabled && { opacity: 0.45 }]}>
    <Text style={{ color: 'white', fontWeight: '700' }}>{label}</Text></Pressable>;
}
function Screen() {
  const repo = useRef<AlfredRepository | null>(null), busy = useRef(false);
  const [data, setData] = useState<AlfredData | null>(null), [saving, setSaving] = useState(false);
  const [accountName, setAccountName] = useState('Compte A'), [opening, setOpening] = useState('');
  const [pocketName, setPocketName] = useState('Réserve'), [draft, setDraft] = useState('');
  const [error, setError] = useState(''), [notice, setNotice] = useState('');
  useEffect(() => {
    let mounted = true;
    (async () => {
      const instance = await openSqliteRepository('alfred-jalon1.db');
      const saved = await instance.loadAll();
      if (mounted) { repo.current = instance; setData(saved); }
    })().catch(() => { if (mounted) setError('Impossible d’ouvrir le stockage local. Ferme et rouvre Alfred.'); });
    return () => { mounted = false; };
  }, []);
  const day = today(), account = data?.accounts[0];
  const view = account && data ? reservationView(data, account.id, day) : null, pocket = view?.balances[0];
  const target = readCents(draft), initial = readCents(opening, true);
  const projected = view && pocket && target !== null ? view.unallocatedCents - (target - pocket.balanceCents) : null;
  async function save(fn: (r: AlfredRepository) => Promise<unknown>, message: string) {
    if (!repo.current || busy.current) return;
    busy.current = true; setSaving(true); setError(''); setNotice('');
    try {
      await fn(repo.current); setData(await repo.current.loadAll()); setNotice(message); setDraft('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Échec de l’enregistrement.'); }
    finally { busy.current = false; setSaving(false); }
  }
  return <SafeAreaView style={{ flex: 1, backgroundColor: '#f6f7fa' }}><StatusBar style="dark" />
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      <Text style={s.kicker}>ALFRED  ·  JALON 1</Text><Text accessibilityRole="header" style={s.title}>Ma pochette</Text>
      <Text style={s.note}>Un compte, une réserve virtuelle. Aucun argent ne change de compte.</Text>
      {!data && !error && <Text>Ouverture…</Text>}
      {data && !account && <View style={s.card}><Text style={s.heading}>Créer mon compte de test</Text>
        <Field label="Nom du compte" value={accountName} set={setAccountName} />
        <Field label="Solde réel de départ (€)" numeric value={opening} set={setOpening} />
        <Button label="Créer le compte" disabled={saving || !accountName.trim() || initial === null}
          onPress={() => initial !== null && save(r => createTestAccount(r, accountName, initial, day), 'Compte créé.')} /></View>}
      {account && view && <><View style={s.card}><Text style={s.heading}>{account.name}</Text>
        {([['Solde réel', view.real], ['Réservé', view.totalReservedCents], ['Disponible', view.unallocatedCents]] as const).map(([k, v]) =>
          <View key={k} style={s.row}><Text>{k}</Text><Text style={s.amount}>{formatEUR(v)}</Text></View>)}
        {view.unallocatedCents < 0 && <Text accessibilityRole="alert" style={s.warn}>Attention : le disponible est négatif.</Text>}
      </View>
      {!pocket ? <View style={s.card}><Field label="Nom de la pochette" value={pocketName} set={setPocketName} />
        <Button label="Créer la pochette" disabled={saving || !pocketName.trim()} onPress={() =>
          save(r => createTestPocket(r, account.id, pocketName), 'Pochette créée.')} /></View> :
        <View style={s.card}><Text style={s.heading}>{view.pockets[0]?.name}</Text>
          <Field label="Nouveau montant réservé (€)" numeric value={draft} set={setDraft} />
          <Text style={s.note}>Saisis le montant final à réserver, pas la différence.</Text>
          {projected !== null && <Text>Disponible après modification : {formatEUR(projected)}</Text>}
          {projected !== null && projected < 0 && <Text accessibilityRole="alert" style={s.warn}>
            Attention : le disponible sera négatif. Tu peux quand même enregistrer.</Text>}
          <Button label="Enregistrer la réserve" disabled={saving || target === null} onPress={() => target !== null &&
            save(r => setReservation(r, account.id, pocket.pocketId, target, day), 'Réserve enregistrée. Aucun mouvement bancaire.')} /></View>}
      </>}
      {!!notice && <Text accessibilityLiveRegion="polite" style={s.note}>{notice}</Text>}
      {!!error && <Text accessibilityRole="alert" style={s.warn}>{error}</Text>}
    </ScrollView></SafeAreaView>;
}
export default function App() { return <SafeAreaProvider><Screen /></SafeAreaProvider>; }
const s = StyleSheet.create({
  page: { padding: 22, gap: 16 }, kicker: { color: '#426157', fontWeight: '700', letterSpacing: 1.1 },
  title: { color: '#153c32', fontSize: 33, fontWeight: '700' }, note: { color: '#495852', lineHeight: 21 },
  heading: { fontSize: 21, fontWeight: '700', color: '#173c32' }, card: { backgroundColor: '#fff', borderRadius: 14, padding: 16, gap: 13 },
  field: { gap: 6 }, label: { fontWeight: '600' }, input: { borderWidth: 1, borderColor: '#899891', color: '#182b24', padding: 12, borderRadius: 7 },
  row: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }, amount: { fontWeight: '700' },
  button: { backgroundColor: '#146047', alignItems: 'center', padding: 13, borderRadius: 8 },
  warn: { color: '#784000', backgroundColor: '#fff1cf', padding: 10, borderRadius: 6 },
});
