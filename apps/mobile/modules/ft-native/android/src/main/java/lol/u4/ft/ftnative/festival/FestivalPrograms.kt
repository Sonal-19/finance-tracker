package lol.u4.ft.ftnative.festival

import android.graphics.Color
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.random.Random

/*
 * What each festival show schedules (FestivalKit.kt runs it): the same
 * programmes, timings and colours as the web's `festival-scene/programmes.ts`
 * and the iPhone's FestivalPrograms.swift. Positions are in dp. Every piece
 * is added at the start with a negative age.
 */

internal enum class Kind { STREAK, SPARK, CONFETTI, ROCKET, GLITTER, PUFF, STAR, DIYA, MOON, FOUNTAIN }

internal class Particle(
  val kind: Kind,
  var x: Double,
  var y: Double,
  var vx: Double = 0.0,
  var vy: Double = 0.0,
  /** Seconds lived; negative while waiting to start. */
  var age: Double = 0.0,
  val ttl: Double = 1.0,
  val size: Double = 2.0,
  val color: Int = Color.WHITE,
  var rot: Double = 0.0,
  val vr: Double = 0.0,
  /** Velocity kept per second (0..1); 1 = no drag. */
  val drag: Double = 1.0,
  val gravity: Double = 0.0,
  /** Rockets: the shell's colours (burst where they end, `big` its size);
   * fountains: the colours of the sparks they throw; stars: `big` = phase. */
  val colors: IntArray? = null,
  val big: Double = 1.0,
)

internal class Banner(
  val small: String,
  val big: String,
  val smallColor: Int,
  /** The big line's gradient: top to bottom, or left to right if `across`. */
  val fill: IntArray,
  val across: Boolean = false,
  val glow: Int,
)

internal class Look(
  /** A night sky dimmed over the app (top, bottom), or none. */
  val sky: IntArray?,
  val banner: Banner,
  val programme: (FestivalShow) -> Unit,
)

/** When the sky starts to clear; the last pieces fade by SHOW + 1. */
internal const val SHOW = 6.6
internal const val BANNER_IN = 1.1
internal const val BANNER_OUT = 5.6
internal const val TAU = PI * 2

internal fun hex(s: String) = Color.parseColor(s)
internal fun hex(s: String, alpha: Double) = (hex(s) and 0x00FFFFFF) or ((alpha * 255).roundToInt() shl 24)
internal fun rand(a: Double, b: Double) = a + Random.nextDouble() * (b - a)
internal fun <T> pick(list: List<T>) = list[Random.nextInt(list.size)]
internal fun pick(list: IntArray) = list[Random.nextInt(list.size)]
internal fun ramp(t: Double, a: Double, b: Double) = ((t - a) / (b - a)).coerceIn(0.0, 1.0)

private fun colors(vararg s: String) = s.map(::hex).toIntArray()
private val GOLD = colors("#fff3b0", "#ffd166", "#f4a259")
private val CONFETTI = colors("#ffd166", "#ff4d6d", "#4cc9f0", "#c77dff", "#80ed99", "#ff9f1c")
private val HOLI = colors("#ff2e93", "#ffd400", "#00c853", "#2979ff", "#aa00ff", "#ff6d00")

/** A rocket from below the bottom edge to a point in the sky. */
private fun rocket(s: FestivalShow, delay: Double, shells: List<IntArray>, big: Boolean = false) {
  val x = rand(s.width * 0.1, s.width * 0.9)
  val tx = x + rand(-0.08, 0.08) * s.width
  val ty = rand(s.height * 0.08, s.height * (if (big) 0.3 else 0.45))
  val y = s.height + 10
  val ttl = min(1.1, max(0.6, (y - ty) / 750))
  s.add(Particle(Kind.ROCKET, x, y, (tx - x) / ttl, (ty - y) / ttl, age = -delay, ttl = ttl, size = 2.2 * s.unit,
    color = hex("#fff1c1"), colors = pick(shells), big = if (big) 1.4 else 1.0))
}

/** Paper strips (or powder) fired up and inwards from a bottom corner. */
private fun cannon(s: FestivalShow, left: Boolean, count: Int, delay: Double, palette: IntArray, powder: Boolean = false) {
  val u = s.unit
  repeat(count) {
    val a = -PI / 2 + (if (left) 1 else -1) * rand(0.12, 0.6)
    val v = rand(520.0, 900.0) * u * min(1.3, s.height / 700) * (if (powder) 0.8 else 1.0)
    s.add(Particle(if (powder) Kind.SPARK else Kind.CONFETTI, if (left) -5.0 else s.width + 5, s.height + 5,
      cos(a) * v, sin(a) * v, age = -delay - rand(0.0, 0.15),
      ttl = if (powder) rand(1.4, 2.0) else rand(2.2, 3.0),
      size = (if (powder) rand(2.5, 4.5) else rand(6.0, 10.0)) * u, color = pick(palette),
      rot = rand(0.0, 6.3), vr = rand(-12.0, 12.0), drag = if (powder) 0.3 else 0.25,
      gravity = (if (powder) 380 else 420) * u))
  }
}

private fun newYear(year: Int): Look {
  val sh = listOf(
    colors("#ffd166", "#ff9f1c", "#ffffff"), colors("#ff4d6d", "#ffd6e0", "#ffd166"),
    colors("#4cc9f0", "#caf0f8", "#ffffff"), colors("#c77dff", "#ff4d6d", "#ffd166"),
    colors("#80ed99", "#4cc9f0", "#ffffff"),
  )
  return Look(
    intArrayOf(hex("#06081e", 0.9), hex("#200e3a", 0.78)),
    Banner("Happy New Year", year.toString(), hex("#fff7e0"), GOLD, glow = hex("#ffbe46", 0.75)),
  ) { s ->
    for (i in 0 until 16) rocket(s, 0.25 + i * 0.32 + rand(0.0, 0.12), sh, i % 4 == 3)
    for (i in 0 until 4) rocket(s, 4.9 + i * 0.08, sh, true)
    cannon(s, true, 55, 0.9, CONFETTI)
    cannon(s, false, 55, 0.95, CONFETTI)
    cannon(s, true, 35, 3.6, CONFETTI)
    cannon(s, false, 35, 3.65, CONFETTI)
  }
}

private val diwali = Look(
  intArrayOf(hex("#180802", 0.9), hex("#461606", 0.8)),
  Banner("Happy", "Diwali", hex("#fff1d6"), GOLD, glow = hex("#ff9628", 0.8)),
) { s ->
  val sh = listOf(
    colors("#ffb300", "#ff7a00", "#fff3c4"), colors("#e11d48", "#ffb300", "#ffffff"),
    colors("#d946ef", "#ff7a00", "#ffd166"), colors("#ffd166", "#ffffff", "#ff9f1c"),
  )
  val ground = s.height * 0.86
  // A row of diyas along the bottom, lit one after another.
  val n = (s.width / 64).roundToInt().coerceIn(5, 14)
  for (i in 0 until n)
    s.add(Particle(Kind.DIYA, (i + 0.5) * s.width / n, ground, age = -0.1 - i * 0.07, ttl = SHOW + 0.6,
      size = 12 * s.unit, rot = rand(0.0, 6.0)))
  // Flower pots (anar): fountains of sparks between them.
  val sparks = colors("#ffd166", "#fff3c4", "#ff9f1c", "#ffffff")
  for ((fx, at) in listOf(0.5 to 0.6, 0.22 to 1.2, 0.78 to 1.2, 0.36 to 3.8, 0.64 to 3.8))
    s.add(Particle(Kind.FOUNTAIN, s.width * fx, ground - 6 * s.unit, age = -at, ttl = 2.0, colors = sparks))
  for (i in 0 until 12) rocket(s, 0.4 + i * 0.4 + rand(0.0, 0.12), sh, i % 4 == 3)
  for (i in 0 until 3) rocket(s, 4.9 + i * 0.1, sh, true)
}

private val holi = Look(
  null,
  Banner("Happy", "Holi", hex("#ff2e93"), colors("#ff2e93", "#ff9f1c", "#ffd400", "#00c853", "#2979ff", "#aa00ff"),
    across = true, glow = hex("#ffffff", 0.95)),
) { s ->
  val u = s.unit
  // Clouds of gulal bursting all over the screen.
  for (i in 0 until 18) {
    val x = rand(s.width * 0.05, s.width * 0.95)
    val y = rand(s.height * 0.08, s.height * 0.92)
    val color = pick(HOLI)
    val delay = 0.15 + i * 0.3 + rand(0.0, 0.1)
    s.add(Particle(Kind.PUFF, x, y, age = -delay, ttl = rand(1.4, 1.9), size = rand(80.0, 140.0) * u, color = color))
    repeat(22) {
      val a = rand(0.0, TAU)
      val v = rand(150.0, 380.0) * u
      s.add(Particle(Kind.SPARK, x, y, cos(a) * v, sin(a) * v, age = -delay, ttl = rand(0.6, 1.1),
        size = rand(2.0, 4.0) * u, color = color, drag = 0.05, gravity = 220 * u))
    }
  }
  // Handfuls of powder thrown up from both corners.
  cannon(s, true, 60, 0.7, HOLI, true)
  cannon(s, false, 60, 0.75, HOLI, true)
  cannon(s, true, 45, 3.3, HOLI, true)
  cannon(s, false, 45, 3.35, HOLI, true)
}

private val eid = Look(
  intArrayOf(hex("#02101e", 0.9), hex("#062e2e", 0.8)),
  Banner("Eid", "Mubarak", hex("#fff6d5"), GOLD, glow = hex("#f5c542", 0.75)),
) { s ->
  val sh = listOf(
    colors("#d4a017", "#f5c542", "#fff6d5"), colors("#16a34a", "#f5c542", "#ffffff"),
    colors("#0f766e", "#d4a017", "#f5c542"),
  )
  s.add(Particle(Kind.MOON, s.width * 0.74, s.height * 0.16, age = -0.2, ttl = SHOW + 0.6, size = min(64.0, s.width * 0.15)))
  // Stars twinkling in and out across the sky.
  val stars = colors("#fff6d5", "#f5c542", "#ffffff")
  repeat(45) {
    s.add(Particle(Kind.STAR, rand(0.0, s.width), rand(s.height * 0.03, s.height * 0.62), age = -rand(0.0, SHOW - 1.5),
      ttl = rand(1.5, 3.5), size = rand(1.5, 4.0) * s.unit, color = pick(stars), rot = rand(0.0, PI), big = rand(0.0, 6.0)))
  }
  for (i in 0 until 9) rocket(s, 0.5 + i * 0.55 + rand(0.0, 0.12), sh, i % 3 == 2)
}

/** The show for a theme from `$/lib/utils/festivals`; New Year otherwise. */
internal fun lookFor(theme: String, year: Int): Look = when (theme) {
  "diwali" -> diwali
  "holi" -> holi
  "eid" -> eid
  else -> newYear(year)
}
