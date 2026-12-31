package fr.manu.alfred.banque;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.LinearLayout;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.ScrollView;
import android.widget.TextView;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.HashMap;

/** Native launcher configuration; no network, no automatic account or
 * amount consent. Existing settings remain on cancel. */
public final class DonutWidgetConfigActivity extends Activity {
 @Override public void onCreate(Bundle state){
  JSONObject themeProjection=DonutWidgetStore.projection(this);if(themeProjection!=null&&!themeProjection.optBoolean("light",false))setTheme(android.R.style.Theme_Material_NoActionBar);
  super.onCreate(state);
  int id=getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,AppWidgetManager.INVALID_APPWIDGET_ID);
  Intent result=new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,id);setResult(RESULT_CANCELED,result);
  if(!DonutWidgetStore.owns(this,id)){finish();return;}
  JSONObject p=DonutWidgetStore.projection(this);JSONArray a=p==null?null:p.optJSONArray("accounts");
  float d=getResources().getDisplayMetrics().density;int pad=Math.round(20*d);
  LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setPadding(pad,pad,pad,pad);
  ScrollView scroll=new ScrollView(this);scroll.addView(root);setContentView(scroll);
  TextView title=new TextView(this);title.setText("Widget Donut");title.setTextSize(24);root.addView(title);
  TextView help=new TextView(this);help.setText("Choisis un compte. Le widget utilise le dernier calcul local, sans synchroniser la banque.");root.addView(help);
  if(a==null||a.length()==0){TextView empty=new TextView(this);empty.setText("Aucun compte budgétaire disponible. Ouvre Alfred puis ajoute le widget.");root.addView(empty);Button close=new Button(this);close.setText("Fermer");close.setOnClickListener(v->finish());root.addView(close);return;}
  RadioGroup group=new RadioGroup(this);group.setOrientation(RadioGroup.VERTICAL);root.addView(group);HashMap<Integer,String> accountIds=new HashMap<>();
  String previous=DonutWidgetStore.bound(this,id),primary=p.optString("primaryId");
  for(int i=0;i<a.length();i++){JSONObject entry=a.optJSONObject(i);if(entry==null)continue;String account=entry.optString("id");if(account.isEmpty())continue;
   RadioButton row=new RadioButton(this);row.setId(View.generateViewId());row.setText(entry.optString("name")+(account.equals(primary)?" · principal":""));row.setMinHeight(Math.round(44*d));group.addView(row);accountIds.put(row.getId(),account);if(account.equals(previous))group.check(row.getId());}
  CheckBox show=new CheckBox(this);show.setText("Afficher les montants sur l’écran d’accueil");show.setChecked(previous!=null&&DonutWidgetStore.prefs(this).getBoolean("show:"+id,false));root.addView(show);
  TextView privacy=new TextView(this);privacy.setText("Le masquage d’Alfred est toujours prioritaire. Les montants affichés sur l’écran d’accueil peuvent être vus par une autre personne.");root.addView(privacy);
  Button save=new Button(this);save.setText("Ajouter le widget");save.setEnabled(group.getCheckedRadioButtonId()!=-1);root.addView(save);group.setOnCheckedChangeListener((g,checked)->save.setEnabled(accountIds.containsKey(checked)));
  save.setOnClickListener(view->{String account=accountIds.get(group.getCheckedRadioButtonId());if(!DonutWidgetStore.owns(this,id)||account==null||DonutWidgetStore.account(DonutWidgetStore.projection(this),account)==null){finish();return;}DonutWidgetStore.bind(this,id,account,show.isChecked());DonutWidgetProvider.updateSafely(this,AppWidgetManager.getInstance(this),id);DonutWidgetProvider.updateAll(this);setResult(RESULT_OK,result);finish();});
 }
}
