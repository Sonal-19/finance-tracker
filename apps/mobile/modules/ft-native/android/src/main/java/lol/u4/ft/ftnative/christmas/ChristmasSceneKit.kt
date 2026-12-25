package lol.u4.ft.ftnative.christmas

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.os.Build
import android.provider.Settings
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tan
import kotlin.random.Random
import lol.u4.ft.ftnative.sounds.SceneTune

/**
 * Christmas scene (System Config → Christmas Scene): two 3D Christmas
 * trees rise from the bottom corners of Home, one on each side, wrapped
 * gifts pop up between them, everything idles for a few seconds (the trees
 * turn and rock, the fairy lights twinkle, snow crystals fall and Santa
 * flies across in his sleigh to wave: SantaKit.kt), then it all
 * sinks back down out of sight. A small real-time 3D
 * renderer on a hardware View over the activity's decor view (so over the
 * tab bar too): meshes are turned, lit (key + rim light, specular on the
 * gold and the wrapping) and put in perspective every frame, sorted far to
 * near and drawn with Canvas.drawVertices; ornaments, fairy lights, beads
 * and snow are shaded sphere sprites sorted in with the triangles. Only the
 * gifts Santa drops take touches; it removes itself when the scene is over.
 *
 * Same timeline as the iPhone's ChristmasSceneKit.swift and the website's
 * components/christmas-scene/scene.ts. Android 10+ (drawVertices on the
 * GPU); earlier phones skip it.
 */
object ChristmasSceneKit {
  private var view: TreeView? = null

  fun play(activity: Activity, force: Boolean) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return
    if (!force && reduceMotion(activity)) return
    if (view != null) return
    val decor = activity.window?.decorView as? ViewGroup ?: return
    val v = TreeView(activity)
    v.onDone = { remove(v) }
    decor.addView(v, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
    v.bringToFront()
    v.alpha = 0f
    v.animate().alpha(1f).setDuration(500).withLayer().start()
    view = v
    SceneTune.play(activity, "christmas")
  }

  fun stop() {
    val v = view ?: return
    SceneTune.stop()
    v.onDone = null
    v.animate().alpha(0f).setDuration(450).withLayer().withEndAction { remove(v) }.start()
  }

  private fun remove(v: TreeView) {
    v.halt()
    if (view === v) SceneTune.stop()
    (v.parent as? ViewGroup)?.removeView(v)
    if (view === v) view = null
  }

  private fun reduceMotion(ctx: Context): Boolean =
    Settings.Global.getFloat(ctx.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
}

// MARK: - Geometry

private class Mesh(
  val pos: FloatArray,
  val nrm: FloatArray,
  val col: IntArray,
  val spec: FloatArray,
  val tri: ShortArray,
  val face: FloatArray,
) {
  val vertices get() = pos.size / 3
  val triangles get() = tri.size / 3
}

private class Sprite(
  val x: Float, val y: Float, val z: Float,
  val r: Float,
  val bitmap: Int,
  val twinkle: Float = -1f,
)

private class Model(
  val mesh: Mesh,
  val sprites: Array<Sprite>,
  val tree: Boolean,
  val baseScale: Float,
  val twoSided: Boolean = false,
)

private class Xf(val m: FloatArray = floatArrayOf(1f, 0f, 0f, 0f, 0f, 1f, 0f, 0f, 0f, 0f, 1f, 0f)) {
  fun then(o: Xf): Xf { // o ∘ this
    val r = FloatArray(12)
    for (i in 0..2) {
      for (j in 0..3) {
        var s = if (j == 3) o.m[i * 4 + 3] else 0f
        for (k in 0..2) s += o.m[i * 4 + k] * m[k * 4 + j]
        r[i * 4 + j] = s
      }
    }
    return Xf(r)
  }

  companion object {
    fun move(x: Float, y: Float, z: Float) = Xf(floatArrayOf(1f, 0f, 0f, x, 0f, 1f, 0f, y, 0f, 0f, 1f, z))
    fun scale(x: Float, y: Float, z: Float) = Xf(floatArrayOf(x, 0f, 0f, 0f, 0f, y, 0f, 0f, 0f, 0f, z, 0f))
    fun rx(a: Float): Xf { val c = cos(a); val s = sin(a); return Xf(floatArrayOf(1f, 0f, 0f, 0f, 0f, c, -s, 0f, 0f, s, c, 0f)) }
    fun ry(a: Float): Xf { val c = cos(a); val s = sin(a); return Xf(floatArrayOf(c, 0f, s, 0f, 0f, 1f, 0f, 0f, -s, 0f, c, 0f)) }
    fun rz(a: Float): Xf { val c = cos(a); val s = sin(a); return Xf(floatArrayOf(c, -s, 0f, 0f, s, c, 0f, 0f, 0f, 0f, 1f, 0f)) }
  }
}

private class Builder {
  private val pos = ArrayList<Float>()
  private val nrm = ArrayList<Float>()
  private val col = ArrayList<Int>()
  private val spec = ArrayList<Float>()
  private val tri = ArrayList<Int>()
  val sprites = ArrayList<Sprite>()
  var xf = Xf()
  val count get() = col.size

  fun vertex(x: Float, y: Float, z: Float, nx: Float, ny: Float, nz: Float, c: Int, s: Float): Int {
    val m = xf.m
    pos += m[0] * x + m[1] * y + m[2] * z + m[3]
    pos += m[4] * x + m[5] * y + m[6] * z + m[7]
    pos += m[8] * x + m[9] * y + m[10] * z + m[11]
    var ax = m[0] * nx + m[1] * ny + m[2] * nz
    var ay = m[4] * nx + m[5] * ny + m[6] * nz
    var az = m[8] * nx + m[9] * ny + m[10] * nz
    val l = sqrt(ax * ax + ay * ay + az * az).coerceAtLeast(1e-6f)
    ax /= l; ay /= l; az /= l
    nrm += ax; nrm += ay; nrm += az
    col += c
    spec += s
    return col.size - 1
  }

  fun tri(a: Int, b: Int, c: Int) { tri += a; tri += b; tri += c }

  fun sprite(x: Float, y: Float, z: Float, r: Float, bitmap: Int, twinkle: Float = -1f) {
    val m = xf.m
    sprites += Sprite(
      m[0] * x + m[1] * y + m[2] * z + m[3],
      m[4] * x + m[5] * y + m[6] * z + m[7],
      m[8] * x + m[9] * y + m[10] * z + m[11],
      r, bitmap, twinkle,
    )
  }

  fun build(): Mesh {
    val p = pos.toFloatArray()
    val n = nrm.toFloatArray()
    val t = ShortArray(tri.size) { tri[it].toShort() }
    val f = FloatArray(tri.size)
    for (i in 0 until tri.size / 3) {
      val a = tri[i * 3] * 3; val b = tri[i * 3 + 1] * 3; val c = tri[i * 3 + 2] * 3
      val ux = p[b] - p[a]; val uy = p[b + 1] - p[a + 1]; val uz = p[b + 2] - p[a + 2]
      val vx = p[c] - p[a]; val vy = p[c + 1] - p[a + 1]; val vz = p[c + 2] - p[a + 2]
      var fx = uy * vz - uz * vy
      var fy = uz * vx - ux * vz
      var fz = ux * vy - uy * vx
      val sx = n[a] + n[b] + n[c]; val sy = n[a + 1] + n[b + 1] + n[c + 1]; val sz = n[a + 2] + n[b + 2] + n[c + 2]
      if (fx * sx + fy * sy + fz * sz < 0) { fx = -fx; fy = -fy; fz = -fz }
      val l = sqrt(fx * fx + fy * fy + fz * fz).coerceAtLeast(1e-9f)
      f[i * 3] = fx / l; f[i * 3 + 1] = fy / l; f[i * 3 + 2] = fz / l
    }
    return Mesh(p, n, col.toIntArray(), spec.toFloatArray(), t, f)
  }
}

private fun hex(s: Long) = (0xff000000 or s).toInt()

private fun Builder.lathe(profile: List<Pair<Float, Float>>, color: (Int) -> Int, s: Float, segs: Int, ruffle: Boolean = false) {
  val rows = ArrayList<Int>()
  for ((j, p) in profile.withIndex()) {
    val prev = profile[max(j - 1, 0)]
    val next = profile[min(j + 1, profile.size - 1)]
    var dr = next.first - prev.first
    var dy = next.second - prev.second
    if (dr == 0f && dy == 0f) { dr = 1f }
    val c = color(j)
    rows += vertexRing(p.first, p.second, dr, dy, c, s, segs, ruffle)
  }
  for (j in 0 until profile.size - 1) {
    val a0 = rows[j]; val b0 = rows[j + 1]
    for (k in 0 until segs) {
      tri(a0 + k, b0 + k, a0 + k + 1)
      tri(a0 + k + 1, b0 + k, b0 + k + 1)
    }
  }
}

private fun Builder.vertexRing(r: Float, y: Float, dr: Float, dy: Float, c: Int, s: Float, segs: Int, ruffle: Boolean): Int {
  var first = -1
  for (k in 0..segs) {
    val a = k.toFloat() / segs * 2f * PI.toFloat()
    val rr = if (ruffle) r * (1f + sin(a * 9f) * 0.045f) else r
    val nx = dy * cos(a); val nz = dy * sin(a); val ny = -dr
    val l = sqrt(nx * nx + ny * ny + nz * nz).coerceAtLeast(1e-6f)
    val v = vertex(cos(a) * rr, y, sin(a) * rr, nx / l, ny / l, nz / l, c, s)
    if (first < 0) first = v
  }
  return first
}

private fun Builder.box(w: Float, h: Float, d: Float, c: Int, s: Float, top: Int = c) {
  val x = w / 2; val y = h / 2; val z = d / 2
  val faces = arrayOf(
    floatArrayOf(1f, 0f, 0f), floatArrayOf(-1f, 0f, 0f),
    floatArrayOf(0f, 1f, 0f), floatArrayOf(0f, -1f, 0f),
    floatArrayOf(0f, 0f, 1f), floatArrayOf(0f, 0f, -1f),
  )
  for (n in faces) {
    val fc = if (n[1] > 0f) top else c
    if (fc == 0) continue
    val u = if (n[0] != 0f) floatArrayOf(0f, 1f, 0f) else floatArrayOf(1f, 0f, 0f)
    val v = floatArrayOf(n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0])
    val idx = IntArray(4)
    var i = 0
    for ((su, sv) in listOf(-1f to -1f, 1f to -1f, 1f to 1f, -1f to 1f)) {
      val px = (n[0] + u[0] * su + v[0] * sv) * x
      val py = (n[1] + u[1] * su + v[1] * sv) * y
      val pz = (n[2] + u[2] * su + v[2] * sv) * z
      idx[i++] = vertex(px, py, pz, n[0], n[1], n[2], fc, s)
    }
    tri(idx[0], idx[1], idx[2]); tri(idx[0], idx[2], idx[3])
  }
}

private fun Builder.torus(big: Float, small: Float, segU: Int, segV: Int, c: Int, s: Float) {
  val start = count
  for (i in 0..segU) {
    val u = i.toFloat() / segU * 2f * PI.toFloat()
    for (j in 0..segV) {
      val v = j.toFloat() / segV * 2f * PI.toFloat()
      val nx = cos(v) * cos(u); val ny = sin(v); val nz = cos(v) * sin(u)
      vertex((big + small * cos(v)) * cos(u), small * sin(v), (big + small * cos(v)) * sin(u), nx, ny, nz, c, s)
    }
  }
  val row = segV + 1
  for (i in 0 until segU) for (j in 0 until segV) {
    val a = start + i * row + j; val b = start + (i + 1) * row + j
    tri(a, b, a + 1); tri(a + 1, b, b + 1)
  }
}

private fun Builder.star(outer: Float, inner: Float, depth: Float, c: Int, s: Float) {
  val pts = Array(10) { i ->
    val r = if (i % 2 == 0) outer else inner
    val a = i / 10f * 2f * PI.toFloat() + PI.toFloat() / 2f
    floatArrayOf(cos(a) * r, sin(a) * r)
  }
  val hz = depth / 2
  for (side in listOf(1f, -1f)) {
    val centre = vertex(0f, 0f, hz * side * 1.8f, 0f, 0f, side, c, s)
    val ring = IntArray(10) { vertex(pts[it][0], pts[it][1], hz * side, pts[it][0] * 0.4f, pts[it][1] * 0.4f, side, c, s) }
    for (i in 0 until 10) tri(centre, ring[i], ring[(i + 1) % 10])
  }
  for (i in 0 until 10) {
    val p = pts[i]; val q = pts[(i + 1) % 10]
    var nx = q[1] - p[1]; var ny = -(q[0] - p[0])
    val l = sqrt(nx * nx + ny * ny); nx /= l; ny /= l
    if (nx * (p[0] + q[0]) + ny * (p[1] + q[1]) < 0) { nx = -nx; ny = -ny }
    val a = vertex(p[0], p[1], hz, nx, ny, 0f, c, s)
    val b = vertex(q[0], q[1], hz, nx, ny, 0f, c, s)
    val cc = vertex(q[0], q[1], -hz, nx, ny, 0f, c, s)
    val d = vertex(p[0], p[1], -hz, nx, ny, 0f, c, s)
    tri(a, b, cc); tri(a, cc, d)
  }
}


// MARK: - Models

private const val GOLD = 0xf6c344L
private val ORNAMENTS = longArrayOf(0xd62839, 0xf6c344, 0x2b59c3, 0xe5e5e5, 0xb5179e)
private val LIGHTS = longArrayOf(0xfff1a8, 0xff8a65, 0x8fd3ff)
private const val BMP_BEAD = 8
private const val BMP_SNOW = 9

private fun rnd(a: Float, b: Float) = a + Random.nextFloat() * (b - a)

private val RADII = floatArrayOf(1.55f, 1.2f, 0.85f)
private val HEIGHTS = floatArrayOf(1.7f, 1.5f, 1.3f)
private val BASES = floatArrayOf(0.2f, 1.25f, 2.2f)

private fun makeTree(snowy: Boolean): Model {
  val b = Builder()
  b.xf = Xf.move(0f, -1.6f, 0f) // centred on its middle
  val needles = hex(0x1f7a3a)
  val needlesDark = hex(0x165c2c)
  b.lathe(listOf(0f to -0.35f, 0.25f to -0.35f, 0.25f to -0.35f, 0.25f to 0.25f, 0.25f to 0.25f, 0f to 0.25f), { hex(0x6b4226) }, 0.05f, 10)
  b.lathe(
    listOf(0f to -0.72f, 0.42f to -0.72f, 0.42f to -0.72f, 0.53f to -0.26f, 0.53f to -0.26f, 0.6f to -0.2f, 0.6f to -0.12f, 0.5f to -0.12f, 0f to -0.12f),
    { if (it >= 4) hex(GOLD) else hex(0xb71c1c) },
    0.6f, 16,
  )
  for (t in 0..2) {
    val r = RADII[t]; val h = HEIGHTS[t]; val y0 = BASES[t]
    val prof = ArrayList<Pair<Float, Float>>()
    prof += 0.001f to y0 - h * 0.04f
    prof += r * 0.92f to y0 - h * 0.05f
    for (i in 0..7) {
      val f = i / 7f
      prof += max(r * (1f - f).pow(1.25f), 0.001f) to y0 + f * h
    }
    b.lathe(prof, { if (t == 1) needlesDark else needles }, 0.08f, 18, ruffle = true)
  }
  fun surface(t: Int, along: Float, angle: Float, out: Float): FloatArray {
    val r = RADII[t] * (1f - along).pow(1.25f) * out
    return floatArrayOf(cos(angle) * r, BASES[t] + along * HEIGHTS[t], sin(angle) * r)
  }
  for (t in 0..2) {
    val n = intArrayOf(9, 7, 5)[t]
    for (i in 0 until n) {
      val p = surface(t, rnd(0.08f, 0.32f), i.toFloat() / n * 2f * PI.toFloat() + rnd(-0.2f, 0.2f), 1.06f)
      b.sprite(p[0], p[1], p[2], 0.14f, Random.nextInt(ORNAMENTS.size))
    }
    val lights = intArrayOf(12, 9, 7)[t]
    for (i in 0 until lights) {
      val p = surface(t, rnd(0.35f, 0.75f), i.toFloat() / lights * 2f * PI.toFloat() + rnd(-0.15f, 0.15f), 1.05f)
      b.sprite(p[0], p[1], p[2], 0.11f, 5 + i % LIGHTS.size, rnd(0f, 6.28f))
    }
    if (snowy) {
      for (i in 0 until 5) {
        val p = surface(t, rnd(0.02f, 0.1f), rnd(0f, 6.28f), 0.97f)
        b.sprite(p[0], p[1], p[2], 0.17f, BMP_SNOW)
      }
    }
  }
  for (i in 0 until 46) {
    val t = i / 45f
    val y = 3.55f - t * 3.3f
    val r = 0.28f + t * 1.28f
    val a = t * PI.toFloat() * 2f * 3.2f
    b.sprite(cos(a) * r, y, sin(a) * r, 0.065f, BMP_BEAD)
  }
  b.xf = Xf.move(0f, 3.72f, 0f).then(Xf.move(0f, -1.6f, 0f))
  b.star(0.42f, 0.18f, 0.14f, hex(GOLD), 0.9f)
  return Model(b.build(), b.sprites.toTypedArray(), true, 1f)
}

private val GIFTS = arrayOf(
  longArrayOf(0xc62828, 0xf6c344), longArrayOf(0x1b7f3b, 0xf3f3f3), longArrayOf(0x1f4fbf, 0xf6c344),
  longArrayOf(0xf6c344, 0xc62828), longArrayOf(0x7b2cbf, 0xf3f3f3), longArrayOf(0xf3f3f3, 0xd62839),
  longArrayOf(0xe85d04, 0x1b7f3b),
)

private fun Builder.bow(topY: Float, ribbon: Int, rs: Float) {
  for (side in listOf(-1f, 1f)) {
    xf = Xf.scale(1f, 1f, 1.15f).then(Xf.rx(PI.toFloat() / 2)).then(Xf.rz(side * 0.55f)).then(Xf.move(side * 0.22f, topY + 0.16f, 0f))
    torus(0.26f, 0.075f, 12, 6, ribbon, rs)
    xf = Xf.rz(side * 0.6f).then(Xf.rx(-1.2f)).then(Xf.move(side * 0.16f, topY + 0.02f, 0.18f))
    box(0.16f, 0.5f, 0.03f, ribbon, rs)
  }
  xf = Xf.ry(PI.toFloat() / 4).then(Xf.move(0f, topY + 0.08f, 0f))
  box(0.26f, 0.22f, 0.26f, ribbon, rs)
}

private fun makeGift(boxColor: Long, ribbonColor: Long, tall: Boolean): Model {
  val b = Builder()
  val wrap = hex(boxColor)
  val ribbon = hex(ribbonColor)
  val rs = if (ribbonColor == GOLD) 0.9f else 0.4f
  val w = if (tall) 1.2f else 1.6f
  val h = if (tall) 1.7f else 1.2f
  b.box(w, h, w, wrap, 0.4f)
  b.xf = Xf.move(0f, h / 2, 0f)
  b.box(w + 0.12f, 0.26f, w + 0.12f, wrap, 0.45f)
  b.xf = Xf.move(0f, 0.04f, 0f)
  b.box(0.24f, h + 0.32f, w + 0.14f, ribbon, rs)
  b.box(w + 0.14f, h + 0.32f, 0.24f, ribbon, rs)
  b.bow(h / 2 + 0.2f, ribbon, rs)
  return Model(b.build(), arrayOf(), false, 0.85f)
}

private fun makeOpenGift(boxColor: Long, ribbonColor: Long, tall: Boolean): Pair<Model, Model> {
  val wrap = hex(boxColor)
  val ribbon = hex(ribbonColor)
  val rs = if (ribbonColor == GOLD) 0.9f else 0.4f
  val w = if (tall) 1.2f else 1.6f
  val h = if (tall) 1.7f else 1.2f
  val b = Builder()
  b.box(w, h, w, wrap, 0.4f, top = hex(0xffe08a))
  b.xf = Xf.move(0f, -0.06f, 0f)
  b.box(0.24f, h + 0.12f, w + 0.14f, ribbon, rs, top = 0)
  b.box(w + 0.14f, h + 0.12f, 0.24f, ribbon, rs, top = 0)

  val l = Builder()
  l.box(w + 0.12f, 0.26f, w + 0.12f, wrap, 0.45f)
  l.xf = Xf.move(0f, 0.03f, 0f)
  l.box(0.24f, 0.34f, w + 0.14f, ribbon, rs)
  l.box(w + 0.14f, 0.34f, 0.24f, ribbon, rs)
  l.bow(0.2f, ribbon, rs)
  return Model(b.build(), arrayOf(), false, 0.85f) to Model(l.build(), arrayOf(), false, 0.85f)
}

private fun Builder.ball(x: Float, y: Float, z: Float, rx: Float, ry: Float, rz: Float, c: Int, s: Float, turn: Float = 0f) {
  xf = Xf.rz(turn).then(Xf.move(x, y, z))
  val start = count
  val segs = 14; val rings = 8
  for (i in 0..rings) {
    val th = i.toFloat() / rings * PI.toFloat()
    for (j in 0..segs) {
      val ph = j.toFloat() / segs * 2f * PI.toFloat()
      val nx = sin(th) * cos(ph); val ny = cos(th); val nz = sin(th) * sin(ph)
      vertex(nx * rx, ny * ry, nz * rz, nx / rx, ny / ry, nz / rz, c, s)
    }
  }
  for (i in 0 until rings) for (j in 0 until segs) {
    val a = start + i * (segs + 1) + j; val d = a + segs + 1
    tri(a, a + 1, d + 1); tri(a, d + 1, d)
  }
  xf = Xf()
}

private fun makeParachute(): Model {
  val b = Builder()
  val panels = 8
  val r = 1.7f
  val top = 2.2f
  val edge = PI.toFloat() * 0.42f
  val nu = 3; val nv = 5
  for (i in 0 until panels) {
    val c = hex(if (i % 2 == 0) 0xd62839 else 0xffffff)
    val a0 = i.toFloat() / panels * 2f * PI.toFloat()
    val start = b.count
    for (v in 0..nv) for (u in 0..nu) {
      val th = v.toFloat() / nv * edge
      val a = a0 + u.toFloat() / nu * 2f * PI.toFloat() / panels
      val nx = sin(th) * cos(a); val ny = cos(th); val nz = sin(th) * sin(a)
      b.vertex(nx * r, top + ny * r, nz * r, nx, ny, nz, c, 0.1f)
    }
    for (v in 0 until nv) for (u in 0 until nu) {
      val p = start + v * (nu + 1) + u; val q = p + nu + 1
      b.tri(p, p + 1, q); b.tri(p + 1, q + 1, q)
    }
    val dx = cos(a0) * r * sin(edge); val dz = sin(a0) * r * sin(edge)
    val dy = top + r * cos(edge) - 1.1f
    val l = sqrt(dx * dx + dy * dy + dz * dz)
    b.xf = Xf.rz(acos(dy / l)).then(Xf.ry(atan2(dz, -dx))).then(Xf.move(dx / 2f, 1.1f + dy / 2f, dz / 2f))
    b.box(0.04f, l, 0.04f, hex(0xc9a66b), 0f)
    b.xf = Xf()
  }
  return Model(b.build(), arrayOf(), false, 1f, twoSided = true)
}

private fun makeSurprises(): List<Model> {
  fun model(make: Builder.() -> Unit): Model {
    val b = Builder()
    b.make()
    return Model(b.build(), b.sprites.toTypedArray(), false, 1f)
  }
  val red = hex(0xd62839)
  val gold = hex(GOLD)
  val star = model { star(0.71f, 0.31f, 0.24f, gold, 0.9f) }
  val cane = model {
    for (i in 0 until 46) {
      val d = i / 45f * 2f
      val bend = 0.3f * PI.toFloat()
      val x: Float; val y: Float
      if (d < 0.9f) {
        x = 0f; y = d - 0.9f
      } else if (d < 0.9f + bend) {
        val a = (d - 0.9f) / 0.3f
        x = cos(a) * 0.3f - 0.3f; y = sin(a) * 0.3f
      } else {
        x = -0.6f; y = -(d - 0.9f - bend)
      }
      sprite(x + 0.25f, y + 0.25f, 0f, 0.12f, if ((i / 4) % 2 == 0) 0 else 3)
    }
  }
  val man = model {
    val c = hex(0xa8602c)
    ball(0f, 0.5f, 0f, 0.36f, 0.36f, 0.13f, c, 0.05f)
    ball(0f, -0.08f, 0f, 0.33f, 0.42f, 0.13f, c, 0.05f)
    ball(-0.38f, 0.06f, 0f, 0.32f, 0.13f, 0.11f, c, 0.05f, 0.35f)
    ball(0.38f, 0.06f, 0f, 0.32f, 0.13f, 0.11f, c, 0.05f, -0.35f)
    ball(-0.2f, -0.58f, 0f, 0.15f, 0.34f, 0.11f, c, 0.05f, -0.2f)
    ball(0.2f, -0.58f, 0f, 0.15f, 0.34f, 0.11f, c, 0.05f, 0.2f)
    for (side in listOf(-1f, 1f)) {
      sprite(-0.13f, 0.57f, side * 0.14f, 0.055f, 3)
      sprite(0.13f, 0.57f, side * 0.14f, 0.055f, 3)
      for (k in -2..2) sprite(k * 0.055f, 0.37f + abs(k) * 0.015f, side * 0.14f, 0.035f, 3)
      sprite(0f, 0.08f, side * 0.15f, 0.065f, 0)
      sprite(0f, -0.14f, side * 0.15f, 0.065f, 0)
    }
  }
  val bell = model {
    lathe(
      listOf(
        0.001f to -0.36f, 0.58f to -0.46f, 0.62f to -0.42f, 0.44f to -0.22f,
        0.37f to 0.05f, 0.32f to 0.36f, 0.2f to 0.52f, 0.001f to 0.55f,
      ),
      { gold }, 0.9f, 20,
    )
    ball(0f, -0.5f, 0f, 0.14f, 0.14f, 0.14f, gold, 0.9f)
    ball(-0.2f, 0.64f, 0f, 0.24f, 0.13f, 0.1f, red, 0.4f, -0.35f)
    ball(0.2f, 0.64f, 0f, 0.24f, 0.13f, 0.1f, red, 0.4f, 0.35f)
    ball(0f, 0.6f, 0.03f, 0.1f, 0.1f, 0.12f, red, 0.4f)
  }
  val bauble = model {
    ball(0f, 0f, 0f, 0.56f, 0.56f, 0.56f, hex(0x2b59c3), 0.7f)
    torus(0.57f, 0.05f, 24, 6, gold, 0.9f)
    lathe(listOf(0.14f to 0.52f, 0.14f to 0.68f, 0.14f to 0.68f, 0.001f to 0.68f), { gold }, 0.9f, 12)
  }
  return listOf(star, cane, man, bell, bauble)
}

// MARK: - The view

private class Opening(val kind: Int, val surprise: Int) {
  var openedAt = -1f
  val toss = if (Random.nextBoolean()) 1f else -1f
  val open get() = openedAt >= 0f
}

private class Drop(
  val gift: Opening,
  val at: Float,
  val index: Int,
  val scale: Float,
  val held: Float, val hang: Float,
  val from: FloatArray, val to: FloatArray,
  val push: Float,
  val hideY: Float,
  val yaw: Float,
) {
  var visible = false
  val pos = FloatArray(3)
  var turn = 0f
  var tilt = 0f
  var size = 0f
  var chute: Xf? = null
}

private class Bit {
  var x = 0f; var y = 0f; var z = 0f
  var vx = 0f; var vy = 0f; var vz = 0f
  var spin = 0f
  var life = 0f
  var size = 0f
}

private class Actor(
  val model: Model,
  val gift: Opening?,
  val side: Float,
  val index: Int,
  val x: Float, val z: Float,
  val restY: Float, val hideY: Float,
  val inAt: Float, val inFor: Float,
  val outAt: Float, val outFor: Float,
  val scale: Float,
  val yaw: Float,
  val tx: Float, val ty: Float, val tz: Float,
) {
  var y = hideY
  var rx = 0f
  var ry = 0f
  var rz = 0f
  var visible = false
}

@SuppressLint("ViewConstructor")
private class TreeView(ctx: Context) : View(ctx) {
  var onDone: (() -> Unit)? = null
  private val small = ctx.resources.displayMetrics.let { it.widthPixels / it.density } < 640
  private val camZ = if (small) 40f else 34f
  private val tanHalf = tan(35.0 / 2 * PI / 180).toFloat()
  private val models: List<Model> = listOf(makeTree(true), makeTree(false)) +
    GIFTS.mapIndexed { i, c -> makeGift(c[0], c[1], i % 3 == 2) }
  private val openGifts = GIFTS.mapIndexed { i, c -> makeOpenGift(c[0], c[1], i % 3 == 2) }
  private val surprises = makeSurprises()
  private val parachute = makeParachute()
  private val allModels = models + openGifts.flatMap { listOf(it.first, it.second) } + surprises + parachute
  private val bitmaps: Array<Bitmap> = Array(10) { i ->
    when {
      i < 5 -> sphereBitmap(ORNAMENTS[i], glossy = true)
      i < 8 -> glowBitmap(LIGHTS[i - 5])
      i == BMP_BEAD -> sphereBitmap(GOLD, glossy = true)
      else -> flakeBitmap()
    }
  }
  private val actors = ArrayList<Actor>()
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
  private val spritePaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
  private val bitPaint = Paint(Paint.ANTI_ALIAS_FLAG)
  private val rect = RectF()

  private val maxV = allModels.maxOf { it.mesh.vertices }
  private val maxT = allModels.maxOf { it.mesh.triangles }
  private val maxS = allModels.maxOf { it.sprites.size }
  private val screen = FloatArray(maxV * 2)
  private val depth = FloatArray(maxV)
  private val colors = IntArray(maxV * 2)
  private val sx = FloatArray(maxS)
  private val sy = FloatArray(maxS)
  private val sr = FloatArray(maxS)
  private val order = LongArray(maxT + maxS)
  private val batch = ShortArray(maxT * 3)

  private val snowN = 230
  private val snow = FloatArray(snowN * 6) // x, y, z, speed, size, spin phase
  private val santa = SantaTeam()

  private val giftOrder = GIFTS.indices.shuffled()
  private val dropTimes = if (small) DROP_AT_NARROW else DROP_AT
  private val rowGifts = List(6) { Opening(giftOrder[it % giftOrder.size], (it + dropTimes.size) % surprises.size) }
  private val dropGifts = List(dropTimes.size) { Opening(giftOrder[it % giftOrder.size], it % surprises.size) }
  private val drops = ArrayList<Drop>()
  private var dropsOut = DROPS_OUT
  private val bits = Array(160) { Bit() }
  private var nextBit = 0
  private var now = 0f
  private var holding = false

  private var line: String? = null
  private var hintAlpha = 0f
  private val dp = ctx.resources.displayMetrics.density
  private val hintText = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.WHITE
    textSize = 15f * dp
    typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
    textAlign = Paint.Align.CENTER
  }
  private val hintBox = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = hex(0xb71c1c) }

  private var started = 0L
  private var last = 0L
  private var running = true
  private var halfH = 10f
  private var halfW = 10f
  private var focal = 1f

  init {
    isClickable = false
    isFocusable = false
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
    elevation = 9_000f
    postInvalidateOnAnimation()
  }

  fun halt() { running = false }

  override fun dispatchTouchEvent(event: MotionEvent?): Boolean {
    when (event?.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        holding = running && onDone != null && openAt(event.x, event.y)
        return holding
      }
      MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
        val was = holding
        holding = false
        return was
      }
      else -> return holding
    }
  }

  private fun openAt(px: Float, py: Float): Boolean {
    fun on(x: Float, y: Float, z: Float, size: Float): Boolean {
      val k = focal / (camZ - z)
      val half = max(26f * dp, size * k * 1.15f)
      return abs(width / 2f + x * k - px) <= half && abs(height / 2f - y * k - py) <= half
    }
    for (d in drops.asReversed()) {
      if (d.gift.open || !d.visible || now < d.at + 0.4f || now >= dropsOut) continue
      if (on(d.pos[0], d.pos[1], d.pos[2], d.size)) {
        open(d.gift, d.pos[0], d.pos[1], d.pos[2], d.size)
        return true
      }
    }
    for (a in actors) {
      val g = a.gift ?: continue
      if (g.open || now < a.inAt + a.inFor / 2f || now >= a.outAt) continue
      if (on(a.x, a.y, a.z, a.scale)) {
        open(g, a.x, a.y, a.z, a.scale)
        return true
      }
    }
    return false
  }

  private fun open(gift: Opening, x: Float, y: Float, z: Float, size: Float) {
    gift.openedAt = now
    performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
    if (dropGifts.all { it.open }) dropsOut = min(DROPS_OUT, max(OUT, now + OPEN_FOR))
    for (i in 0 until 40) {
      val b = bits[nextBit++ % bits.size]
      val a = rnd(0f, 2f * PI.toFloat())
      val out = rnd(0.5f, 4.2f)
      b.x = x; b.y = y + size; b.z = z
      b.vx = cos(a) * out; b.vy = rnd(5f, 11f); b.vz = sin(a) * out * 0.6f
      b.spin = rnd(-9f, 9f)
      b.life = rnd(1.2f, 1.9f)
      b.size = size * rnd(1f, 1.8f)
    }
  }

  override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
    halfH = tanHalf * camZ
    halfW = halfH * w / max(h, 1)
    focal = (h / 2f) / tanHalf
    for (i in 0 until snowN) {
      val z = rnd(-14f, 12f)
      val k = (camZ - z) / camZ
      snow[i * 6] = rnd(-halfW * 1.2f, halfW * 1.2f) * k
      snow[i * 6 + 1] = rnd(-halfH, halfH * 1.3f) * k
      snow[i * 6 + 2] = z
      snow[i * 6 + 3] = rnd(1.4f, 3f)
      snow[i * 6 + 4] = if (z > 6f) rnd(0.22f, 0.32f) else rnd(0.1f, 0.2f)
      snow[i * 6 + 5] = rnd(0f, 360f)
    }
    layOut()
  }

  private fun layOut() {
    actors.clear()
    fun at(z: Float) = (camZ - z) / camZ
    val th = halfH * at(0f); val tw = halfW * at(0f)
    val ts = min(th * 2f * 0.38f / TREE_H, tw * 1.05f / TREE_HALF_W)
    for (i in 0..1) {
      val side = if (i == 0) -1f else 1f
      val restY = -th + TREE_BOTTOM * ts * 0.94f
      actors += Actor(
        models[i], null, side, i, side * (tw - TREE_HALF_W * ts * 0.62f), 0f,
        restY, restY - TREE_H * ts - 2f,
        TREE_IN[i], TREE_IN_FOR, OUT + 0.35f + i * 0.15f, 0.95f,
        ts, side * 0.35f, 0f, 0f, 0f,
      )
    }
    val gz = 3f
    val gh = halfH * at(gz); val gw = halfW * at(gz)
    val n = if (gw > 12f) 6 else 4
    for (i in 0 until n) {
      val g = rowGifts[i].kind
      val model = models[2 + g]
      val gs = ts * rnd(0.5f, 0.62f)
      val bottom = giftBottom(g)
      val restY = -gh + bottom * gs
      val span = gw * 0.66f
      actors += Actor(
        model, rowGifts[i], 0f, i, -span + 2f * span * i / (n - 1) + rnd(-0.25f, 0.25f), gz,
        restY, restY - 2.5f * gs - 2f,
        GIFT_IN + abs(i - (n - 1) / 2f) * GIFT_STEP * 1.6f, GIFT_IN_FOR,
        OUT + i * 0.06f, 0.55f,
        gs * model.baseScale, rnd(-0.7f, 0.7f),
        rnd(-2.2f, 2.2f), rnd(-2f, 2f), rnd(-1.6f, 1.6f),
      )
    }

    drops.clear()
    val dh = halfH * at(DROP_Z); val dw = halfW * at(DROP_Z)
    val sh = halfH * at(SANTA_Z); val sw = halfW * at(SANTA_Z)
    val ss = SantaTeam.scale(sw, sh)
    val ds = ts * 0.78f
    dropTimes.forEachIndexed { i, time ->
      val bottom = giftBottom(dropGifts[i].kind)
      val held = 0.34f * ss
      val hang = (bottom / 0.85f + 0.35f) * held
      santa.pose(time - 0.02f, sw, sh, ss, SANTA_Z, dropTimes)
      val before = santa.x
      santa.pose(time - 0.0005f, sw, sh, ss, SANTA_Z, dropTimes)
      val from = santa.hand()
      from[1] -= hang
      val span = dw * 0.52f
      drops += Drop(
        dropGifts[i], time, i, ds, held, hang, from,
        floatArrayOf(-span + 2f * span * i / max(1, dropTimes.size - 1), -dh + bottom * ds + dh * 0.03f, DROP_Z),
        (santa.x - before) / 0.0195f, -dh - 3f * ds, rnd(-0.6f, 0.6f),
      )
    }
  }

  private fun giftBottom(kind: Int) = ((if (kind % 3 == 2) 1.7f else 1.2f) / 2f + 0.12f) * 0.85f

  private fun moveDrop(d: Drop, t: Float) {
    val di = d.index.toFloat()
    val age = t - d.at
    val out = clamp01((t - dropsOut - di * 0.07f) / 0.55f)
    d.visible = age > -SantaTeam.PICK && out < 1f
    d.chute = null
    if (!d.visible) return
    if (age <= 0f) {
      santa.hand().copyInto(d.pos)
      d.pos[1] -= d.hang
      d.turn = d.yaw + 2.4f
      d.tilt = 0f
      d.size = d.held * max(0.001f, clamp01((age + SantaTeam.PICK) / 0.18f))
      return
    }
    val p = clamp01(age / DROP_FOR)
    val landed = age - DROP_FOR
    val swing = sin(age * 3.4f + di) * (1f - p.pow(4)) * clamp01(age * 2f)
    val glide = p * p * (3f - 2f * p)
    for (k in 0..2) d.pos[k] = d.from[k] + (d.to[k] - d.from[k]) * glide
    d.pos[0] += swing * 0.5f * d.scale + d.push * 0.3f * (1f - exp(-age / 0.3f)) * (1f - glide)
    val drop = 0.3f * (1f - exp(-(age / 0.4f).pow(2))) + 0.45f * p + 0.25f * glide
    d.pos[1] = d.from[1] + (d.to[1] - d.from[1]) * drop
    d.turn = d.yaw + (1f - p) * 2.4f
    d.tilt = swing * 0.2f
    if (landed > 0f) {
      d.pos[1] += abs(sin(landed * 7f)) * exp(-landed * 4f) * d.scale
      val beat = (landed + di * 0.35f) % 1.8f
      if (!d.gift.open && landed > 1f && beat < 0.45f) {
        val hop = sin(beat / 0.45f * PI.toFloat())
        d.pos[1] += hop * 0.45f * d.scale
        d.tilt = sin(beat * 28f) * 0.1f * hop
      }
    }
    d.pos[1] += (d.hideY - d.to[1]) * inBack(out)
    d.size = d.held + (0.85f * d.scale - d.held) * clamp01(age / 0.9f)

    val fold = clamp01(landed / 0.45f)
    if (age > 0.3f && fold < 1f) {
      val wide = max(0.001f, d.size * (1f - fold * 0.4f) * outBack((age - 0.3f) / 0.5f, 1.6f))
      d.chute = Xf.scale(wide, max(0.001f, d.size * (1f - fold)), wide)
        .then(Xf.rz(swing * 0.2f)).then(Xf.ry(age * 0.4f))
        .then(Xf.move(d.pos[0], d.pos[1] + fold * d.scale, d.pos[2] - fold * 2.6f * d.scale))
    }
  }

  private fun drawDrop(canvas: Canvas, d: Drop, t: Float) {
    d.chute?.let { drawPiece(canvas, parachute, it, d.size, t) }
    val at = Xf.scale(d.size, d.size, d.size).then(Xf.rz(d.tilt)).then(Xf.ry(d.turn)).then(Xf.move(d.pos[0], d.pos[1], d.pos[2]))
    drawGift(canvas, d.gift, at, d.size, t)
  }

  private fun drawGift(canvas: Canvas, g: Opening, at: Xf, size: Float, t: Float) {
    if (!g.open) {
      drawPiece(canvas, models[2 + g.kind], at, size, t)
      return
    }
    val (body, lid) = openGifts[g.kind]
    val p = t - g.openedAt
    val lidY = (if (g.kind % 3 == 2) 1.7f else 1.2f) / 2f
    drawPiece(canvas, body, at, size, t)
    if (p < 0.9f) {
      val k = max(0.001f, 1f - clamp01((p - 0.5f) / 0.4f))
      val off = Xf.scale(k, k, k).then(Xf.rz(-g.toss * p * 7f)).then(Xf.rx(p * 4f))
        .then(Xf.move(g.toss * p * 3.2f, lidY + p * 7f - p * p * 7f, p * 0.8f))
      drawPiece(canvas, lid, off.then(at), size * k, t)
    }
    val up = outBack(p / 0.6f, 1.8f)
    val k = max(0.001f, up) * 1.25f
    val pop = Xf.scale(k, k, k).then(Xf.ry(p * 2.4f))
      .then(Xf.move(0f, lidY + up * 1.55f + sin(p * 2.6f) * 0.08f, 0f))
    drawPiece(canvas, surprises[g.surprise], pop.then(at), size * k, t)
  }

  private fun drawConfetti(canvas: Canvas, dt: Float) {
    val slow = 1f - 0.9f * dt
    for ((i, b) in bits.withIndex()) {
      if (b.life <= 0f) continue
      b.life -= dt
      b.vy -= 11f * dt
      b.vx *= slow; b.vy *= slow; b.vz *= slow
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt
      if (b.life <= 0f) continue
      val k = focal / (camZ - b.z)
      val r = b.size * 0.13f * k * clamp01(b.life / 0.4f)
      canvas.save()
      canvas.translate(width / 2f + b.x * k, height / 2f - b.y * k)
      canvas.rotate(b.spin * b.life * 57f)
      canvas.scale(1f, cos(b.spin * b.life * 1.7f))
      bitPaint.color = hex(CONFETTI[i % CONFETTI.size])
      canvas.drawRect(-r, -r * 0.65f, r, r * 0.65f, bitPaint)
      canvas.restore()
    }
  }

  private fun drawHint(canvas: Canvas, t: Float, dt: Float) {
    val say = when {
      t >= dropsOut -> null
      dropGifts.all { it.open } -> "Merry Christmas! 🎄"
      t > dropTimes[0] + DROP_FOR -> "Tap the gifts to open them 🎁"
      else -> null
    }
    if (say != null) line = say
    hintAlpha = clamp01(hintAlpha + (if (say == null) -dt else dt) / 0.3f)
    val text = line
    if (hintAlpha <= 0f || text == null) return
    hintBox.alpha = (hintAlpha * 255).toInt()
    hintText.alpha = hintBox.alpha
    val w = hintText.measureText(text) / 2f + 18f * dp
    val cx = width / 2f; val cy = height * 0.61f
    rect.set(cx - w, cy - 20f * dp, cx + w, cy + 20f * dp)
    canvas.drawRoundRect(rect, 20f * dp, 20f * dp, hintBox)
    canvas.drawText(text, cx, cy - (hintText.ascent() + hintText.descent()) / 2f, hintText)
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    if (!running) return
    val clock = System.nanoTime()
    if (started == 0L) { started = clock; last = clock }
    val t = (clock - started) / 1e9f
    val dt = min((clock - last) / 1e9f, 1f / 20f)
    last = clock
    now = t

    for (a in actors) {
      val inP = clamp01((t - a.inAt) / a.inFor)
      val outP = clamp01((t - a.outAt) / a.outFor)
      val up = outBack(inP, if (a.model.tree) 1.2f else 1.9f) * (1f - inBack(outP))
      a.visible = inP > 0f && outP < 1f
      a.y = a.hideY + (a.restY - a.hideY) * up
      val di = a.index.toFloat()
      if (a.model.tree) {
        val spinIn = (1f - outBack(inP, 1.2f)) * -a.side * 2.2f
        val spinOut = inBack(outP) * a.side * 1.6f
        a.rx = sin(t * 0.9f + di) * 0.04f
        a.ry = a.yaw + spinIn + spinOut + sin(t * 0.7f + di * 2f) * 0.32f
        a.rz = sin(t * 1.1f + di) * 0.035f * (1f - outP)
      } else {
        val loose = 1f - outBack(inP, 1.2f) + inBack(outP)
        a.rx = a.tx * loose + sin(t * 2.2f + di) * 0.05f
        a.ry = a.yaw + a.ty * loose + sin(t * 0.9f + di) * 0.12f
        a.rz = a.tz * loose + cos(t * 2f + di) * 0.05f
        a.y += sin(t * 2.4f + di * 1.3f) * 0.06f * up
      }
    }

    val snowOn = min(clamp01(t / 1f), 1f - clamp01((t - OUT) / 1.4f))
    for (i in 0 until snowN) {
      val k = (camZ - snow[i * 6 + 2]) / camZ
      snow[i * 6 + 1] -= snow[i * 6 + 3] * dt
      snow[i * 6] += (sin(t * 1.1f + i * 0.7f) * 0.6f + 0.25f) * dt
      if (snow[i * 6 + 1] < -halfH * 1.15f * k) {
        snow[i * 6 + 1] = halfH * 1.15f * k
        snow[i * 6] = rnd(-halfW * 1.2f, halfW * 1.2f) * k
      }
    }

    drawSnow(canvas, snowOn, t, far = true)
    val sk = (camZ - SANTA_Z) / camZ
    val sw = halfW * sk; val sh = halfH * sk
    santa.draw(canvas, t, sw, sh, SantaTeam.scale(sw, sh), SANTA_Z, camZ, focal, dropTimes)
    for (d in drops) moveDrop(d, t)
    for (d in drops) if (d.visible && d.pos[2] < 0f) drawDrop(canvas, d, t)
    for (a in actors) if (a.visible && a.model.tree) drawActor(canvas, a, t)
    for (d in drops) if (d.visible && d.pos[2] >= 0f && d.pos[2] < 3f) drawDrop(canvas, d, t)
    for (a in actors) if (a.visible && !a.model.tree) drawActor(canvas, a, t)
    for (d in drops) if (d.visible && d.pos[2] >= 3f) drawDrop(canvas, d, t)
    drawConfetti(canvas, dt)
    drawSnow(canvas, snowOn, t, far = false)
    drawHint(canvas, t, dt)

    if (actors.isNotEmpty() && actors.all { t > it.outAt + it.outFor } &&
      t > dropsOut + drops.size * 0.07f + 0.6f
    ) {
      running = false
      post { onDone?.invoke() }
    } else {
      postInvalidateOnAnimation()
    }
  }

  private fun drawSnow(canvas: Canvas, on: Float, t: Float, far: Boolean) {
    if (on <= 0f) return
    spritePaint.alpha = (on * 0.95f * 255).toInt()
    val cx = width / 2f; val cy = height / 2f
    val bmp = bitmaps[BMP_SNOW]
    for (i in 0 until snowN) {
      val z = snow[i * 6 + 2]
      if ((z < 0f) != far) continue
      val d = camZ - z
      val px = cx + snow[i * 6] * focal / d
      val py = cy - snow[i * 6 + 1] * focal / d
      val r = snow[i * 6 + 4] * focal / d
      rect.set(px - r, py - r, px + r, py + r)
      canvas.save()
      canvas.rotate(snow[i * 6 + 5] + t * (if (i % 2 == 0) 30f else -24f), px, py)
      canvas.drawBitmap(bmp, null, rect, spritePaint)
      canvas.restore()
    }
    spritePaint.alpha = 255
  }

  private fun drawActor(canvas: Canvas, a: Actor, time: Float) {
    val at = Xf.scale(a.scale, a.scale, a.scale).then(Xf.rz(a.rz)).then(Xf.rx(a.rx)).then(Xf.ry(a.ry))
      .then(Xf.move(a.x, a.y, a.z))
    val g = a.gift
    if (g != null) drawGift(canvas, g, at, a.scale, time) else drawPiece(canvas, a.model, at, a.scale, time)
  }

  private fun drawPiece(canvas: Canvas, model: Model, at: Xf, s: Float, time: Float) {
    val mesh = model.mesh
    val two = model.twoSided
    val m = at.m
    val r00 = m[0]; val r01 = m[1]; val r02 = m[2]; val px = m[3]
    val r10 = m[4]; val r11 = m[5]; val r12 = m[6]; val py = m[7]
    val r20 = m[8]; val r21 = m[9]; val r22 = m[10]; val pz = m[11]
    val w2 = width / 2f; val h2 = height / 2f

    val pos = mesh.pos; val nrm = mesh.nrm; val col = mesh.col; val spec = mesh.spec
    for (v in 0 until mesh.vertices) {
      val lx = pos[v * 3]; val ly = pos[v * 3 + 1]; val lz = pos[v * 3 + 2]
      val wx = r00 * lx + r01 * ly + r02 * lz + px
      val wy = r10 * lx + r11 * ly + r12 * lz + py
      val wz = r20 * lx + r21 * ly + r22 * lz + pz
      val d = camZ - wz
      depth[v] = d
      screen[v * 2] = w2 + wx * focal / d
      screen[v * 2 + 1] = h2 - wy * focal / d
      val nx = r00 * nrm[v * 3] + r01 * nrm[v * 3 + 1] + r02 * nrm[v * 3 + 2]
      val ny = r10 * nrm[v * 3] + r11 * nrm[v * 3 + 1] + r12 * nrm[v * 3 + 2]
      val nz = r20 * nrm[v * 3] + r21 * nrm[v * 3 + 1] + r22 * nrm[v * 3 + 2]
      var l = 1f / sqrt(nx * nx + ny * ny + nz * nz).coerceAtLeast(1e-9f)
      if (two && nx * -wx + ny * -wy + nz * d < 0f) l = -l
      colors[v] = shade(col[v], spec[v], nx * l, ny * l, nz * l)
    }

    var n = 0
    val tri = mesh.tri; val face = mesh.face
    for (f in 0 until mesh.triangles) {
      val i0 = tri[f * 3].toInt(); val i1 = tri[f * 3 + 1].toInt(); val i2 = tri[f * 3 + 2].toInt()
      val fx = face[f * 3]; val fy = face[f * 3 + 1]; val fz = face[f * 3 + 2]
      val nx = r00 * fx + r01 * fy + r02 * fz
      val ny = r10 * fx + r11 * fy + r12 * fz
      val nz = r20 * fx + r21 * fy + r22 * fz
      val mx = (pos[i0 * 3] + pos[i1 * 3] + pos[i2 * 3]) / 3f
      val my = (pos[i0 * 3 + 1] + pos[i1 * 3 + 1] + pos[i2 * 3 + 1]) / 3f
      val mz = (pos[i0 * 3 + 2] + pos[i1 * 3 + 2] + pos[i2 * 3 + 2]) / 3f
      val wx = r00 * mx + r01 * my + r02 * mz + px
      val wy = r10 * mx + r11 * my + r12 * mz + py
      val wz = r20 * mx + r21 * my + r22 * mz + pz
      if (!two && nx * -wx + ny * -wy + nz * (camZ - wz) <= 0f) continue
      val d = (depth[i0] + depth[i1] + depth[i2]) / 3f
      order[n++] = (d.toRawBits().toLong() shl 32) or f.toLong()
    }
    val sprites = model.sprites
    for ((k, sp) in sprites.withIndex()) {
      val lx = sp.x; val ly = sp.y; val lz = sp.z
      val wx = r00 * lx + r01 * ly + r02 * lz + px
      val wy = r10 * lx + r11 * ly + r12 * lz + py
      val wz = r20 * lx + r21 * ly + r22 * lz + pz
      val d = camZ - wz
      sx[k] = w2 + wx * focal / d
      sy[k] = h2 - wy * focal / d
      sr[k] = sp.r * s * focal / d
      order[n++] = ((d - 0.05f).toRawBits().toLong() shl 32) or (SPRITE or k.toLong())
    }
    java.util.Arrays.sort(order, 0, n)

    var b = 0
    fun flush() {
      if (b == 0) return
      canvas.drawVertices(
        Canvas.VertexMode.TRIANGLES, mesh.vertices * 2, screen, 0, null, 0,
        colors, 0, batch, 0, b, paint,
      )
      b = 0
    }
    for (i in n - 1 downTo 0) { // far first
      val id = order[i] and 0xffffffffL
      if (id and SPRITE != 0L) {
        flush()
        val k = (id and 0xffffL).toInt()
        val sp = sprites[k]
        var r = sr[k]
        if (sp.twinkle >= 0f) {
          val tw = 0.55f + 0.45f * sin(time * 5f + sp.twinkle)
          spritePaint.alpha = (tw * 255).toInt()
          r *= 0.85f + tw * 0.35f
        }
        rect.set(sx[k] - r, sy[k] - r, sx[k] + r, sy[k] + r)
        canvas.drawBitmap(bitmaps[sp.bitmap], null, rect, spritePaint)
        spritePaint.alpha = 255
      } else {
        val f = id.toInt()
        batch[b++] = tri[f * 3]; batch[b++] = tri[f * 3 + 1]; batch[b++] = tri[f * 3 + 2]
      }
    }
    flush()
  }

  private fun shade(c: Int, spec: Float, nx: Float, ny: Float, nz: Float): Int {
    val key = max(0f, nx * L1X + ny * L1Y + nz * L1Z)
    val rim = max(0f, nx * L2X + ny * L2Y + nz * L2Z)
    val sky = 0.5f + 0.5f * ny
    val d = 0.34f + 0.78f * key + 0.22f * rim + 0.12f * sky
    val hl = max(0f, nx * HX + ny * HY + nz * HZ)
    val sp = spec * hl.pow(24f) * 255f
    val r = (Color.red(c) * d * 1.0f + sp).coerceAtMost(255f)
    val g = (Color.green(c) * d * 0.98f + sp).coerceAtMost(255f)
    val bl = (Color.blue(c) * d * 0.94f + sp * 0.95f).coerceAtMost(255f)
    return Color.argb(255, r.toInt(), g.toInt(), bl.toInt())
  }

  companion object {
    val TREE_IN = floatArrayOf(0.15f, 0.4f)
    const val TREE_IN_FOR = 1.2f
    const val GIFT_IN = 1.05f
    const val GIFT_STEP = 0.16f
    const val GIFT_IN_FOR = 0.75f
    const val OUT = 7.4f
    const val SANTA_Z = -2f
    val DROP_AT = floatArrayOf(2.4f, 3.3f, 4.2f, 5.1f, 6f)
    val DROP_AT_NARROW = floatArrayOf(2.6f, 4.2f, 5.8f)
    const val DROP_FOR = 2.4f
    const val DROPS_OUT = 15f
    const val OPEN_FOR = 2.8f
    const val DROP_Z = 6f
    val CONFETTI = longArrayOf(0xd62839, 0xf6c344, 0x2bb35a, 0x3f7fe0, 0xffffff, 0xff8a65)

    const val TREE_BOTTOM = 2.33f
    const val TREE_H = 4.87f
    const val TREE_HALF_W = 1.6f

    fun clamp01(x: Float) = min(1f, max(0f, x))
    fun outBack(x: Float, k: Float = 1.5f): Float {
      val t = clamp01(x) - 1f
      return 1f + (k + 1f) * t * t * t + k * t * t
    }
    fun inBack(x: Float, k: Float = 1.4f): Float {
      val t = clamp01(x)
      return (k + 1f) * t * t * t - k * t * t
    }
    const val SPRITE = 0x10000L

    private val l1 = norm(6f, 10f, 12f)
    private val l2 = norm(-8f, 4f, -6f)
    private val h = norm(l1[0], l1[1], l1[2] + 1f)
    val L1X = l1[0]; val L1Y = l1[1]; val L1Z = l1[2]
    val L2X = l2[0]; val L2Y = l2[1]; val L2Z = l2[2]
    val HX = h[0]; val HY = h[1]; val HZ = h[2]

    private fun norm(x: Float, y: Float, z: Float): FloatArray {
      val l = sqrt(x * x + y * y + z * z)
      return floatArrayOf(x / l, y / l, z / l)
    }

    fun sphereBitmap(color: Long, glossy: Boolean): Bitmap {
      val size = 64
      val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
      val c = Canvas(bmp)
      val base = hex(color)
      val dark = Color.rgb((Color.red(base) * 0.35f).toInt(), (Color.green(base) * 0.35f).toInt(), (Color.blue(base) * 0.35f).toInt())
      val p = Paint(Paint.ANTI_ALIAS_FLAG)
      p.shader = RadialGradient(26f, 24f, 40f, intArrayOf(base, base, dark), floatArrayOf(0f, 0.35f, 1f), Shader.TileMode.CLAMP)
      c.drawCircle(32f, 32f, 31f, p)
      if (glossy) {
        p.shader = RadialGradient(23f, 20f, 13f, intArrayOf(Color.argb(235, 255, 255, 255), Color.argb(0, 255, 255, 255)), null, Shader.TileMode.CLAMP)
        c.drawCircle(23f, 20f, 13f, p)
      }
      return bmp
    }

    fun glowBitmap(color: Long): Bitmap {
      val size = 64
      val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
      val c = Canvas(bmp)
      val base = hex(color)
      val p = Paint(Paint.ANTI_ALIAS_FLAG)
      p.shader = RadialGradient(
        32f, 32f, 32f,
        intArrayOf(Color.WHITE, base, Color.argb(90, Color.red(base), Color.green(base), Color.blue(base)), Color.argb(0, Color.red(base), Color.green(base), Color.blue(base))),
        floatArrayOf(0f, 0.22f, 0.45f, 1f), Shader.TileMode.CLAMP,
      )
      c.drawCircle(32f, 32f, 32f, p)
      return bmp
    }

    fun flakeBitmap(): Bitmap {
      val bmp = Bitmap.createBitmap(64, 64, Bitmap.Config.ARGB_8888)
      val c = Canvas(bmp)
      val p = Paint(Paint.ANTI_ALIAS_FLAG)
      p.shader = RadialGradient(
        32f, 32f, 32f,
        intArrayOf(Color.argb(230, 255, 255, 255), Color.argb(90, 255, 255, 255), Color.argb(0, 255, 255, 255)),
        floatArrayOf(0f, 0.3f, 1f), Shader.TileMode.CLAMP,
      )
      c.drawCircle(32f, 32f, 32f, p)
      p.shader = null
      p.style = Paint.Style.STROKE
      p.strokeCap = Paint.Cap.ROUND
      c.translate(32f, 32f)
      for ((width, color) in listOf(4.5f to Color.argb(140, 110, 145, 190), 2.5f to Color.WHITE)) {
        p.strokeWidth = width
        p.color = color
        for (i in 0 until 6) {
          c.save()
          c.rotate(i * 60f)
          c.drawLine(0f, 0f, 0f, -25f, p)
          for ((at, len) in listOf(10f to 7f, 17f to 5f)) {
            c.drawLine(0f, -at, -len, -at - len, p)
            c.drawLine(0f, -at, len, -at - len, p)
          }
          c.restore()
        }
      }
      p.style = Paint.Style.FILL
      p.color = Color.WHITE
      c.drawCircle(0f, 0f, 3.5f, p)
      return bmp
    }
  }
}
