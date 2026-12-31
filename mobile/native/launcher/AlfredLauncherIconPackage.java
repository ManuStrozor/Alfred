package fr.manu.alfred.banque;

import android.content.ComponentName;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.uimanager.ViewManager;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public final class AlfredLauncherIconPackage implements ReactPackage {
  @Override public List<NativeModule> createNativeModules(ReactApplicationContext context) {
    return Collections.singletonList(new LauncherIconModule(context));
  }
  @Override public List<ViewManager> createViewManagers(ReactApplicationContext context) {
    return Collections.emptyList();
  }

  private static final class LauncherIconModule extends ReactContextBaseJavaModule {
    private static final String ORIGINAL = "original";
    private static final String[] IDS = {"original", "mono", "dark", "light", "ocean", "violet", "forest"};
    private static final Object LOCK = new Object();
    private final ReactApplicationContext context;
    private final PackageManager pm;
    private final SharedPreferences preferences;

    LauncherIconModule(ReactApplicationContext context) {
      super(context);
      this.context = context;
      pm = context.getPackageManager();
      preferences = context.getSharedPreferences("alfred_launcher_icon", 0);
    }
    @Override public String getName() { return "AlfredLauncherIcon"; }

    private boolean known(String id) {
      for (String item : IDS) if (item.equals(id)) return true;
      return false;
    }
    /** Only the explicitly declared launcher aliases are ever changed. */
    private ComponentName alias(String id) {
      if (!known(id)) throw new IllegalArgumentException("Icône inconnue");
      return new ComponentName(context.getPackageName(), context.getPackageName() +
          ".LauncherIcon" + Character.toUpperCase(id.charAt(0)) + id.substring(1));
    }
    private void verifyAliases() throws PackageManager.NameNotFoundException {
      for (String id : IDS) {
        ActivityInfo info = pm.getActivityInfo(alias(id), PackageManager.MATCH_DISABLED_COMPONENTS);
        if (!(context.getPackageName()+".MainActivity").equals(info.targetActivity))
          throw new IllegalStateException("Alias Alfred invalide");
      }
    }
    private boolean enabled(String id) {
      int state = pm.getComponentEnabledSetting(alias(id));
      return state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED ||
          (state == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT && ORIGINAL.equals(id));
    }
    private List<String> active() {
      List<String> found = new ArrayList<>();
      for (String id : IDS) if (enabled(id)) found.add(id);
      return found;
    }
    private void select(String target) {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        // Atomic package-manager transaction on Android 13+: no intermediate duplicate or gap.
        List<PackageManager.ComponentEnabledSetting> settings = new ArrayList<>();
        for (String id : IDS) if (enabled(id) != id.equals(target))
          settings.add(new PackageManager.ComponentEnabledSetting(alias(id),
              id.equals(target) ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED :
                  PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP));
        if (!settings.isEmpty()) pm.setComponentEnabledSettings(settings);
      } else {
        // Older supported Android: enable first, then disable every other active alias.
        // Never disable the only available icon before its replacement exists.
        if (!enabled(target)) pm.setComponentEnabledSetting(alias(target),
            PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
        for (String id : IDS) if (!id.equals(target) && enabled(id))
          pm.setComponentEnabledSetting(alias(id), PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
              PackageManager.DONT_KILL_APP);
      }
      List<String> result = active();
      if (result.size() != 1 || !target.equals(result.get(0)))
        throw new IllegalStateException("Icône Alfred non confirmée");
      // PM is authoritative and persists through app restarts/updates. Preference is solely a
      // repair hint if Android <13 was interrupted while two aliases were temporarily enabled.
      preferences.edit().putString("last_confirmed", target).apply();
    }

    private String current() throws PackageManager.NameNotFoundException {
      verifyAliases();
      List<String> found = active();
      if (found.size() == 1) {
        String only = found.get(0);
        if (!only.equals(preferences.getString("last_confirmed", ORIGINAL)))
          preferences.edit().putString("last_confirmed", only).apply();
        return only;
      }
      String hint = preferences.getString("last_confirmed", ORIGINAL);
      String repair = found.contains(hint) ? hint : found.contains(ORIGINAL) ? ORIGINAL :
          found.isEmpty() ? ORIGINAL : found.get(0);
      select(repair);
      return repair;
    }

    @ReactMethod public void getLauncherIcon(Promise promise) {
      synchronized (LOCK) {
        try { promise.resolve(current()); }
        catch (Exception error) { promise.reject("LAUNCHER_ICON_UNAVAILABLE", "L’icône du lanceur n’a pas pu être vérifiée."); }
      }
    }
    @ReactMethod public void setLauncherIcon(String id, Promise promise) {
      synchronized (LOCK) {
        String previous;
        if (!known(id)) { promise.reject("LAUNCHER_ICON_INVALID", "Cette icône n’est pas disponible."); return; }
        try { previous = current(); }
        catch (Exception error) { promise.reject("LAUNCHER_ICON_UNAVAILABLE", "L’icône du lanceur n’a pas pu être vérifiée."); return; }
        if (previous.equals(id)) { promise.resolve(null); return; }
        try {
          select(id);
          promise.resolve(null);
        } catch (Exception error) {
          // Restore the last known icon if a legacy switch was interrupted. Do not clear any
          // application data, kill the app, or change MainActivity/deep-link components.
          try { select(previous); } catch (Exception ignored) { /* Get repairs on next screen open. */ }
          promise.reject("LAUNCHER_ICON_FAILED", "Le lanceur n’a pas confirmé le changement d’icône. Réessaie.");
        }
      }
    }
  }
}
