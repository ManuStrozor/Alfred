import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read=p=>readFileSync(new URL('../'+p,import.meta.url));
test('menu routes use dedicated common icons; ChatGPT retains the official path without outline or distortion',()=>{
 const ui=read('JalonDeux.tsx').toString(),icons=read('src/design/PocketIcons.tsx').toString();
 for(const [route,title,icon] of [['operations','Opérations','statement'],['budget-settings','Réglages du budget','budgetPie'],['weather-settings','Rythme et confort','navBudget'],['chatgpt-connection','Connexion ChatGPT','chatGpt']])assert.ok(ui.includes("['"+route+"','"+title+"','"+icon+"']"));
 const path=icons.match(/const openAiBlossomPath='([^']+)'/)[1];
 assert.equal(createHash('sha256').update(path).digest('hex'),'68f124fd05f3b1a4783d1a941d7f0ece8da163532cb23d24799fcc4ee53d7f60');
 assert.match(icons,/if\(name==='chatGpt'\)return <Svg width=\{size\} height=\{size\} viewBox="154 154 408 408"><Path d=\{openAiBlossomPath\} fill=\{color\}/);
});
test('public and private native reminders use one monochrome Alfred icon instead of a bell',()=>{
 const native=read('native/reminders/PocketReminderScheduler.java').toString(),plugin=read('plugins/withAlfredReminders.js').toString();
 assert.equal([...native.matchAll(/setSmallIcon\(R\.drawable\.alfred_reminder_icon\)/g)].length,2);
 assert.doesNotMatch(native,/alfred_reminder_bell/);assert.match(plugin,/res\/drawable-nodpi/);assert.match(plugin,/alfred_reminder_icon\.png/);
 assert.equal(createHash('sha256').update(read('native/reminders/drawable/alfred_reminder_icon.png')).digest('hex'),'a658c945e301f78c7643b2809756041a0aa31cc8712f3a1614f43d7c70864b3f');
});
