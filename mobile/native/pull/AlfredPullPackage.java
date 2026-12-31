package fr.manu.alfred.banque;

import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.ViewManager;
import com.facebook.react.uimanager.annotations.ReactProp;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.uimanager.events.NativeGestureUtil;
import com.facebook.react.views.scroll.ReactScrollView;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public final class AlfredPullPackage implements ReactPackage {
  @Override public List<NativeModule> createNativeModules(ReactApplicationContext c) { return Collections.emptyList(); }
  @Override public List<ViewManager> createViewManagers(ReactApplicationContext c) {
    return java.util.Arrays.asList(new PullManager(),new AlfredSheetManager(),new AlfredImeViewportManager());
  }
  public static final class PullManager extends ReactViewManager {
    @Override public String getName() { return "AlfredPullSurface"; }
    @Override public ReactViewGroup createViewInstance(ThemedReactContext context) { return new Surface(context); }
    @ReactProp(name="pullEnabled", defaultBoolean=true)
    public void setPullEnabled(ReactViewGroup view, boolean enabled) { ((Surface)view).setPullEnabled(enabled); }
    @ReactProp(name="pullTop", defaultFloat=0f)
    public void setPullTop(ReactViewGroup view, float top) { ((Surface)view).pullTop=top; }
    @ReactProp(name="pullEpoch", defaultInt=0)
    public void setPullEpoch(ReactViewGroup view, int epoch) { ((Surface)view).settle(epoch); }
    @Override public Map<String,Object> getExportedCustomDirectEventTypeConstants() {
      Map<String,Object> inherited=super.getExportedCustomDirectEventTypeConstants();
      Map<String,Object> events = inherited==null?new HashMap<>():new HashMap<>(inherited);
      events.put("topAlfredPull", Collections.singletonMap("registrationName","onAlfredPull"));
      return events;
    }
  }
  private static final class PullEvent extends Event<PullEvent> {
    private final String phase;
    private final double distance;
    private final boolean armed;
    PullEvent(int surface, int tag, String phase, double distance, boolean armed) {
      super(surface, tag);this.phase=phase;this.distance=distance;this.armed=armed;
    }
    @Override public String getEventName(){return "topAlfredPull";}
    // There is only one bridge event per armed release, never one per move.
    @Override public boolean canCoalesce(){return false;}
    @Override protected WritableMap getEventData(){
      WritableMap data=Arguments.createMap();
      data.putString("phase",phase);data.putDouble("distance",distance);data.putBoolean("armed",armed);return data;
    }
  }
  private static final class Surface extends ReactViewGroup {
    private final ThemedReactContext reactContext;
    private final PullGesture gesture=new PullGesture();
    private float startX,startY,pullTop;
    private boolean pullEnabled=true, awaitingDecision=false;
    private int pullEpoch;
    private final PullTrace trace=new PullTrace();
    private ViewGroup traceHost;
    void setPullEnabled(boolean enabled){
      pullEnabled=enabled;
      if(!enabled&&!awaitingDecision){gesture.cancel();clearTrace();}
    }
    void settle(int epoch){
      if(epoch==pullEpoch)return;
      pullEpoch=epoch;
      if(awaitingDecision){awaitingDecision=false;clearTrace();}
    }
    private void showTrace(float distance,float density){
      if(distance<=0){clearTrace();return;}
      // Direct native parent is the full SafeAreaView screen. The overlay
      // paints above its children without participating in layout or touch.
      if(!(getParent() instanceof ViewGroup))return;
      ViewGroup host=(ViewGroup)getParent();
      if(traceHost!=host){
        clearTrace();traceHost=host;
        host.getOverlay().add(trace);
      }
      if(trace.getBounds().width()!=host.getWidth()||trace.getBounds().height()!=host.getHeight())
        trace.setBounds(0,0,host.getWidth(),host.getHeight());
      trace.update(distance,pullTop,density);
    }
    private void clearTrace(){
      if(traceHost!=null){traceHost.getOverlay().remove(trace);traceHost=null;}
    }
    @Override protected void onDetachedFromWindow(){
      clearTrace();awaitingDecision=false;gesture.reset();super.onDetachedFromWindow();
    }
    @Override protected void onWindowVisibilityChanged(int visibility){
      super.onWindowVisibilityChanged(visibility);
      if(visibility!=View.VISIBLE&&gesture!=null){clearTrace();awaitingDecision=false;gesture.reset();}
    }
    Surface(ThemedReactContext context){super(context);reactContext=context;}
    private ReactScrollView findScroll(View view) {
      if(view instanceof ReactScrollView)return (ReactScrollView)view;
      if(view instanceof ViewGroup){
        ViewGroup group=(ViewGroup)view;
        for(int i=0;i<group.getChildCount();i++){ReactScrollView result=findScroll(group.getChildAt(i));if(result!=null)return result;}
      }
      return null;
    }
    private boolean emitRelease(float distance){
      EventDispatcher dispatcher=UIManagerHelper.getEventDispatcherForReactTag(reactContext,getId());
      if(dispatcher==null)return false;
      dispatcher.dispatchEvent(new PullEvent(UIManagerHelper.getSurfaceId(this),getId(),"release",Math.max(0,distance),true));
      return true;
    }
    @Override public boolean dispatchTouchEvent(MotionEvent event){
      final int action=event.getActionMasked();
      final float density=getResources().getDisplayMetrics().density;
      if(action==MotionEvent.ACTION_DOWN){
        ReactScrollView scroll=findScroll(this);
        startX=event.getX();startY=event.getY();
        gesture.down(pullEnabled&&!awaitingDecision&&scroll!=null&&!scroll.canScrollVertically(-1)&&scroll.getScrollY()<=1);
      }
      final float dx=(event.getX()-startX)/density,dy=(event.getY()-startY)/density;
      if(action==MotionEvent.ACTION_MOVE){
        boolean wasCaptured=gesture.captured();
        PullGesture.State next=gesture.move(dx,dy,event.getPointerCount(),pullEnabled);
        if(next==PullGesture.State.PULLING&&!wasCaptured){
          // Cancel the child's press/scroll before taking over a downward pull.
          MotionEvent cancel=MotionEvent.obtain(event);cancel.setAction(MotionEvent.ACTION_CANCEL);
          super.dispatchTouchEvent(cancel);cancel.recycle();
          NativeGestureUtil.notifyNativeGestureStarted(this,event);
        }
        if(gesture.captured()){
          if(next==PullGesture.State.PULLING)showTrace(dy,density);else clearTrace();
          return true;
        }
      } else if(action==MotionEvent.ACTION_POINTER_DOWN){
        gesture.cancel();if(gesture.captured()){clearTrace();return true;}
      } else if(gesture.captured()){
        if(action==MotionEvent.ACTION_UP){
          boolean armed=gesture.release(dy,pullEnabled);
          if(armed){
            // Keep the last grey frame until the same React commit either
            // mounts the loading logo (eligible bank claimed) or clears it.
            awaitingDecision=true;showTrace(dy,density);
            if(!emitRelease(dy)){awaitingDecision=false;clearTrace();}
          }else clearTrace();
          NativeGestureUtil.notifyNativeGestureEnded(this,event);
        }else if(action==MotionEvent.ACTION_CANCEL){
          gesture.reset();clearTrace();NativeGestureUtil.notifyNativeGestureEnded(this,event);
        }
        return true;
      }
      if(action==MotionEvent.ACTION_UP||action==MotionEvent.ACTION_CANCEL)gesture.reset();
      return super.dispatchTouchEvent(event);
    }
  }
}
