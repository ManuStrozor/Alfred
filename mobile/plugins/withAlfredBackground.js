const {withMainApplication,withAppBuildGradle,withDangerousMod}=require('expo/config-plugins');
const fs=require('node:fs/promises'),path=require('node:path');
module.exports=function withAlfredBackground(config){
 config=withMainApplication(config,c=>{
  if(c.modResults.language!=='kt')throw Error('MainApplication Kotlin attendu');
  const marker='add(AlfredBackgroundPackage())',target='PackageList(this).packages.apply {';
  if(!c.modResults.contents.includes(marker)){if(!c.modResults.contents.includes(target))throw Error('Registre natif introuvable');c.modResults.contents=c.modResults.contents.replace(target,target+'\n              '+marker);}
  return c;
 });
 config=withAppBuildGradle(config,c=>{
  if(c.modResults.language!=='groovy')throw Error('Gradle Android attendu');
  const marker='implementation("androidx.work:work-runtime:2.10.1")',target='dependencies {';
  if(!c.modResults.contents.includes(marker)){if(!c.modResults.contents.includes(target))throw Error('Dépendances Gradle introuvables');c.modResults.contents=c.modResults.contents.replace(target,target+'\n    '+marker);}
  return c;
 });
 return withDangerousMod(config,['android',async c=>{
  const pkg=c.android?.package;if(pkg!=='fr.manu.alfred.banque')throw Error('Package Alfred inattendu');
  const root=path.join(c.modRequest.platformProjectRoot,'app/src/main/java',...pkg.split('.')),src=path.join(c.modRequest.projectRoot,'native/background');await fs.mkdir(root,{recursive:true});
  for(const name of ['AlfredLocalLease.java','AlfredBackgroundScheduler.java','AlfredBackgroundWorker.java','AlfredBackgroundPackage.java'])await fs.copyFile(path.join(src,name),path.join(root,name));
  return c;
 }]);
};
