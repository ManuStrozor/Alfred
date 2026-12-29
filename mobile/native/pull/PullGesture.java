package fr.manu.alfred.banque;

// Pure state machine shared by the actual Android touch surface and JVM tests.
public final class PullGesture {
  public static final float SLOP = 6f, THRESHOLD = 300f;
  // GAS geometry in dp, shared by the native renderer and JVM tests.
  public static float progress(float distance) { return Math.max(0f, Math.min(1f, distance / THRESHOLD)); }
  public static float displacement(float distance) { return Math.max(0f, Math.min(210f, distance * .5f)); }
  public static float logoScale(float distance) { return .8f + .2f * progress(distance); }
  public enum State { IDLE, CANDIDATE, REJECTED, PULLING, CANCELLED }
  private State state = State.IDLE;
  public void down(boolean eligible) { state = eligible ? State.CANDIDATE : State.REJECTED; }
  public State move(float dx, float dy, int pointers, boolean enabled) {
    if (state == State.PULLING || state == State.CANCELLED) {
      if (pointers != 1 || !enabled) state = State.CANCELLED;
      return state;
    }
    if (state != State.CANDIDATE) return state;
    if (pointers != 1 || !enabled) return state = State.REJECTED;
    if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return state;
    // Leave horizontal/diagonal row gestures, upward motion and scrolling alone.
    if (dy <= 0 || Math.abs(dx) > dy) return state = State.REJECTED;
    return state = State.PULLING;
  }
  public boolean release(float dy, boolean enabled) {
    boolean armed = state == State.PULLING && enabled && dy >= THRESHOLD;
    state = State.IDLE;
    return armed;
  }
  public boolean captured() { return state == State.PULLING || state == State.CANCELLED; }
  public void cancel() { state = captured() ? State.CANCELLED : State.REJECTED; }
  public void reset() { state = State.IDLE; }
}
