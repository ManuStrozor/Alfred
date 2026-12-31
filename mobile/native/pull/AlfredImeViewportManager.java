package fr.manu.alfred.banque;

import android.content.Context;
import android.graphics.Rect;
import android.os.Build;
import android.view.ViewTreeObserver;
import android.view.WindowManager;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsAnimationCompat;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Observe the actual Modal/Dialog window, not the Activity window. Never
 * consume insets or modify layout natively; JS uses only measured occlusion. */
public final class AlfredImeViewportManager extends ReactViewManager {
  @Override public String getName() { return "AlfredImeViewport"; }
  @Override public ReactViewGroup createViewInstance(ThemedReactContext c) { return new Viewport(c); }
  @Override public Map<String,Object> getExportedCustomDirectEventTypeConstants() {
    Map<String,Object> inherited=super.getExportedCustomDirectEventTypeConstants();
    Map<String,Object> events=inherited==null?new HashMap<>():new HashMap<>(inherited);
    events.put("topAlfredImeViewport",Collections.singletonMap("registrationName","onAlfredImeViewport"));
    return events;
  }
  private static final class Frame extends Event<Frame> {
    final int y,height,overlap; final boolean visible,authoritative;
    Frame(int surface,int tag,int y,int height,int overlap,boolean visible,boolean authoritative) {
      super(surface,tag);this.y=y;this.height=height;this.overlap=overlap;this.visible=visible;this.authoritative=authoritative;
    }
    @Override public String getEventName(){return "topAlfredImeViewport";}
    @Override public boolean canCoalesce(){return true;}
    @Override protected WritableMap getEventData(){
      WritableMap data=Arguments.createMap();
      data.putInt("screenY",y);data.putInt("height",height);data.putInt("overlap",overlap);data.putBoolean("visible",visible);data.putBoolean("authoritative",authoritative);
      return data;
    }
  }
  private static final class Viewport extends ReactViewGroup {
    private final ThemedReactContext context;
    private final int[] location=new int[2];
    private final Rect visibleFrame=new Rect();
    private final ViewTreeObserver.OnGlobalLayoutListener layout=()->measure(null);
    private ViewTreeObserver observer;
    private int lastY=Integer.MIN_VALUE,lastHeight=-1,lastOverlap=-1;
    private boolean lastVisible,lastAuthoritative;
    Viewport(ThemedReactContext c){super(c);context=c;}
    @Override protected void onAttachedToWindow(){
      super.onAttachedToWindow();
      observer=getViewTreeObserver();observer.addOnGlobalLayoutListener(layout);
      ViewCompat.setWindowInsetsAnimationCallback(this,new WindowInsetsAnimationCompat.Callback(WindowInsetsAnimationCompat.Callback.DISPATCH_MODE_CONTINUE_ON_SUBTREE){
        @Override public WindowInsetsCompat onProgress(WindowInsetsCompat insets,List<WindowInsetsAnimationCompat> animations){
          measure(insets);return insets;
        }
        @Override public void onEnd(WindowInsetsAnimationCompat animation){post(()->measure(null));}
      });
      ViewCompat.requestApplyInsets(this);post(()->measure(null));
    }
    @Override protected void onDetachedFromWindow(){
      if(observer!=null&&observer.isAlive())observer.removeOnGlobalLayoutListener(layout);
      observer=null;ViewCompat.setWindowInsetsAnimationCallback(this,null);
      lastY=Integer.MIN_VALUE;lastHeight=-1;lastOverlap=-1;
      super.onDetachedFromWindow();
    }
    private void measure(WindowInsetsCompat supplied){
      if(!isAttachedToWindow()||getHeight()<=0)return;
      getLocationOnScreen(location);
      int y=location[1],rootBottom=y+getHeight();
      getWindowVisibleDisplayFrame(visibleFrame);
      int windowBottom=rootBottom;
      // API 30+ window metrics preserve the full bounds even when adjustResize
      // already made this Dialog root shorter. On older Android the visible
      // frame below and compat insets remain the fallback.
      if(Build.VERSION.SDK_INT>=30){
        WindowManager wm=(WindowManager)getContext().getSystemService(Context.WINDOW_SERVICE);
        if(wm!=null)windowBottom=Math.max(rootBottom,wm.getCurrentWindowMetrics().getBounds().bottom);
      }else{
        android.view.View root=getRootView();
        if(root!=null){int[] origin=new int[2];root.getLocationOnScreen(origin);windowBottom=Math.max(rootBottom,origin[1]+root.getHeight());}
      }
      WindowInsetsCompat insets=supplied!=null?supplied:ViewCompat.getRootWindowInsets(this);
      int ime=insets==null?0:insets.getInsets(WindowInsetsCompat.Type.ime()).bottom;
      int navigation=insets==null?0:insets.getInsets(WindowInsetsCompat.Type.navigationBars()).bottom;
      float density=getResources().getDisplayMetrics().density;
      ImeViewportMath.Result result=ImeViewportMath.measure(y,rootBottom,windowBottom,visibleFrame.bottom,
          ime,navigation,insets!=null&&insets.isVisible(WindowInsetsCompat.Type.ime()),
          Build.VERSION.SDK_INT>=30,Math.round(80*density));
      final boolean visible=result.visible,authoritative=Build.VERSION.SDK_INT>=30&&insets!=null;int overlap=result.overlap;
      int dpY=Math.round(y/density),dpHeight=Math.round(getHeight()/density),dpOverlap=Math.round(overlap/density);
      if(dpY==lastY&&dpHeight==lastHeight&&dpOverlap==lastOverlap&&visible==lastVisible&&authoritative==lastAuthoritative)return;
      EventDispatcher dispatcher=UIManagerHelper.getEventDispatcherForReactTag(context,getId());
      if(dispatcher==null)return;
      lastY=dpY;lastHeight=dpHeight;lastOverlap=dpOverlap;lastVisible=visible;lastAuthoritative=authoritative;
      dispatcher.dispatchEvent(new Frame(UIManagerHelper.getSurfaceId(this),getId(),dpY,dpHeight,dpOverlap,visible,authoritative));
    }
  }
}
