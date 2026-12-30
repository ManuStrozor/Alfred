const {withMainApplication,withAndroidManifest,withDangerousMod}=require('expo/config-plugins');
const fs=require('node:fs/promises'),path=require('node:path');
module.exports=function withAlfredWidget(config){
 config=withMainApplication(config,c=>{
  if(c.modResults.language!=='kt')throw Error('MainApplication Kotlin attendu');
  const marker='add(AlfredWidgetPackage())',target='PackageList(this).packages.apply {';
  if(!c.modResults.contents.includes(marker)){if(!c.modResults.contents.includes(target))throw Error('Registre natif introuvable');c.modResults.contents=c.modResults.contents.replace(target,target+'\n              '+marker);}
  return c;
 });
 config=withAndroidManifest(config,c=>{
  const app=c.modResults.manifest.application[0],receiver='fr.manu.alfred.banque.DonutWidgetProvider',activity='fr.manu.alfred.banque.DonutWidgetConfigActivity';
  app.receiver=app.receiver??[];app.activity=app.activity??[];
  if(!app.receiver.some(x=>x.$['android:name']===receiver))app.receiver.push({$:{'android:name':receiver,'android:exported':'false','android:label':'Alfred · Donut'},'intent-filter':[{'action':[{$:{'android:name':'android.appwidget.action.APPWIDGET_UPDATE'}},{$:{'android:name':'android.intent.action.DATE_CHANGED'}},{$:{'android:name':'android.intent.action.TIME_SET'}},{$:{'android:name':'android.intent.action.TIMEZONE_CHANGED'}}]}],'meta-data':[{$:{'android:name':'android.appwidget.provider','android:resource':'@xml/alfred_donut_widget'}}]});
  if(!app.activity.some(x=>x.$['android:name']===activity))app.activity.push({$:{'android:name':activity,'android:exported':'true','android:label':'Alfred · Donut','android:theme':'@android:style/Theme.Material.Light.NoActionBar'},'intent-filter':[{'action':[{$:{'android:name':'android.appwidget.action.APPWIDGET_CONFIGURE'}}]}]});
  return c;
 });
 return withDangerousMod(config,['android',async c=>{
   const pkg=c.android?.package;if(pkg!=='fr.manu.alfred.banque')throw Error('Package Alfred inattendu');
   const root=path.join(c.modRequest.platformProjectRoot,'app/src/main'),src=path.join(c.modRequest.projectRoot,'native/widget');
   const dest=path.join(root,'java',...pkg.split('.'));await fs.mkdir(dest,{recursive:true});
   for(const name of ['AlfredWidgetPackage.java','DonutWidgetProvider.java','DonutWidgetStore.java','DonutWidgetConfigActivity.java'])await fs.copyFile(path.join(src,name),path.join(dest,name));
   for(const [kind,name] of [['layout','alfred_donut_widget.xml'],['xml','alfred_donut_widget.xml']]){const dir=path.join(root,'res',kind);await fs.mkdir(dir,{recursive:true});await fs.copyFile(path.join(src,kind,name),path.join(dir,name));}
   return c;
 }]);
};
