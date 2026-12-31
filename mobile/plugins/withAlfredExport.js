const {withMainApplication,withDangerousMod}=require('expo/config-plugins');
const fs=require('node:fs/promises'),path=require('node:path');
module.exports=function withAlfredExport(config){
 config=withMainApplication(config,c=>{
  if(c.modResults.language!=='kt')throw Error('MainApplication Kotlin attendu');
  const marker='add(AlfredExportPackage())',target='PackageList(this).packages.apply {';
  if(!c.modResults.contents.includes(marker)){if(!c.modResults.contents.includes(target))throw Error('Registre natif introuvable');c.modResults.contents=c.modResults.contents.replace(target,target+'\n              '+marker);}
  const direct='add(AlfredDirectPackage())';
  if(!c.modResults.contents.includes(direct))c.modResults.contents=c.modResults.contents.replace(target,target+'\n              '+direct);
  return c;
 });
 return withDangerousMod(config,['android',async c=>{
   const pkg=c.android?.package;if(pkg!=='fr.manu.alfred.banque')throw Error('Package Alfred inattendu');
   const root=path.join(c.modRequest.platformProjectRoot,'app/src/main/java',...pkg.split('.'));
   await fs.mkdir(root,{recursive:true});
   await fs.copyFile(path.join(c.modRequest.projectRoot,'native/export/AlfredExportPackage.java'),path.join(root,'AlfredExportPackage.java'));
   await fs.copyFile(path.join(c.modRequest.projectRoot,'native/direct/AlfredDirectPackage.java'),path.join(root,'AlfredDirectPackage.java'));
   await fs.copyFile(path.join(c.modRequest.projectRoot,'native/direct/DirectCipher.java'),path.join(root,'DirectCipher.java'));
   await fs.copyFile(path.join(c.modRequest.projectRoot,'native/direct/DirectTransport.java'),path.join(root,'DirectTransport.java'));
   return c;
 }]);
};
