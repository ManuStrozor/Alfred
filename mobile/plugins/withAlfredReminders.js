const {withMainApplication,withAndroidManifest,withDangerousMod}=require('expo/config-plugins');
const fs=require('node:fs/promises'),path=require('node:path');
module.exports=function withAlfredReminders(config){
 config=withMainApplication(config,c=>{
  if(c.modResults.language!=='kt')throw Error('MainApplication Kotlin attendu');
  const marker='add(AlfredReminderPackage())',target='PackageList(this).packages.apply {';
  if(!c.modResults.contents.includes(marker)){if(!c.modResults.contents.includes(target))throw Error('Registre natif introuvable');c.modResults.contents=c.modResults.contents.replace(target,target+'\n              '+marker);}
  return c;
 });
 config=withAndroidManifest(config,c=>{
  const manifest=c.modResults.manifest,app=manifest.application[0],receiver='fr.manu.alfred.banque.PocketReminderReceiver';
  manifest['uses-permission']=manifest['uses-permission']??[];
  for(const name of ['android.permission.POST_NOTIFICATIONS','android.permission.RECEIVE_BOOT_COMPLETED'])if(!manifest['uses-permission'].some(x=>x.$['android:name']===name))manifest['uses-permission'].push({$:{'android:name':name}});
  app.receiver=app.receiver??[];
  if(!app.receiver.some(x=>x.$['android:name']===receiver))app.receiver.push({$:{'android:name':receiver,'android:exported':'false'},'intent-filter':[{'action':['BOOT_COMPLETED','MY_PACKAGE_REPLACED','TIME_SET','TIMEZONE_CHANGED'].map(name=>({$:{'android:name':'android.intent.action.'+name}}))}]});
  return c;
 });
 return withDangerousMod(config,['android',async c=>{
  const pkg=c.android?.package;if(pkg!=='fr.manu.alfred.banque')throw Error('Package Alfred inattendu');
  const root=path.join(c.modRequest.platformProjectRoot,'app/src/main'),src=path.join(c.modRequest.projectRoot,'native/reminders');
  const dest=path.join(root,'java',...pkg.split('.'));await fs.mkdir(dest,{recursive:true});
  for(const name of ['DueReminderClock.java','PocketReminderScheduler.java','PocketReminderReceiver.java','AlfredReminderPackage.java'])await fs.copyFile(path.join(src,name),path.join(dest,name));
  const drawable=path.join(root,'res/drawable-nodpi');await fs.mkdir(drawable,{recursive:true});await fs.copyFile(path.join(src,'drawable/alfred_reminder_icon.png'),path.join(drawable,'alfred_reminder_icon.png'));
  await fs.rm(path.join(root,'res/drawable/alfred_reminder_bell.xml'),{force:true});
  return c;
 }]);
};
