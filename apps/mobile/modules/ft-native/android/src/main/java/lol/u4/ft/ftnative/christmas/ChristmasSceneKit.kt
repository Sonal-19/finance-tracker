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
 * and snow are shaded sphere sprites sorted in with the triangles. It never
 * takes a touch and removes itself when the scene is over.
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

  /** Fades it out early: Home left or the app went to the background. */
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

/** A mesh: positions, smooth normals, base colour and shininess per
 * vertex, triangles, and a face normal per triangle for culling. */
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

/** A sphere drawn as a shaded sprite: ornaments, beads, lights. */
private class Sprite(
  val x: Float, val y: Float, val z: Float,
  val r: Float,
  val bitmap: Int,
  /** ≥ 0: a fairy light, twinkling with this phase. */
  val twinkle: Float = -1f,
)

private class Model(val mesh: Mesh, val sprites: Array<Sprite>, val tree: Boolean, val baseScale: Float)

/** 3×4 affine transform, row-major. */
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
    // Face normals from the geometry, turned to agree with the smooth ones.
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

/**
 * A lathe round the y axis. `profile` is (radius, y) from the bottom up;
 * repeat a point to make a hard edge there. Normals follow the profile's
 * slope. `ruffle` waves the radius, like a tree's needles.
 */
private fun Builder.lathe(profile: List<Pair<Float, Float>>, color: (Int) -> Int, s: Float, segs: Int, ruffle: Boolean = false) {
  val rows = ArrayList<Int>()
  for ((j, p) in profile.withIndex()) {
    val prev = profile[max(j - 1, 0)]
    val next = profile[min(j + 1, profile.size - 1)]
    var dr = next.first - prev.first
    var dy = next.second - prev.second
    // A repeated point: take the slope on its own side.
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

private fun Builder.box(w: Float, h: Float, d: Float, c: Int, s: Float) {
  val x = w / 2; val y = h / 2; val z = d / 2
  val faces = arrayOf(
    floatArrayOf(1f, 0f, 0f), floatArrayOf(-1f, 0f, 0f),
    floatArrayOf(0f, 1f, 0f), floatArrayOf(0f, -1f, 0f),
    floatArrayOf(0f, 0f, 1f), floatArrayOf(0f, 0f, -1f),
  )
  for (n in faces) {
    // Two axes across the face.
    val u = if (n[0] != 0f) floatArrayOf(0f, 1f, 0f) else floatArrayOf(1f, 0f, 0f)
    val v = floatArrayOf(n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0])
    val idx = IntArray(4)
    var i = 0
    for ((su, sv) in listOf(-1f to -1f, 1f to -1f, 1f to 1f, -1f to 1f)) {
      val px = (n[0] + u[0] * su + v[0] * sv) * x
      val py = (n[1] + u[1] * su + v[1] * sv) * y
      val pz = (n[2] + u[2] * su + v[2] * sv) * z
      idx[i++] = vertex(px, py, pz, n[0], n[1], n[2], c, s)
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

/** A five-pointed star, extruded, flat-shaded. */
private fun Builder.star(outer: Float, inner: Float, depth: Float, c: Int, s: Float) {
  val pts = Array(10) { i ->
    val r = if (i % 2 == 0) outer else inner
    val a = i / 10f * 2f * PI.toFloat() + PI.toFloat() / 2f
    floatArrayOf(cos(a) * r, sin(a) * r)
  }
  val hz = depth / 2
  for (side in listOf(1f, -1f)) {
    // A slight dome so the faces catch the light.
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
// Sprite bitmaps: ornaments 0–4, lights 5–7, gold bead 8, snow 9.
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
  // Trunk and pot (with a gold rim).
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
  // A bead garland spiralling down.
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
  val topY = h / 2 + 0.2f
  for (side in listOf(-1f, 1f)) {
    // A bow's loop: a ring stood up and leant out.
    b.xf = Xf.scale(1f, 1f, 1.15f).then(Xf.rx(PI.toFloat() / 2)).then(Xf.rz(side * 0.55f)).then(Xf.move(side * 0.22f, topY + 0.16f, 0f))
    b.torus(0.26f, 0.075f, 12, 6, ribbon, rs)
    b.xf = Xf.rz(side * 0.6f).then(Xf.rx(-1.2f)).then(Xf.move(side * 0.16f, topY + 0.02f, 0.18f))
    b.box(0.16f, 0.5f, 0.03f, ribbon, rs)
  }
  // The knot where the loops meet.
  b.xf = Xf.ry(PI.toFloat() / 4).then(Xf.move(0f, topY + 0.08f, 0f))
  b.box(0.26f, 0.22f, 0.26f, ribbon, rs)
  return Model(b.build(), arrayOf(), false, 0.85f)
}

// MARK: - The view

private class Actor(
  val model: Model,
  /** -1 left, 1 right (trees). */
  val side: Float,
  val index: Int,
  val x: Float, val z: Float,
  /** Resting height, and how far below the screen it starts and ends. */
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
  private val rect = RectF()

  // Per-frame scratch, sized for the biggest model.
  private val maxV = models.maxOf { it.mesh.vertices }
  private val maxT = models.maxOf { it.mesh.triangles }
  private val maxS = models.maxOf { it.sprites.size }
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
    // No standing hardware layer: the view redraws every frame, so a layer
    // only added a full-screen offscreen pass per frame and made the list
    // under it stutter while scrolling. The fades use one (withLayer).
    elevation = 9_000f
    postInvalidateOnAnimation()
  }

  fun halt() { running = false }

  @SuppressLint("ClickableViewAccessibility")
  override fun onTouchEvent(event: MotionEvent?) = false
  override fun dispatchTouchEvent(event: MotionEvent?) = false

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
      // Mostly small flakes, a few big ones near the camera.
      snow[i * 6 + 4] = if (z > 6f) rnd(0.22f, 0.32f) else rnd(0.1f, 0.2f)
      snow[i * 6 + 5] = rnd(0f, 360f)
    }
    layOut()
  }

  /** Two trees in the bottom corners and a row of gifts in front. */
  private fun layOut() {
    actors.clear()
    fun at(z: Float) = (camZ - z) / camZ
    val th = halfH * at(0f); val tw = halfW * at(0f)
    val ts = min(th * 2f * 0.38f / TREE_H, tw * 1.05f / TREE_HALF_W)
    for (i in 0..1) {
      val side = if (i == 0) -1f else 1f
      val restY = -th + TREE_BOTTOM * ts * 0.94f
      actors += Actor(
        models[i], side, i, side * (tw - TREE_HALF_W * ts * 0.62f), 0f,
        restY, restY - TREE_H * ts - 2f,
        TREE_IN[i], TREE_IN_FOR, OUT + 0.35f + i * 0.15f, 0.95f,
        ts, side * 0.35f, 0f, 0f, 0f,
      )
    }
    val gz = 3f
    val gh = halfH * at(gz); val gw = halfW * at(gz)
    val n = if (gw > 12f) 6 else 4
    val order = GIFTS.indices.shuffled()
    for (i in 0 until n) {
      val g = order[i % order.size]
      val model = models[2 + g]
      val gs = ts * rnd(0.5f, 0.62f)
      val bottom = ((if (g % 3 == 2) 1.7f else 1.2f) / 2f + 0.12f) * model.baseScale
      val restY = -gh + bottom * gs
      val span = gw * 0.66f
      actors += Actor(
        model, 0f, i, -span + 2f * span * i / (n - 1) + rnd(-0.25f, 0.25f), gz,
        restY, restY - 2.5f * gs - 2f,
        // From the middle outwards, so it reads as one burst.
        GIFT_IN + abs(i - (n - 1) / 2f) * GIFT_STEP * 1.6f, GIFT_IN_FOR,
        OUT + i * 0.06f, 0.55f,
        gs * model.baseScale, rnd(-0.7f, 0.7f),
        rnd(-2.2f, 2.2f), rnd(-2f, 2f), rnd(-1.6f, 1.6f),
      )
    }
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    if (!running) return
    val now = System.nanoTime()
    if (started == 0L) { started = now; last = now }
    val t = (now - started) / 1e9f
    val dt = min((now - last) / 1e9f, 1f / 20f)
    last = now

    for (a in actors) {
      val inP = clamp01((t - a.inAt) / a.inFor)
      val outP = clamp01((t - a.outAt) / a.outFor)
      val up = outBack(inP, if (a.model.tree) 1.2f else 1.9f) * (1f - inBack(outP))
      a.visible = inP > 0f && outP < 1f
      a.y = a.hideY + (a.restY - a.hideY) * up
      val di = a.index.toFloat()
      if (a.model.tree) {
        // Spins in from the side, then keeps turning and rocking gently;
        // spins away again on the way down.
        val spinIn = (1f - outBack(inP, 1.2f)) * -a.side * 2.2f
        val spinOut = inBack(outP) * a.side * 1.6f
        a.rx = sin(t * 0.9f + di) * 0.04f
        a.ry = a.yaw + spinIn + spinOut + sin(t * 0.7f + di * 2f) * 0.32f
        a.rz = sin(t * 1.1f + di) * 0.035f * (1f - outP)
      } else {
        // Pops up tumbling and lands square; bobs a little while it waits.
        val loose = 1f - outBack(inP, 1.2f) + inBack(outP)
        a.rx = a.tx * loose + sin(t * 2.2f + di) * 0.05f
        a.ry = a.yaw + a.ty * loose + sin(t * 0.9f + di) * 0.12f
        a.rz = a.tz * loose + cos(t * 2f + di) * 0.05f
        a.y += sin(t * 2.4f + di * 1.3f) * 0.06f * up
      }
    }

    // Snow comes in with the trees and goes with them.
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
    // Santa flies across behind the trees, slows over the middle and waves.
    val sk = (camZ - SANTA_Z) / camZ
    val sw = halfW * sk; val sh = halfH * sk
    santa.draw(canvas, t, sw, sh, SantaTeam.scale(sw, sh), SANTA_Z, camZ, focal)
    // Trees (z 0) behind the gifts (z 3).
    for (a in actors) if (a.visible && a.model.tree) drawPiece(canvas, a, t)
    for (a in actors) if (a.visible && !a.model.tree) drawPiece(canvas, a, t)
    drawSnow(canvas, snowOn, t, far = false)

    if (actors.isNotEmpty() && actors.all { t > it.outAt + it.outFor }) {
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
      // Each crystal turns slowly as it falls.
      canvas.save()
      canvas.rotate(snow[i * 6 + 5] + t * (if (i % 2 == 0) 30f else -24f), px, py)
      canvas.drawBitmap(bmp, null, rect, spritePaint)
      canvas.restore()
    }
    spritePaint.alpha = 255
  }

  private fun drawPiece(canvas: Canvas, p: Actor, time: Float) {
    val mesh = p.model.mesh
    // Rotation R = Ry · Rx · Rz, then scale, then the piece's place.
    val cx = cos(p.rx); val sxr = sin(p.rx)
    val cyr = cos(p.ry); val syr = sin(p.ry)
    val cz = cos(p.rz); val sz = sin(p.rz)
    // Rx·Rz
    val a00 = cz; val a01 = -sz; val a02 = 0f
    val a10 = cx * sz; val a11 = cx * cz; val a12 = -sxr
    val a20 = sxr * sz; val a21 = sxr * cz; val a22 = cx
    // Ry·(Rx·Rz)
    val r00 = cyr * a00 + syr * a20; val r01 = cyr * a01 + syr * a21; val r02 = cyr * a02 + syr * a22
    val r10 = a10; val r11 = a11; val r12 = a12
    val r20 = -syr * a00 + cyr * a20; val r21 = -syr * a01 + cyr * a21; val r22 = -syr * a02 + cyr * a22
    val s = p.scale
    val w2 = width / 2f; val h2 = height / 2f

    val pos = mesh.pos; val nrm = mesh.nrm; val col = mesh.col; val spec = mesh.spec
    for (v in 0 until mesh.vertices) {
      val lx = pos[v * 3] * s; val ly = pos[v * 3 + 1] * s; val lz = pos[v * 3 + 2] * s
      val wx = r00 * lx + r01 * ly + r02 * lz + p.x
      val wy = r10 * lx + r11 * ly + r12 * lz + p.y
      val wz = r20 * lx + r21 * ly + r22 * lz + p.z
      val d = camZ - wz
      depth[v] = d
      screen[v * 2] = w2 + wx * focal / d
      screen[v * 2 + 1] = h2 - wy * focal / d
      val nx = r00 * nrm[v * 3] + r01 * nrm[v * 3 + 1] + r02 * nrm[v * 3 + 2]
      val ny = r10 * nrm[v * 3] + r11 * nrm[v * 3 + 1] + r12 * nrm[v * 3 + 2]
      val nz = r20 * nrm[v * 3] + r21 * nrm[v * 3 + 1] + r22 * nrm[v * 3 + 2]
      colors[v] = shade(col[v], spec[v], nx, ny, nz)
    }

    var n = 0
    val tri = mesh.tri; val face = mesh.face
    for (f in 0 until mesh.triangles) {
      val i0 = tri[f * 3].toInt(); val i1 = tri[f * 3 + 1].toInt(); val i2 = tri[f * 3 + 2].toInt()
      // Cull faces turned away from the camera.
      val fx = face[f * 3]; val fy = face[f * 3 + 1]; val fz = face[f * 3 + 2]
      val nx = r00 * fx + r01 * fy + r02 * fz
      val ny = r10 * fx + r11 * fy + r12 * fz
      val nz = r20 * fx + r21 * fy + r22 * fz
      // Vector from the face to the camera (in world space).
      val mx = (pos[i0 * 3] + pos[i1 * 3] + pos[i2 * 3]) * s / 3f
      val my = (pos[i0 * 3 + 1] + pos[i1 * 3 + 1] + pos[i2 * 3 + 1]) * s / 3f
      val mz = (pos[i0 * 3 + 2] + pos[i1 * 3 + 2] + pos[i2 * 3 + 2]) * s / 3f
      val wx = r00 * mx + r01 * my + r02 * mz + p.x
      val wy = r10 * mx + r11 * my + r12 * mz + p.y
      val wz = r20 * mx + r21 * my + r22 * mz + p.z
      if (nx * -wx + ny * -wy + nz * (camZ - wz) <= 0f) continue
      val d = (depth[i0] + depth[i1] + depth[i2]) / 3f
      order[n++] = (d.toRawBits().toLong() shl 32) or f.toLong()
    }
    val sprites = p.model.sprites
    for ((k, sp) in sprites.withIndex()) {
      val lx = sp.x * s; val ly = sp.y * s; val lz = sp.z * s
      val wx = r00 * lx + r01 * ly + r02 * lz + p.x
      val wy = r10 * lx + r11 * ly + r12 * lz + p.y
      val wz = r20 * lx + r21 * ly + r22 * lz + p.z
      val d = camZ - wz
      sx[k] = w2 + wx * focal / d
      sy[k] = h2 - wy * focal / d
      sr[k] = sp.r * s * focal / d
      // Sprites sit just outside the surface: nudge them nearer so the
      // tier they rest on doesn't cover them.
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

  /** Lambert from a warm key and a cool rim light, a little sky from
   * above, and a white highlight on the shiny parts. */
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
    // The timeline, in seconds (same on every platform).
    /** Left tree starts rising; the right one follows. */
    val TREE_IN = floatArrayOf(0.15f, 0.4f)
    const val TREE_IN_FOR = 1.2f
    /** First gift pops up; the rest follow, from the middle outwards. */
    const val GIFT_IN = 1.05f
    const val GIFT_STEP = 0.16f
    const val GIFT_IN_FOR = 0.75f
    /** Everything goes back down from here (gone about 1.5 s later). */
    const val OUT = 7.4f
    /** Santa's sleigh flies at this depth. */
    const val SANTA_Z = -2f

    // The tree as makeTree() builds it: pot bottom at -2.33, star tip at
    // +2.54, about 1.6 out from the trunk.
    const val TREE_BOTTOM = 2.33f
    const val TREE_H = 4.87f
    const val TREE_HALF_W = 1.6f

    fun clamp01(x: Float) = min(1f, max(0f, x))
    /** Overshoots a little and settles, like a spring. */
    fun outBack(x: Float, k: Float = 1.5f): Float {
      val t = clamp01(x) - 1f
      return 1f + (k + 1f) * t * t * t + k * t * t
    }
    /** Pulls back a touch before it goes. */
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

    /** A lit, glossy ball: base colour, darker rim, a bright highlight. */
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

    /** A fairy light: a hot centre fading into its glow. */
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

    /** A six-armed snow crystal with a soft glow, edged in a faint blue so
     * it still shows over a white screen. */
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
          // Two pairs of branches on each arm.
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
