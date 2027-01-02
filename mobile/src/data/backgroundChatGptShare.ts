import type {LiveRepository} from './liveBank';
import {autoShareChatGpt,backgroundShareAllowed,markBackgroundShareReadError} from '../design/ChatGptConnector';
import {backgroundSnapshotTask,type SnapshotTaskContext} from './backgroundSnapshotTask';

export function runBackgroundChatGptShare(ctx:SnapshotTaskContext<LiveRepository>){
 return backgroundSnapshotTask(ctx,{allowed:backgroundShareAllowed,publish:(snapshot,valid)=>autoShareChatGpt(snapshot,true,valid),readError:markBackgroundShareReadError});
}
