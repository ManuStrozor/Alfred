const {withMainApplication,withDangerousMod}=require('expo/config-plugins');
const fs=require('node:fs/promises'),path=require('node:path');
module.exports=function withAlfredPull(config){
 config=withMainApplication(config,c=>{
  if(c.modResults.language!=='kt')throw Error('MainApplication Kotlin attendu');
  const marker='add(AlfredPullPackage())';
  if(!c.modResults.contents.includes(marker)){
   const target='PackageList(this).packages.apply {';
   if(!c.modResults.contents.includes(target))throw Error('Point de registre natif introuvable');
   c.modResults.contents=c.modResults.contents.replace(target,target+'\n              '+marker);
  }
  return c;
 });
 return withDangerousMod(config,['android',async c=>{
   const pkg=c.android?.package;
   if(pkg!=='fr.manu.alfred.banque')throw Error('Le composant Alfred attend le package historique');
   const dest=path.join(c.modRequest.platformProjectRoot,'app/src/main/java',...pkg.split('.'));
   await fs.mkdir(dest,{recursive:true});
   for(const name of ['PullGesture.java','PullTrace.java','AlfredPullPackage.java','SheetGesture.java','AlfredSheetManager.java','AlfredImeViewportManager.java','ImeViewportMath.java'])await fs.copyFile(path.join(c.modRequest.projectRoot,'native/pull',name),path.join(dest,name));
   return c;
 }]);
};
