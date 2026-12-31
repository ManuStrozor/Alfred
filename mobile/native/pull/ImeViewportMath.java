package fr.manu.alfred.banque;

/** Pixel math separated from Android framework for regression fixtures. */
final class ImeViewportMath {
  static final class Result {
    final boolean visible;
    final int overlap;
    Result(boolean visible,int overlap){this.visible=visible;this.overlap=overlap;}
  }
  static Result measure(int y,int rootBottom,int windowBottom,int frameBottom,int ime,int navigation,
                        boolean imeVisible,boolean independentWindowBounds,int threshold) {
    boolean nativeVisible=imeVisible&&ime>0;
    boolean frameVisible=frameBottom>y&&windowBottom-frameBottom-navigation>threshold;
    // On older Android the decor/root may itself already have resized; never
    // subtract the IME inset from such a root. The visible frame is absolute.
    int keyboardTop=rootBottom;
    if(nativeVisible&&independentWindowBounds)keyboardTop=Math.min(keyboardTop,windowBottom-ime);
    if(frameVisible||nativeVisible&&frameBottom>y)keyboardTop=Math.min(keyboardTop,frameBottom);
    boolean visible=nativeVisible||frameVisible;
    return new Result(visible,visible?Math.max(0,Math.min(rootBottom-y,rootBottom-keyboardTop)):0);
  }
}
