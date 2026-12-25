import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { openSqliteRepository } from './src/data/sqliteRepository';
import type { AlfredRepository, AlfredData } from './src/data/repositories';
import { euroPortfolio, setReservation, createTestAccount, createTestPocket, readCents, recordExpense } from './src/data/reservation';
import { newId } from './src/data/repositories';
import { charges, planCharge, matchCharge } from './src/data/reconciliation';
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
type Row = ReturnType<typeof euroPortfolio>['rows'][number];
type Save = (fn: (r: AlfredRepository) => Promise<void>, message: string) => Promise<boolean>;
function Figures({ real, reserved, available }: { real: number; reserved: number; available: number }) {
  return <>{([['Solde réel', real], ['Réservé', reserved], ['Disponible', available]] as const).map(([label, amount]) =>
    <View key={label} style={s.row}><Text>{label}</Text><Text style={s.amount}>{formatEUR(amount)}</Text></View>)}</>;
}
function PocketEditor({ accountId, pocketId, name, balance, available, day, save, saving }: {
  accountId: string; pocketId: string; name: string; balance: number; available: number;
  day: string; save: Save; saving: boolean;
}) {
  const [draft,setDraft] = useState('');
  const target = readCents(draft);
  const projected = target === null ? null : available - (target - balance);
  return <View style={s.card}><Text style={s.heading}>{name}</Text><Text>Réservé : {formatEUR(balance)}</Text>
    <Field label="Nouveau montant réservé (€)" numeric value={draft} set={setDraft}/>
    <Text style={s.note}>Saisis le montant final à réserver, pas la différence.</Text>
    {projected !== null && Number.isSafeInteger(projected) && <Text>Disponible sur ce compte après modification : {formatEUR(projected)}</Text>}
    {projected !== null && projected < 0 && <Text accessibilityRole="alert" style={s.warn}>Attention : le disponible de ce compte sera négatif. Tu peux quand même enregistrer.</Text>}
    <Button label="Enregistrer la réserve" disabled={saving || target === null} onPress={async () => {
      if (target !== null && await save(r => setReservation(r, accountId, pocketId, target, day), 'Réserve enregistrée. Aucun mouvement bancaire.')) setDraft('');
    }}/></View>;
}
function Expense({row, day, save, saving}: {row: Row; day:string; save: Save; saving:boolean}) {
  const [label,setLabel]=useState(''), [value,setValue]=useState(''), [pocket,setPocket]=useState<string|null>(null);
  const request=useRef(''), [expanded,setExpanded]=useState(false);
  const amount=readCents(value), reset=()=>{setExpanded(false);setLabel('');setValue('');setPocket(null);};
  if (!expanded) return <Button label="Saisir une dépense" disabled={saving} onPress={()=>{request.current=newId('expense');setExpanded(true);}}/>;
  return <View style={s.card}><Text style={s.heading}>Dépense sur {row.account.name}</Text>
    <Field label="Libellé" value={label} set={setLabel}/><Field label="Montant dépensé (€)" numeric value={value} set={setValue}/>
    <Text>Payer avec :</Text>{[{id:null,name:'Sans pochette'},...row.view.pockets].map(p=>
      <Pressable key={p.id ?? 'no-pocket'} accessibilityRole="radio" accessibilityState={{checked:pocket===p.id}}
        disabled={saving} style={[s.choice,pocket===p.id && s.active]} onPress={()=>setPocket(p.id)}><Text>{p.name}{pocket===p.id?' ✓':''}</Text></Pressable>)}
    <Button label="Enregistrer la dépense" disabled={saving || !label.trim() || !amount} onPress={async()=>{
      if (amount && await save(r=>recordExpense(r,row.account.id,pocket,amount,label,day,request.current),'Dépense enregistrée.')) reset();
    }}/><Button label="Annuler la saisie" disabled={saving} onPress={reset}/></View>;
}
function AccountDetails({ row, day, save, saving }: { row: Row; day: string; save: Save; saving: boolean }) {
  const [name,setName] = useState('');
  const {account, view} = row;
  return <><View style={s.card}><Text style={s.heading}>{account.name}</Text>
    <Figures real={view.real} reserved={view.totalReservedCents} available={view.unallocatedCents}/>
    {view.unallocatedCents < 0 && <Text accessibilityRole="alert" style={s.warn}>Attention : le disponible de ce compte est négatif.</Text>}</View>
    {view.pockets.map(p => <PocketEditor key={p.id} accountId={account.id} pocketId={p.id} name={p.name}
      balance={view.balances.find(b => b.pocketId === p.id)!.balanceCents} available={view.unallocatedCents} day={day} save={save} saving={saving}/>)}
    <View style={s.card}><Field label={'Nom de la nouvelle pochette sur ' + account.name} value={name} set={setName}/>
      <Button label="Ajouter la pochette" disabled={saving || !name.trim()} onPress={async () => {
        if (await save(r => createTestPocket(r, account.id, name), 'Pochette créée sur ' + account.name + '.')) setName('');
      }}/></View></>;
}
function Planned({data,id,day,save,saving}:{data:AlfredData;id:string;day:string;save:Save;saving:boolean}) {
  const [label,setLabel]=useState(''),[value,setValue]=useState(''),[date,setDate]=useState(day),[show,open]=useState(false);
  const request=useRef(''), amount=readCents(value);
  return <View style={s.card}><Text style={s.heading}>Échéances du compte</Text>
    <Text style={s.note}>Une échéance est une prévision, pas une réserve ni un débit. Rapprocher indique quelle dépense l’a réglée.</Text>
    <Button label={show?'Annuler la saisie de l’échéance':'Prévoir une charge'} disabled={saving} onPress={()=>{if(!show){request.current=newId('charge');setLabel('');setValue('');setDate(day);}open(!show)}}/>
    {show && <><Field label="Libellé de la charge" value={label} set={setLabel}/><Field label="Montant prévu (€)" numeric value={value} set={setValue}/>
    <Field label="Échéance (AAAA-MM-JJ)" value={date} set={setDate}/>
    <Button label="Enregistrer la prévision" disabled={saving||!amount||!label.trim()} onPress={async()=>{if(amount && await save(r=>planCharge(r,id,label,amount,date,request.current),'Charge prévue, aucun débit.'))open(false)}}/></>}
    {charges(data,id).map(({f,paid,choices})=><View key={f.id} style={s.field}><Text style={s.label}>{f.label} · {formatEUR(-f.amountCents)} · {f.startDate}</Text>
    <Text>{paid?'Réalisée : '+paid.label+' · '+paid.date:'À rapprocher'}</Text>
    {paid ? <Button label="Annuler le rapprochement" disabled={saving} onPress={()=>save(r=>matchCharge(r,id,f.id,paid.id,true),'Lien annulé. La dépense reste enregistrée.')}/> :
    choices.length ? choices.map(t=><Button key={t.id} label={'Rapprocher avec '+t.label+' · '+t.date+' · '+formatEUR(-t.amountCents)+' · '+t.id.slice(-6)} disabled={saving}
    onPress={()=>save(r=>matchCharge(r,id,f.id,t.id),'Échéance réalisée, aucun nouveau débit.')}/>) : <Text>Aucune dépense libre du même montant sur ce compte.</Text>}</View>)}</View>;
}
function Screen() {
  const repo = useRef<AlfredRepository | null>(null), busy = useRef(false);
  const [data,setData] = useState<AlfredData | null>(null), [saving,setSaving] = useState(false);
  const [selected,setSelected] = useState(''), [adding,setAdding] = useState(false);
  const [name,setName] = useState(''), [opening,setOpening] = useState('');
  const [error,setError] = useState(''), [notice,setNotice] = useState('');
  useEffect(() => {
    let mounted = true;
    (async () => { const instance = await openSqliteRepository('alfred-jalon1.db'); const saved = await instance.loadAll();
      if (mounted) { repo.current = instance; setData(saved); }
    })().catch(() => { if (mounted) setError('Impossible d’ouvrir le stockage local. Ferme et rouvre Alfred.'); });
    return () => { mounted = false; };
  }, []);
  const day = today(), portfolio = data ? euroPortfolio(data, day) : null, rows = portfolio?.rows ?? [];
  const active = rows.find(row => row.account.id === selected) ?? rows[0], initial = readCents(opening,true);
  const save: Save = async (fn, message) => {
    if (!repo.current || busy.current) return false;
    busy.current = true; setSaving(true); setError(''); setNotice('');
    try { await fn(repo.current); setData(await repo.current.loadAll()); setNotice(message); return true; }
    catch (e) { setError(e instanceof Error ? e.message : 'Échec de l’enregistrement.'); return false; }
    finally { busy.current = false; setSaving(false); }
  };
  return <SafeAreaView style={{flex:1,backgroundColor:'#f6f7fa'}}><StatusBar style="dark"/>
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      <Text style={s.kicker}>ALFRED  ·  JALON 3b</Text><Text accessibilityRole="header" style={s.title}>Mes comptes</Text>
      <Text style={s.note}>Les pochettes restent sur leur compte. Aucun argent ne change de compte.</Text>
      {!data && !error && <Text>Ouverture…</Text>}
      {!!rows.length && portfolio && <><View style={s.card}><Text style={s.heading}>Total des comptes en euros</Text>
        <Figures real={portfolio.real} reserved={portfolio.reserved} available={portfolio.available}/></View>
        <View style={s.card}><Text style={s.heading}>Choisir un compte</Text>
          {rows.map(({account}) => <Pressable key={account.id} accessibilityRole="button"
            accessibilityState={{selected:active?.account.id===account.id,disabled:saving}} disabled={saving}
            onPress={() => {setSelected(account.id);setAdding(false);setError('');setNotice('');}} style={[s.choice, active?.account.id===account.id && s.active]}>
            <Text style={s.label}>{account.name}{active?.account.id===account.id ? '  ✓' : ''}</Text></Pressable>)}
          <Button label={adding ? 'Fermer le formulaire' : 'Ajouter un compte'} disabled={saving} onPress={()=>setAdding(!adding)}/></View></>}
      {data && (!rows.length || adding) && <View style={s.card}><Text style={s.heading}>Nouveau compte en euros</Text>
        <Field label="Nom du compte" value={name} set={setName}/>
        <Field label="Solde réel de départ (€)" numeric value={opening} set={setOpening}/>
        <Button label="Créer le compte" disabled={saving || !name.trim() || initial===null} onPress={async () => {
          if (initial===null) return;
          let id='';
          if (await save(async r=>{ id=await createTestAccount(r,name,initial,day); }, 'Compte créé.')) {
            setSelected(id);setAdding(false);setName('');setOpening('');
          }
        }}/></View>}
      {active && !adding && <AccountDetails key={active.account.id} row={active} day={day} save={save} saving={saving}/>}
      {active && !adding && <><Expense key={active.account.id} row={active} day={day} save={save} saving={saving}/>
        <View style={s.card}><Text style={s.heading}>Dépenses de {active.account.name}</Text>
        {!(data?.transactions.some(t=>t.accountId===active.account.id && t.amountCents<0)) && <Text>Aucune dépense.</Text>}
        {data?.transactions.filter(t=>t.accountId===active.account.id && t.amountCents<0).map(t=>
          <Text key={t.id}>{t.date} · {t.label} · {formatEUR(t.amountCents)} · {t.pocketAssignments.length
            ? active.view.pockets.find(p=>p.id===t.pocketAssignments[0]?.pocketId)?.name ?? 'Pochette archivée' : 'Sans pochette'}</Text>)}</View></>}
      {active && data && !adding && <Planned key={active.account.id} data={data} id={active.account.id} day={day} save={save} saving={saving}/>}
      {!!notice && <Text accessibilityLiveRegion="polite" style={s.note}>{notice}</Text>}
      {!!error && <Text accessibilityRole="alert" style={s.warn}>{error}</Text>}
    </ScrollView></SafeAreaView>;
}
export default function App() { return <SafeAreaProvider><Screen /></SafeAreaProvider>; }
const s = StyleSheet.create({
  choice:{borderWidth:1,borderColor:'#9aa9a2',padding:12,borderRadius:6}, active:{backgroundColor:'#d9eee4'},
  page: { padding: 22, gap: 16 }, kicker: { color: '#426157', fontWeight: '700', letterSpacing: 1.1 },
  title: { color: '#153c32', fontSize: 33, fontWeight: '700' }, note: { color: '#495852', lineHeight: 21 },
  heading: { fontSize: 21, fontWeight: '700', color: '#173c32' }, card: { backgroundColor: '#fff', borderRadius: 14, padding: 16, gap: 13 },
  field: { gap: 6 }, label: { fontWeight: '600' }, input: { borderWidth: 1, borderColor: '#899891', color: '#182b24', padding: 12, borderRadius: 7 },
  row: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }, amount: { fontWeight: '700' },
  button: { backgroundColor: '#146047', alignItems: 'center', padding: 13, borderRadius: 8 },
  warn: { color: '#784000', backgroundColor: '#fff1cf', padding: 10, borderRadius: 6 },
});
