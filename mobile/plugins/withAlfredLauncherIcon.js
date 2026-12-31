const {withMainApplication,withAndroidManifest,withDangerousMod}=require('expo/config-plugins');
const fs=require('node:fs/promises'),path=require('node:path');
const PACKAGE='fr.manu.alfred.banque';
const PALETTES={original:null,mono:'#24252a',dark:'#080c14',light:'#f0f3f8',ocean:'#0b2440',violet:'#301c46',forest:'#132d26'};
const alias=id=>PACKAGE+'.LauncherIcon'+id[0].toUpperCase()+id.slice(1);
const nameOf=entry=>entry?.$?.['android:name'];
const isLauncher=filter=>filter.action?.some(x=>nameOf(x)==='android.intent.action.MAIN')&&filter.category?.some(x=>nameOf(x)==='android.intent.category.LAUNCHER');
function configureManifest(manifest){
 const app=manifest.application?.[0];
 const main=app?.activity?.find(a=>['.MainActivity',PACKAGE+'.MainActivity'].includes(nameOf(a)));
 if(!main)throw Error('MainActivity Alfred introuvable');
 // Keep the real activity and every non-launcher intent filter unchanged (OAuth/App Links/widgets).
 main['intent-filter']=(main['intent-filter']??[]).filter(f=>!isLauncher(f));
 const aliases=Object.keys(PALETTES).map(id=>({
  $:{'android:name':alias(id),'android:targetActivity':nameOf(main),'android:exported':'true',
     'android:enabled':id==='original'?'true':'false','android:label':'@string/app_name',
     'android:icon':id==='original'?'@mipmap/ic_launcher':'@mipmap/alfred_launcher_'+id},
  'intent-filter':[{'action':[{$:{'android:name':'android.intent.action.MAIN'}}],
    'category':[{$:{'android:name':'android.intent.category.LAUNCHER'}}]}]
 }));
 app['activity-alias']=[...(app['activity-alias']??[]).filter(a=>!aliases.some(b=>nameOf(a)===nameOf(b))),...aliases];
 return manifest;
}
module.exports=function withAlfredLauncherIcon(config){
 config=withMainApplication(config,c=>{
  if(c.modResults.language!=='kt')throw Error('MainApplication Kotlin attendu');
  const marker='add(AlfredLauncherIconPackage())',target='PackageList(this).packages.apply {';
  if(!c.modResults.contents.includes(marker)){if(!c.modResults.contents.includes(target))throw Error('Registre natif introuvable');c.modResults.contents=c.modResults.contents.replace(target,target+'\n              '+marker);}
  return c;
 });
 config=withAndroidManifest(config,c=>{configureManifest(c.modResults.manifest);return c;});
 return withDangerousMod(config,['android',async c=>{
   if(c.android?.package!==PACKAGE)throw Error('Package Alfred inattendu');
   const root=path.join(c.modRequest.platformProjectRoot,'app/src/main');
   const dest=path.join(root,'java',...PACKAGE.split('.'));
   const assets=path.join(c.modRequest.projectRoot,'assets/launcher');
   const dirs={foreground:path.join(root,'res/drawable-nodpi'),legacy:path.join(root,'res/mipmap-nodpi'),adaptive:path.join(root,'res/mipmap-anydpi-v26'),values:path.join(root,'res/values')};
   await Promise.all([dest,...Object.values(dirs)].map(dir=>fs.mkdir(dir,{recursive:true})));
   await fs.copyFile(path.join(c.modRequest.projectRoot,'native/launcher/AlfredLauncherIconPackage.java'),path.join(dest,'AlfredLauncherIconPackage.java'));
   const colors=[];
   for(const [id,bg] of Object.entries(PALETTES)){
    if(bg===null)continue; // existing original icon, unchanged
    const base='alfred_launcher_'+id;
    colors.push('  <color name="'+base+'_background">'+bg+'</color>');
    await fs.copyFile(path.join(assets,id+'-foreground.png'),path.join(dirs.foreground,base+'_foreground.png'));
    await fs.copyFile(path.join(assets,id+'.png'),path.join(dirs.legacy,base+'.png'));
    await fs.writeFile(path.join(dirs.adaptive,base+'.xml'),
      '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'+
      '  <background android:drawable="@color/'+base+'_background"/>\n  <foreground android:drawable="@drawable/'+base+'_foreground"/>\n</adaptive-icon>\n');
   }
   await fs.writeFile(path.join(dirs.values,'alfred_launcher_colors.xml'),'<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'+colors.join('\n')+'\n</resources>\n');
   return c;
 }]);
};
module.exports.configureManifest=configureManifest;
module.exports.PALETTES=PALETTES;
