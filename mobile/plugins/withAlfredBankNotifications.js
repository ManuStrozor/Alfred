const {withMainApplication,withAndroidManifest,withDangerousMod}=require('expo/config-plugins');
const fs=require('node:fs/promises'),path=require('node:path');
const packages=['com.revolut.revolut','de.traderepublic.app','fr.lcl.android.customerarea'];
module.exports=function withAlfredBankNotifications(config){
 config=withMainApplication(config,c=>{
  if(c.modResults.language!=='kt')throw Error('MainApplication Kotlin attendu');
  const marker='add(AlfredBankNotificationPackage())',target='PackageList(this).packages.apply {';
  if(!c.modResults.contents.includes(marker)){if(!c.modResults.contents.includes(target))throw Error('Registre natif introuvable');c.modResults.contents=c.modResults.contents.replace(target,target+'\n              '+marker);}
  return c;
 });
 config=withAndroidManifest(config,c=>{
  const manifest=c.modResults.manifest,app=manifest.application[0],service='fr.manu.alfred.banque.AlfredBankNotificationListener';
  app.service=app.service??[];
  if(!app.service.some(x=>x.$['android:name']===service))app.service.push({$:{'android:name':service,'android:permission':'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE','android:exported':'true'},'intent-filter':[{'action':[{$:{'android:name':'android.service.notification.NotificationListenerService'}}]}]});
  manifest.queries=manifest.queries??[];if(!manifest.queries.length)manifest.queries.push({});const query=manifest.queries[0];query.package=query.package??[];
  for(const name of packages)if(!manifest.queries.some(q=>q.package?.some(x=>x.$['android:name']===name)))query.package.push({$:{'android:name':name}});
  return c;
 });
 return withDangerousMod(config,['android',async c=>{
  const pkg=c.android?.package;if(pkg!=='fr.manu.alfred.banque')throw Error('Package Alfred inattendu');
  const root=path.join(c.modRequest.platformProjectRoot,'app/src/main'),src=path.join(c.modRequest.projectRoot,'native/banknotifications');
  const dest=path.join(root,'java',...pkg.split('.'));await fs.mkdir(dest,{recursive:true});
  for(const name of ['BankNotificationSelection.java','AlfredBankNotificationListener.java','AlfredBankNotificationPackage.java'])await fs.copyFile(path.join(src,name),path.join(dest,name));
  return c;
 }]);
};
