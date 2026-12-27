package fr.manu.alfred.banque;

import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PathMeasure;
import android.graphics.PixelFormat;
import android.graphics.drawable.Drawable;

/** Finger-controlled grey GAS logo. All drawing stays on the Android UI thread.
 * This drawable belongs to the outer screen overlay, not the scroll content:
 * it never requests a layout or changes the scroll position. */
final class PullTrace extends Drawable {
  private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
  private final Path mark = new Path(), shield = new Path();
  private final Path markTrace = new Path(), shieldTrace = new Path();
  private final PathMeasure markMeasure, shieldMeasure;
  private float distance, top, density = 1f;

  PullTrace() {
    // Same viewBox (120 x 128) and curves as PullLoader.tsx and GAS.
    mark.moveTo(42,68);
    mark.cubicTo(48,55,51,44,60,35);
    mark.cubicTo(68,43,71,52,73,60);
    mark.cubicTo(69,83,36,67,30,95);
    shield.moveTo(23,84);
    shield.cubicTo(17,69,10,48,14,27);
    shield.cubicTo(28,23,48,20,60,10);
    shield.cubicTo(73,20,90,23,107,27);
    shield.cubicTo(109,48,105,74,91,94);
    shield.lineTo(79,71);
    shield.lineTo(91,94);
    shield.cubicTo(81,108,72,112,60,118);
    shield.cubicTo(50,114,44,109,38,104);
    markMeasure = new PathMeasure(mark,false);
    shieldMeasure = new PathMeasure(shield,false);
    paint.setStyle(Paint.Style.STROKE);
    paint.setStrokeWidth(7f);
    paint.setStrokeCap(Paint.Cap.ROUND);
    paint.setStrokeJoin(Paint.Join.ROUND);
    paint.setColor(Color.rgb(176,176,194));
  }

  void update(float distance, float top, float density) {
    if(this.distance==distance && this.top==top && this.density==density)return;
    this.distance=distance;this.top=top;this.density=density;
    // Android combines pending invalidations at the next display frame; draw()
    // uses the latest distance, not a queue of historic React events.
    invalidateSelf();
  }

  @Override public void draw(Canvas canvas) {
    float p=PullGesture.progress(distance);
    if(p<=0f)return;
    int saved=canvas.save();
    canvas.clipRect(getBounds());
    canvas.drawColor(Color.argb(Math.round(153f*p),0,0,0));
    // 88dp container, 80dp SVG, 10dp top offset + movement/2.
    float scale=density*(80f/128f)*PullGesture.logoScale(distance);
    canvas.translate(getBounds().exactCenterX(),getBounds().top+density*(top+54f+PullGesture.displacement(distance)));
    canvas.scale(scale,scale);
    canvas.translate(-60f,-64f);
    paint.setAlpha(Math.round(255f*.13f*p));
    canvas.drawPath(mark,paint);
    canvas.drawPath(shield,paint);
    // Reuse measured paths; no SVG nodes, filters, allocations, or JS
    // animation updates while the user's finger moves.
    markTrace.rewind();shieldTrace.rewind();
    markMeasure.getSegment(0f,markMeasure.getLength()*p,markTrace,true);
    shieldMeasure.getSegment(0f,shieldMeasure.getLength()*p,shieldTrace,true);
    paint.setAlpha(Math.round(255f*p));
    canvas.drawPath(markTrace,paint);
    canvas.drawPath(shieldTrace,paint);
    canvas.restoreToCount(saved);
  }

  @Override public void setAlpha(int alpha) {}
  @Override public void setColorFilter(ColorFilter filter) {}
  @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
}
