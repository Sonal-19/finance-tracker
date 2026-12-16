package lol.u4.ft.ftnative.festival

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.os.Build
import android.provider.Settings
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.random.Random
import lol.u4.ft.ftnative.sounds.SceneTune

/**
 * The festival shows (web System config → New Year / Diwali / Holi / Eid
 * scene), drawn natively over the whole app: a hardware-accelerated View on
 * the activity's decor view, redrawn on the display's frame clock. It never
 * takes a touch and removes itself when the show ends.
 *
 * About 8 seconds each: the festival's programme (FestivalPrograms.kt) under
 * an optional night sky, with its banner in the middle. The same shows as
 * the web's `components/festival-scene/` and the iPhone's FestivalKit.swift;
 * positions are kept in dp and scaled when drawn.
 */
object FestivalKit {
  private var view: FestivalView? = null

  fun play(activity: Activity, theme: String, year: Int, force: Boolean) {
    if (!force && reduceMotion(activity)) return
    // A show still fading out (the scene just changed) makes way at once.
    view?.let { (it.parent as? ViewGroup)?.removeView(it) }
    view = null
    val decor = activity.window?.decorView as? ViewGroup ?: return
    val density = activity.resources.displayMetrics.density
    val show = FestivalShow(decor.width / density.toDouble(), decor.height / density.toDouble(), lookFor(theme, year))
    val v = FestivalView(activity, show)
    v.onDone = {
      (v.parent as? ViewGroup)?.removeView(v)
      if (view === v) {
        view = null
        SceneTune.stop()
      }
    }
    decor.addView(v, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
    v.bringToFront()
    view = v
    v.postInvalidateOnAnimation()
    SceneTune.play(activity, theme)
  }

  /** Fades it out early (leaving Home). */
  fun stop() {
    view?.show?.stop()
    SceneTune.stop()
  }

  /** Settings → Accessibility → Remove animations sets the scale to 0. */
  private fun reduceMotion(ctx: Context): Boolean =
    Settings.Global.getFloat(ctx.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
}

@SuppressLint("ViewConstructor")
private class FestivalView(ctx: Context, val show: FestivalShow) : View(ctx) {
  var onDone: (() -> Unit)? = null
  private val density = ctx.resources.displayMetrics.density

  init {
    isClickable = false
    isFocusable = false
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
    // No hardware layer: it redraws every frame, so a layer was only an
    // extra full-screen pass per frame (scrolling under it stuttered).
    elevation = 10_000f
  }

  @SuppressLint("ClickableViewAccessibility")
  override fun onTouchEvent(event: MotionEvent?) = false
  override fun dispatchTouchEvent(event: MotionEvent?) = false

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    show.step(System.nanoTime() / 1e9)
    canvas.save()
    canvas.scale(density, density)
    show.draw(canvas)
    canvas.restore()
    if (show.done) post { onDone?.invoke() } else postInvalidateOnAnimation()
  }
}

private const val MAX_PARTICLES = 1100
/** Seconds of real time after which a show fades out however far it got. */
private const val WALL_LIMIT = SHOW + 2
private val TRAIL = hex("#ffd9a0")
private val GLITTER = hex("#fff6d5")

internal class FestivalShow(val width: Double, val height: Double, private val look: Look) {
  private val particles = ArrayList<Particle>()
  private val born = ArrayList<Particle>()
  private var clock = 0.0
  private var last: Double? = null
  /** Wall-clock start: a frame advances the show 0.05 s at most, so on a
   * struggling phone it would crawl on for minutes; this ends it anyway. */
  private var startedAt: Double? = null
  private var stopAt: Double? = null
  var done = false
    private set

  /** Scale with the screen so a piece reads the same on every phone. */
  val unit = min(1.6, max(0.85, min(width, height) / 420))
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
  private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER }
  private val path = Path()

  init {
    look.programme(this)
    particles.addAll(born)
    born.clear()
  }

  fun stop() {
    if (stopAt == null) stopAt = clock
  }

  fun add(p: Particle) {
    if (particles.size + born.size < MAX_PARTICLES) born.add(p)
  }

  /** A firework shell: a ring of streaks, slow embers, then glitter. */
  private fun burst(x: Double, y: Double, colors: IntArray, scale: Double) {
    val u = unit * scale
    val count = (34 * min(1.3, scale + 0.15)).roundToInt()
    val offset = rand(0.0, TAU)
    for (i in 0 until count) {
      val a = offset + i.toDouble() / count * TAU + rand(-0.06, 0.06)
      val s = 290 * u * rand(0.75, 1.05)
      add(Particle(Kind.STREAK, x, y, cos(a) * s, sin(a) * s, ttl = rand(0.8, 1.05),
        size = rand(2.0, 3.0) * unit, color = pick(colors), drag = 0.05, gravity = 70 * u))
    }
    for (i in 0 until count / 2) {
      val a = rand(0.0, TAU)
      val s = 250 * u * rand(0.1, 0.55)
      add(Particle(Kind.SPARK, x, y, cos(a) * s, sin(a) * s, ttl = rand(0.8, 1.4),
        size = rand(1.2, 2.2) * unit, color = pick(colors), drag = 0.08, gravity = 90 * u))
    }
    repeat(10) {
      val a = rand(0.0, TAU)
      val d = rand(40.0, 110.0) * u
      add(Particle(Kind.GLITTER, x + cos(a) * d, y + sin(a) * d, age = -rand(0.55, 0.9),
        ttl = rand(0.5, 0.9), size = rand(1.0, 1.8) * unit, color = GLITTER, gravity = 30.0))
    }
  }

  /** What moving pieces leave behind each frame. */
  private fun emit(p: Particle) {
    if (p.kind == Kind.ROCKET && Random.nextDouble() < 0.7)
      add(Particle(Kind.SPARK, p.x, p.y, rand(-20.0, 20.0), rand(10.0, 50.0), ttl = rand(0.25, 0.45),
        size = rand(0.8, 1.5) * unit, color = TRAIL, gravity = 60.0))
    val sparks = p.colors
    if (p.kind == Kind.FOUNTAIN && sparks != null)
      repeat(2) {
        add(Particle(Kind.SPARK, p.x + rand(-3.0, 3.0), p.y, rand(-70.0, 70.0) * unit, -rand(380.0, 560.0) * unit,
          ttl = rand(0.7, 1.1), size = rand(1.2, 2.4) * unit, color = pick(sparks), drag = 0.3, gravity = 520 * unit))
      }
  }

  private val fadeOut get() = stopAt?.let { 1 - ramp(clock, it, it + 0.4) } ?: 1.0

  fun step(now: Double) {
    val dt = min(0.05, max(0.0, now - (last ?: now)))
    last = now
    val started = startedAt ?: now.also { startedAt = it }
    if (now - started > WALL_LIMIT) stop()
    clock += dt
    val it = particles.iterator()
    while (it.hasNext()) {
      val p = it.next()
      p.age += dt
      if (p.age < 0) continue
      if (p.age >= p.ttl) {
        val shell = p.colors
        if (p.kind == Kind.ROCKET && shell != null) burst(p.x, p.y, shell, p.big)
        it.remove()
        continue
      }
      val keep = p.drag.pow(dt)
      p.vx *= keep
      p.vy = p.vy * keep + p.gravity * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.rot += p.vr * dt
      emit(p)
    }
    particles.addAll(born)
    born.clear()
    if (fadeOut <= 0 || (clock > SHOW + 1 && particles.isEmpty())) done = true
  }

  // ── Drawing (the same shapes as the web's festival-scene/draw.ts) ──────

  private fun alpha(a: Double) = (a.coerceIn(0.0, 1.0) * 255).roundToInt()

  fun draw(canvas: Canvas) {
    val out = fadeOut
    look.sky?.let { sky ->
      val a = ramp(clock, 0.0, 0.6) * (1 - ramp(clock, SHOW, SHOW + 1)) * out
      if (a > 0) {
        paint.shader = LinearGradient(0f, 0f, 0f, height.toFloat(), sky[0], sky[1], Shader.TileMode.CLAMP)
        paint.style = Paint.Style.FILL
        paint.alpha = alpha(a)
        canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), paint)
        paint.shader = null
      }
    }
    for (p in particles) if (p.age >= 0) draw(canvas, p, out)
    drawBanner(canvas, out)
  }

  /** Long-lived pieces (diyas, the moon) fade in and out at their ends. */
  private fun lifeFade(p: Particle) = min(1.0, p.age / 0.4) * min(1.0, (p.ttl - p.age) / 0.6)

  private fun draw(canvas: Canvas, p: Particle, out: Double) {
    val t = p.age / p.ttl
    val fade = 1 - t * t
    paint.shader = null
    paint.style = Paint.Style.FILL
    paint.color = p.color
    val x = p.x.toFloat()
    val y = p.y.toFloat()
    when (p.kind) {
      Kind.STREAK, Kind.ROCKET -> {
        // Dash length follows speed, so it shrinks as the shell slows.
        val k = if (p.kind == Kind.ROCKET) 0.05 else 0.07
        paint.style = Paint.Style.STROKE
        paint.strokeCap = Paint.Cap.ROUND
        paint.strokeWidth = p.size.toFloat()
        paint.alpha = alpha(out * if (p.kind == Kind.ROCKET) 1.0 else fade)
        canvas.drawLine(x, y, (p.x - p.vx * k).toFloat(), (p.y - p.vy * k).toFloat(), paint)
      }
      Kind.SPARK, Kind.GLITTER -> {
        val flicker = if (p.kind == Kind.GLITTER) Random.nextDouble() else rand(0.6, 1.0)
        paint.alpha = alpha(out * fade * flicker)
        canvas.drawCircle(x, y, p.size.toFloat(), paint)
      }
      Kind.CONFETTI -> {
        paint.alpha = alpha(out * min(1.0, (1 - t) * 4))
        canvas.save()
        canvas.translate(x, y)
        canvas.rotate(Math.toDegrees(p.rot).toFloat())
        // Flip around its long side, like a paper strip tumbling.
        canvas.scale(1f, max(0.05, abs(cos(p.rot * 1.7))).toFloat())
        val s = p.size.toFloat()
        canvas.drawRect(-s / 2, -s / 4, s / 2, s / 4, paint)
        canvas.restore()
      }
      Kind.PUFF -> {
        // A cloud of colour powder: grows fast, then thins out.
        val e = 1 - (1 - t).pow(3)
        val r = (p.size * (0.35 + 0.9 * e)).toFloat()
        if (r <= 0f) return
        paint.shader = RadialGradient(x, y, r, intArrayOf(p.color, p.color, p.color and 0x00FFFFFF),
          floatArrayOf(0f, 0.55f, 1f), Shader.TileMode.CLAMP)
        paint.alpha = alpha(out * (1 - t) * 0.85)
        canvas.drawCircle(x, y, r, paint)
      }
      Kind.STAR -> {
        // Twinkle: grow in, shimmer, fade.
        val s = if (t < 0.2) t / 0.2 else 1.0
        paint.alpha = alpha(out * fade * (0.65 + 0.35 * sin(p.age * 12 + p.big)))
        canvas.save()
        canvas.translate(x, y)
        canvas.rotate(Math.toDegrees(p.rot).toFloat())
        path.reset()
        for (i in 0 until 8) {
          val rr = if (i % 2 == 0) p.size * s else p.size * s * 0.35
          val a = i / 8.0 * TAU
          val px = (cos(a) * rr).toFloat()
          val py = (sin(a) * rr).toFloat()
          if (i == 0) path.moveTo(px, py) else path.lineTo(px, py)
        }
        path.close()
        canvas.drawPath(path, paint)
        canvas.restore()
      }
      Kind.DIYA -> drawDiya(canvas, p, out * lifeFade(p))
      Kind.MOON -> drawMoon(canvas, p, out * lifeFade(p))
      Kind.FOUNTAIN -> {}
    }
  }

  /** A clay lamp: a bowl with a glowing, flickering flame. */
  private fun drawDiya(canvas: Canvas, p: Particle, a: Double) {
    if (a <= 0) return
    val s = p.size.toFloat()
    val x = p.x.toFloat()
    val y = p.y.toFloat()
    paint.shader = RadialGradient(x, y - s, s * 3, hex("#ffc450", 0.55), hex("#ff8c00", 0.0), Shader.TileMode.CLAMP)
    paint.alpha = alpha(a)
    canvas.drawCircle(x, y - s, s * 3, paint)
    paint.shader = null
    path.reset()
    path.moveTo(x - s * 1.25f, y)
    path.quadTo(x, y + s * 1.4f, x + s * 1.25f, y)
    path.close()
    fill(canvas, path, hex("#b4441a"), a)
    paint.color = hex("#f59e0b")
    paint.alpha = alpha(a)
    canvas.drawRect(x - s * 1.25f, y - s * 0.12f, x + s * 1.25f, y + s * 0.12f, paint)
    val f = (1 + sin(p.age * 19 + p.rot) * 0.08 + rand(0.0, 0.06)).toFloat()
    val top = y - s * 1.9f * f
    path.reset()
    path.moveTo(x, top)
    path.quadTo(x + s * 0.55f, y - s * 0.6f, x, y - s * 0.2f)
    path.quadTo(x - s * 0.55f, y - s * 0.6f, x, top)
    fill(canvas, path, hex("#ffd166"), a)
    paint.color = hex("#fff6d5")
    paint.alpha = alpha(a)
    canvas.drawOval(RectF(x - s * 0.16f, y - s * 0.92f, x + s * 0.16f, y - s * 0.28f), paint)
  }

  /** A crescent moon with a soft halo: the full disc with a second, offset
   * one cut out of it. */
  private fun drawMoon(canvas: Canvas, p: Particle, a: Double) {
    if (a <= 0) return
    val r = p.size.toFloat()
    val x = p.x.toFloat()
    val y = p.y.toFloat()
    paint.shader = RadialGradient(x, y, r * 2.2f, intArrayOf(hex("#ffe696", 0.35), hex("#ffe696", 0.35), hex("#ffe696", 0.0)),
      floatArrayOf(0f, 0.27f, 1f), Shader.TileMode.CLAMP)
    paint.alpha = alpha(a)
    canvas.drawCircle(x, y, r * 2.2f, paint)
    val disc = Path().apply { addCircle(x, y, r, Path.Direction.CW) }
    val cut = Path().apply { addCircle(x + r * 0.45f, y - r * 0.2f, r * 0.85f, Path.Direction.CW) }
    disc.op(cut, Path.Op.DIFFERENCE)
    paint.shader = LinearGradient(x - r, y - r, x + r, y + r, hex("#fff3b0"), hex("#f5c542"), Shader.TileMode.CLAMP)
    paint.alpha = alpha(a)
    canvas.drawPath(disc, paint)
    paint.shader = null
  }

  private fun fill(canvas: Canvas, p: Path, color: Int, a: Double) {
    paint.shader = null
    paint.style = Paint.Style.FILL
    paint.color = color
    paint.alpha = alpha(a)
    canvas.drawPath(p, paint)
  }

  private fun drawBanner(canvas: Canvas, out: Double) {
    if (clock < BANNER_IN) return
    val b = look.banner
    val local = clock - BANNER_IN
    val pop = if (local < 0.35) 1.15 * sin(local / 0.35 * PI / 2)
    else 1 + 0.15 * max(0.0, 1 - (local - 0.35) / 0.25)
    val a = min(1.0, local / 0.25) * (1 - ramp(clock, BANNER_OUT, BANNER_OUT + 0.6)) * out
    if (a <= 0) return
    val bigSize = min(130.0, width * 0.96 / max(4, b.big.length)).toFloat()
    val smallSize = min(39.0, width * 0.072).toFloat()
    canvas.save()
    canvas.translate((width / 2).toFloat(), (height * 0.4).toFloat())
    val k = max(pop, 0.01).toFloat()
    canvas.scale(k, k)
    val glow = (b.glow and 0x00FFFFFF) or (alpha(Color.alpha(b.glow) / 255.0 * a) shl 24)
    text.typeface = weight(Typeface.create("sans-serif-medium", Typeface.NORMAL), 600)
    text.textSize = smallSize
    text.shader = null
    text.color = b.smallColor
    text.alpha = alpha(a)
    text.setShadowLayer(11f, 0f, 0f, glow)
    centred(canvas, b.small, -bigSize * 0.25f - smallSize)
    text.typeface = weight(Typeface.DEFAULT, 800)
    text.textSize = bigSize
    text.color = Color.WHITE
    text.alpha = alpha(a)
    val half = text.measureText(b.big) / 2
    text.shader = if (b.across) LinearGradient(-half, 0f, half, 0f, b.fill, null, Shader.TileMode.CLAMP)
    else LinearGradient(0f, -bigSize * 0.1f, 0f, bigSize * 0.75f, b.fill, null, Shader.TileMode.CLAMP)
    centred(canvas, b.big, bigSize * 0.32f)
    text.shader = null
    text.clearShadowLayer()
    canvas.restore()
  }

  /** Exact weights need Android 9; bold before that. */
  private fun weight(base: Typeface, w: Int): Typeface =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) Typeface.create(base, w, false)
    else Typeface.create(base, Typeface.BOLD)

  /** Draws one line centred on (0, y), like canvas `textBaseline = middle`. */
  private fun centred(canvas: Canvas, s: String, y: Float) {
    val fm = text.fontMetrics
    canvas.drawText(s, 0f, y - (fm.ascent + fm.descent) / 2, text)
  }
}
