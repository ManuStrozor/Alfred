// SDK54 navigation-bar plugin does not yet expose enforceContrast.
// Keep the native Activity configuration reproducible under Expo prebuild.
const {withAndroidStyles,withMainActivity,AndroidConfig}=require('expo/config-plugins');
module.exports=function withTransparentBars(config){
 config=withAndroidStyles(config,c=>{
   for(const [name,value] of [
     ['android:navigationBarColor','@android:color/transparent'],
     ['android:statusBarColor','@android:color/transparent'],
     ['android:enforceNavigationBarContrast','false'],
     ['android:enforceStatusBarContrast','false'],
     ['android:windowLightNavigationBar','false'],
     ['android:windowLightStatusBar','false']
   ])c.modResults=AndroidConfig.Styles.assignStylesValue(c.modResults,{add:true,parent:AndroidConfig.Styles.getAppThemeGroup(),name,value});
   return c;
 });
 return withMainActivity(config,c=>{
  if(c.modResults.language!=='kt')throw Error('MainActivity Kotlin attendu');
  const marker='// Alfred: transparent system bars';
  if(!c.modResults.contents.includes(marker)){
    const target='super.onCreate(null)';
    if(!c.modResults.contents.includes(target))throw Error('Point de création Activity introuvable');
    c.modResults.contents=c.modResults.contents.replace(target,target+`
    ${marker}
    androidx.core.view.WindowCompat.setDecorFitsSystemWindows(window, false)
    window.setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
    window.statusBarColor = android.graphics.Color.TRANSPARENT
    window.navigationBarColor = android.graphics.Color.TRANSPARENT
    if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
      window.isNavigationBarContrastEnforced = false
      window.isStatusBarContrastEnforced = false
    }
    `);
  }
  return c;
 });
}
