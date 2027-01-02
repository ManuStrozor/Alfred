import { registerRootComponent } from 'expo';
import App from './JalonDeux';
import { AppRegistry,NativeModules,Platform } from 'react-native';
import {configureLocalExecutionLease} from './src/data/localExecutionLease';
if(Platform.OS==='android'){
 const bridge=NativeModules.AlfredBackgroundWork;
 // A production Android build without the required guard must not start a
 // second unguarded database runtime. Native package is installed in prebuild.
 configureLocalExecutionLease({
  acquireLocalLease:()=>bridge?bridge.acquireLocalLease():Promise.reject(Error('Stockage local indisponible.')),
  releaseLocalLease:id=>bridge?bridge.releaseLocalLease(id):Promise.resolve(false),
 });
 AppRegistry.registerHeadlessTask('AlfredBackgroundWork',()=>async args=>{
  try{const runtime=await import('./src/data/backgroundRuntime');await runtime.runAlfredBackgroundTask(args);}
  catch{try{await bridge?.completeJob(args?.jobId,'retry');}catch{}}
 });
}
registerRootComponent(App);
