package lol.u4.ft.ftnative.christmas

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import kotlin.math.PI
import kotlin.math.acos
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Santa Claus in his sleigh, pulled by two reindeer, for the Christmas
 * scene (ChristmasSceneKit's TreeView draws it): built from simple solids
 * listed in one table of parts. The table is the website's
 * `components/christmas-scene/santa-parts.ts`, copied in by
 * `bun scripts/santa-table.ts`; the flight is a copy of `santa.ts` (and of
 * the iPhone's SantaKit.swift): change all three together.
 *
 * Every group's solids live in one mesh with a group per vertex; each frame
 * moves the vertices by their group, sorts all the triangles far to near
 * and draws them in one drawVertices call, so the arm, beard and sleigh
 * cover each other properly. Santa faces +z in his own group, the team
 * faces +x, and a part's rotation is R = Ry · Rx · Rz.
 */
internal class SantaTeam {
  private val pos: FloatArray
  private val nrm: FloatArray
  private val col: IntArray
  private val spec: FloatArray
  private val grp: ByteArray
  private val tri: ShortArray

  init {
    val b = MeshOut()
    for (p in parts()) b.add(p)
    pos = b.pos.toFloatArray()
    nrm = b.nrm.toFloatArray()
    col = b.col.toIntArray()
    spec = b.spec.toFloatArray()
    grp = ByteArray(b.grp.size) { b.grp[it].toByte() }
    tri = ShortArray(b.tri.size) { b.tri[it].toShort() }
  }

  private val nv = col.size
  private val nt = tri.size / 3
  private val screen = FloatArray(nv * 2)
  private val depth = FloatArray(nv)
  private val wz = FloatArray(nv)
  private val wnx = FloatArray(nv)
  private val wny = FloatArray(nv)
  private val wnz = FloatArray(nv)
  private val wx = FloatArray(nv)
  private val wy = FloatArray(nv)
  private val colors = IntArray(nv)
  private val order = LongArray(nt)
  private val batch = ShortArray(nt * 3)
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
  /** Each group's 3×4 world matrix (row-major), parents first. */
  private val world = Array(GROUPS.size) { FloatArray(12) }

  /**
   * Flies the team at time t and draws it: in from the left, slows over the
   * middle while Santa turns to the camera and waves, then off to the
   * right. `w`, `h` are half the view at depth `z`, `s` the scale.
   */
  fun draw(canvas: Canvas, t: Float, w: Float, h: Float, s: Float, z: Float, camZ: Float, focal: Float) {
    if (t <= IN_AT || t >= GONE_AT) return
    val centre = -((BACK + FRONT) / 2f) * s
    val startX = -w - FRONT * s - 0.5f
    val endX = w - BACK * s + 0.5f
    val pIn = c01((t - IN_AT) / (STOP_AT - IN_AT))
    val pHold = c01((t - STOP_AT) / (GO_AT - STOP_AT))
    val pOut = c01((t - GO_AT) / (GONE_AT - GO_AT))
    val drift = 0.8f * s
    val x = when {
      pHold <= 0f -> startX + (centre - startX) * outCubic(pIn)
      pOut <= 0f -> centre + drift * pHold
      else -> centre + drift + (endX - centre - drift) * inCubic(pOut)
    }
    val y = h * 0.42f + (1f - outCubic(pIn)) * h * 0.18f + inCubic(pOut) * h * 0.3f + sin(t * 2.6f) * 0.12f * s
    // Nose down coming in, up going out.
    val pitch = -0.14f * (1f - outCubic(pIn)) + 0.22f * inCubic(pOut)
    // Turned three-quarters to the camera, more while he waves.
    val facing = smooth(pHold * 4f) * (1f - smooth(pOut * 3f))
    val yaw = -0.3f - 0.25f * facing
    val santaYaw = 1.2f - 0.65f * facing
    val wave = c01((t - STOP_AT + 0.1f) / 0.4f) * (1f - c01((t - GO_AT) / 0.4f))
    val arm = -2.75f + (2.2f + sin(t * 9f) * 0.35f) * smooth(wave)

    // Group matrices: the sleigh is the team; the rest hang off it.
    setRot(world[0], 0f, yaw, pitch, s)
    world[0][3] = x; world[0][7] = y; world[0][11] = z
    for (g in 1 until GROUPS.size) {
      val d = GROUPS[g]
      val local = FloatArray(12)
      var ly = d[2]
      when (g) {
        1 -> setRot(local, 0f, santaYaw, 0f, 1f)
        2 -> setRot(local, 0f, 0f, arm, 1f)
        else -> {
          // The reindeer gallop through the air, out of step.
          val i = g - 3
          val ph = t * 7f + i * 1.6f
          ly += sin(ph) * 0.05f
          setRot(local, 0f, 0f, sin(ph + 0.8f) * 0.07f, 1f)
        }
      }
      local[3] = d[1]; local[7] = ly; local[11] = d[3]
      mul(world[d[0].toInt()], local, world[g])
    }

    val w2 = canvas.width / 2f
    val h2 = canvas.height / 2f
    for (v in 0 until nv) {
      val m = world[grp[v].toInt()]
      val px = pos[v * 3]; val py = pos[v * 3 + 1]; val pz = pos[v * 3 + 2]
      val ax = m[0] * px + m[1] * py + m[2] * pz + m[3]
      val ay = m[4] * px + m[5] * py + m[6] * pz + m[7]
      val az = m[8] * px + m[9] * py + m[10] * pz + m[11]
      val qx = nrm[v * 3]; val qy = nrm[v * 3 + 1]; val qz = nrm[v * 3 + 2]
      // The matrices hold one uniform scale, so normals just need it out.
      var nx = m[0] * qx + m[1] * qy + m[2] * qz
      var ny = m[4] * qx + m[5] * qy + m[6] * qz
      var nz = m[8] * qx + m[9] * qy + m[10] * qz
      val l = sqrt(nx * nx + ny * ny + nz * nz).coerceAtLeast(1e-6f)
      nx /= l; ny /= l; nz /= l
      wx[v] = ax; wy[v] = ay; wz[v] = az
      wnx[v] = nx; wny[v] = ny; wnz[v] = nz
      val d = camZ - az
      depth[v] = d
      screen[v * 2] = w2 + ax * focal / d
      screen[v * 2 + 1] = h2 - ay * focal / d
      colors[v] = shade(col[v], spec[v], nx, ny, nz)
    }

    var n = 0
    for (f in 0 until nt) {
      val i0 = tri[f * 3].toInt(); val i1 = tri[f * 3 + 1].toInt(); val i2 = tri[f * 3 + 2].toInt()
      // Cull triangles turned away from the camera.
      val nx = wnx[i0] + wnx[i1] + wnx[i2]
      val ny = wny[i0] + wny[i1] + wny[i2]
      val nz = wnz[i0] + wnz[i1] + wnz[i2]
      val cx = (wx[i0] + wx[i1] + wx[i2]) / 3f
      val cy = (wy[i0] + wy[i1] + wy[i2]) / 3f
      val cz = (wz[i0] + wz[i1] + wz[i2]) / 3f
      if (nx * -cx + ny * -cy + nz * (camZ - cz) <= 0f) continue
      val d = (depth[i0] + depth[i1] + depth[i2]) / 3f
      order[n++] = (d.toRawBits().toLong() shl 32) or f.toLong()
    }
    java.util.Arrays.sort(order, 0, n)
    var b = 0
    for (i in n - 1 downTo 0) { // far first
      val f = (order[i] and 0xffffffffL).toInt()
      batch[b++] = tri[f * 3]; batch[b++] = tri[f * 3 + 1]; batch[b++] = tri[f * 3 + 2]
    }
    if (b > 0) {
      canvas.drawVertices(
        Canvas.VertexMode.TRIANGLES, nv * 2, screen, 0, null, 0,
        colors, 0, batch, 0, b, paint,
      )
    }
  }

  /** Lambert from a warm key and a cool rim light, a little sky from
   * above, and a white highlight on the shiny parts. */
  private fun shade(c: Int, sp: Float, nx: Float, ny: Float, nz: Float): Int {
    val key = max(0f, nx * L1[0] + ny * L1[1] + nz * L1[2])
    val rim = max(0f, nx * L2[0] + ny * L2[1] + nz * L2[2])
    val sky = 0.5f + 0.5f * ny
    val d = 0.36f + 0.74f * key + 0.22f * rim + 0.12f * sky
    val hl = max(0f, nx * HL[0] + ny * HL[1] + nz * HL[2])
    val s = sp * hl.pow(if (sp > 0.7f) 14f else 24f) * 255f
    val r = (Color.red(c) * d + s).coerceAtMost(255f)
    val g = (Color.green(c) * d * 0.98f + s).coerceAtMost(255f)
    val bl = (Color.blue(c) * d * 0.94f + s * 0.95f).coerceAtMost(255f)
    return Color.argb(255, r.toInt(), g.toInt(), bl.toInt())
  }

  private class PartRow(
    val g: Int, val kind: Int, val fin: Int, val color: Int,
    val sx: Double, val sy: Double, val sz: Double,
    val x: Double, val y: Double, val z: Double,
    val rx: Double, val ry: Double, val rz: Double,
  )

  /** Builds every solid, already sized, turned and placed in its group. */
  private class MeshOut {
    val pos = ArrayList<Float>()
    val nrm = ArrayList<Float>()
    val col = ArrayList<Int>()
    val spec = ArrayList<Float>()
    val grp = ArrayList<Int>()
    val tri = ArrayList<Int>()
    private val r = FloatArray(12)
    private var p: PartRow? = null
    private var ssx = 1f; private var ssy = 1f; private var ssz = 1f

    fun add(part: PartRow) {
      p = part
      setRot(r, part.rx.toFloat(), part.ry.toFloat(), part.rz.toFloat(), 1f)
      if (part.kind == TOR) {
        ssx = part.sy.toFloat(); ssy = part.sy.toFloat(); ssz = (part.sy * part.sz / part.sx).toFloat()
      } else {
        ssx = part.sx.toFloat(); ssy = part.sy.toFloat(); ssz = part.sz.toFloat()
      }
      val small = max(part.sx, max(part.sy, part.sz)) < 0.12
      when (part.kind) {
        ELL -> ellipsoid(if (small) 8 else 16, if (small) 5 else 10)
        CYL -> cylinder(if (small) 8 else 14)
        CONE -> cone(16)
        TOR -> torus((part.sx / part.sy).toFloat(), if (small) 14 else 24, if (small) 6 else 8)
        else -> box()
      }
    }

    /** A vertex of the unit solid: scaled, turned, placed. */
    private fun v(x: Float, y: Float, z: Float, nx: Float, ny: Float, nz: Float): Int {
      val part = p ?: return 0
      val sx = x * ssx; val sy = y * ssy; val sz = z * ssz
      pos += r[0] * sx + r[1] * sy + r[2] * sz + part.x.toFloat()
      pos += r[4] * sx + r[5] * sy + r[6] * sz + part.y.toFloat()
      pos += r[8] * sx + r[9] * sy + r[10] * sz + part.z.toFloat()
      // Normals of a stretched solid: divide by the stretch, then turn.
      val ax = nx / ssx; val ay = ny / ssy; val az = nz / ssz
      var mx = r[0] * ax + r[1] * ay + r[2] * az
      var my = r[4] * ax + r[5] * ay + r[6] * az
      var mz = r[8] * ax + r[9] * ay + r[10] * az
      val l = sqrt(mx * mx + my * my + mz * mz).coerceAtLeast(1e-6f)
      mx /= l; my /= l; mz /= l
      nrm += mx; nrm += my; nrm += mz
      col += (0xff000000.toInt() or part.color)
      spec += when (part.fin) { GLOSS -> 0.55f; METAL -> 0.95f; SKIN -> 0.12f; CLOTH -> 0.06f; else -> 0f }
      grp += part.g
      return col.size - 1
    }

    private fun quad(a: Int, b: Int, c: Int, d: Int) {
      tri += a; tri += b; tri += c
      tri += a; tri += c; tri += d
    }

    private fun ellipsoid(segs: Int, rings: Int) {
      val start = col.size
      for (i in 0..rings) {
        val th = i.toFloat() / rings * PI.toFloat()
        val y = cos(th); val rr = sin(th)
        for (j in 0..segs) {
          val ph = j.toFloat() / segs * 2f * PI.toFloat()
          val x = rr * cos(ph); val z = rr * sin(ph)
          v(x, y, z, x, y, z)
        }
      }
      val row = segs + 1
      for (i in 0 until rings) for (j in 0 until segs) {
        val a = start + i * row + j
        quad(a, a + 1, a + row + 1, a + row)
      }
    }

    private fun cylinder(segs: Int) {
      val start = col.size
      for (j in 0..segs) {
        val ph = j.toFloat() / segs * 2f * PI.toFloat()
        val x = cos(ph); val z = sin(ph)
        v(x, -0.5f, z, x, 0f, z)
        v(x, 0.5f, z, x, 0f, z)
      }
      for (j in 0 until segs) {
        val a = start + j * 2
        quad(a, a + 1, a + 3, a + 2)
      }
      for (top in listOf(-0.5f, 0.5f)) {
        val ny = if (top > 0) 1f else -1f
        val c = v(0f, top, 0f, 0f, ny, 0f)
        val ring = IntArray(segs + 1) {
          val ph = it.toFloat() / segs * 2f * PI.toFloat()
          v(cos(ph), top, sin(ph), 0f, ny, 0f)
        }
        for (j in 0 until segs) { tri += c; tri += ring[j]; tri += ring[j + 1] }
      }
    }

    private fun cone(segs: Int) {
      for (j in 0 until segs) {
        val a0 = j.toFloat() / segs * 2f * PI.toFloat()
        val a1 = (j + 1).toFloat() / segs * 2f * PI.toFloat()
        val am = (a0 + a1) / 2f
        val b0 = v(cos(a0), 0f, sin(a0), cos(a0), 1f, sin(a0))
        val b1 = v(cos(a1), 0f, sin(a1), cos(a1), 1f, sin(a1))
        val tip = v(0f, 1f, 0f, cos(am), 1f, sin(am))
        tri += b0; tri += b1; tri += tip
      }
      val c = v(0f, 0f, 0f, 0f, -1f, 0f)
      val ring = IntArray(segs + 1) {
        val ph = it.toFloat() / segs * 2f * PI.toFloat()
        v(cos(ph), 0f, sin(ph), 0f, -1f, 0f)
      }
      for (j in 0 until segs) { tri += c; tri += ring[j]; tri += ring[j + 1] }
    }

    /** A ring of radius `big` round the y axis, tube radius 1. */
    private fun torus(big: Float, segU: Int, segV: Int) {
      val start = col.size
      for (i in 0..segU) {
        val u = i.toFloat() / segU * 2f * PI.toFloat()
        for (j in 0..segV) {
          val w = j.toFloat() / segV * 2f * PI.toFloat()
          val nx = cos(w) * cos(u); val ny = sin(w); val nz = cos(w) * sin(u)
          v((big + cos(w)) * cos(u), sin(w), (big + cos(w)) * sin(u), nx, ny, nz)
        }
      }
      val row = segV + 1
      for (i in 0 until segU) for (j in 0 until segV) {
        val a = start + i * row + j
        quad(a, a + row, a + row + 1, a + 1)
      }
    }

    private fun box() {
      val faces = arrayOf(
        floatArrayOf(1f, 0f, 0f), floatArrayOf(-1f, 0f, 0f), floatArrayOf(0f, 1f, 0f),
        floatArrayOf(0f, -1f, 0f), floatArrayOf(0f, 0f, 1f), floatArrayOf(0f, 0f, -1f),
      )
      for (n in faces) {
        val u = if (n[0] != 0f) floatArrayOf(0f, 1f, 0f) else floatArrayOf(1f, 0f, 0f)
        val w = floatArrayOf(n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0])
        val idx = IntArray(4)
        var i = 0
        for ((su, sw) in listOf(-1f to -1f, 1f to -1f, 1f to 1f, -1f to 1f)) {
          idx[i++] = v(
            (n[0] + u[0] * su + w[0] * sw) / 2f,
            (n[1] + u[1] * su + w[1] * sw) / 2f,
            (n[2] + u[2] * su + w[2] * sw) / 2f,
            n[0], n[1], n[2],
          )
        }
        quad(idx[0], idx[1], idx[2], idx[3])
      }
    }
  }

  companion object {
    // The flight, in seconds (same on every platform).
    const val IN_AT = 1.5f
    const val STOP_AT = 3.3f
    const val GO_AT = 5.3f
    const val GONE_AT = 7.3f
    // The team's extent, from the sleigh's back to the lead reindeer's nose.
    const val BACK = -1.15f
    const val FRONT = 6.0f
    const val LOW = -0.68f
    const val HIGH = 2.45f

    /** Each group's parent and place: sleigh, Santa, his arm, two reindeer. */
    private val GROUPS = arrayOf(
      floatArrayOf(-1f, 0f, 0f, 0f), floatArrayOf(0f, 0.15f, 0f, 0f), floatArrayOf(1f, 0.46f, 1.12f, 0f),
      floatArrayOf(0f, 2.7f, 0.3f, 0f), floatArrayOf(0f, 4.7f, 0.5f, 0f),
    )

    /** How big the team is drawn, given half the view (w, h) at its depth. */
    fun scale(w: Float, h: Float) = min(2f * w * 0.72f / (FRONT - BACK), 2f * h * 0.24f / (HIGH - LOW))

    private fun c01(x: Float) = min(1f, max(0f, x))
    private fun outCubic(x: Float) = 1f - (1f - c01(x)).pow(3)
    private fun inCubic(x: Float) = c01(x).pow(3)
    private fun smooth(x: Float): Float { val v = c01(x); return v * v * (3f - 2f * v) }

    private fun norm(x: Float, y: Float, z: Float): FloatArray {
      val l = sqrt(x * x + y * y + z * z)
      return floatArrayOf(x / l, y / l, z / l)
    }
    private val L1 = norm(6f, 10f, 12f)
    private val L2 = norm(-8f, 4f, -6f)
    private val HL = norm(L1[0], L1[1], L1[2] + 1f)

    /** m = (Ry · Rx · Rz) · scale s, no translation. */
    private fun setRot(m: FloatArray, rx: Float, ry: Float, rz: Float, s: Float) {
      val cx = cos(rx); val sx = sin(rx)
      val cy = cos(ry); val sy = sin(ry)
      val cz = cos(rz); val sz = sin(rz)
      // Rx·Rz
      val a00 = cz; val a01 = -sz; val a02 = 0f
      val a10 = cx * sz; val a11 = cx * cz; val a12 = -sx
      val a20 = sx * sz; val a21 = sx * cz; val a22 = cx
      m[0] = (cy * a00 + sy * a20) * s; m[1] = (cy * a01 + sy * a21) * s; m[2] = (cy * a02 + sy * a22) * s; m[3] = 0f
      m[4] = a10 * s; m[5] = a11 * s; m[6] = a12 * s; m[7] = 0f
      m[8] = (-sy * a00 + cy * a20) * s; m[9] = (-sy * a01 + cy * a21) * s; m[10] = (-sy * a02 + cy * a22) * s; m[11] = 0f
    }

    /** out = a ∘ b (3×4 affine). */
    private fun mul(a: FloatArray, b: FloatArray, out: FloatArray) {
      for (i in 0..2) {
        for (j in 0..3) {
          var s = if (j == 3) a[i * 4 + 3] else 0f
          for (k in 0..2) s += a[i * 4 + k] * b[k * 4 + j]
          out[i * 4 + j] = s
        }
      }
    }

    // Solids and finishes used by the table.
    private const val ELL = 0
    private const val CYL = 1
    private const val CONE = 2
    private const val TOR = 3
    private const val BOX = 4
    private const val CLOTH = 0
    private const val FUR = 1
    private const val SKIN = 2
    private const val GLOSS = 3
    private const val METAL = 4

    private fun parts(): List<PartRow> {
      val parts = ArrayList<PartRow>()
      fun P(
        g: Int, kind: Int, fin: Int, color: Int,
        sx: Double, sy: Double, sz: Double,
        x: Double, y: Double, z: Double,
        rx: Double, ry: Double, rz: Double,
      ) {
        parts += PartRow(g, kind, fin, color, sx, sy, sz, x, y, z, rx, ry, rz)
      }
      /** A rod of radius r from a to b. */
      fun ROD(
        g: Int, fin: Int, color: Int, r: Double,
        ax: Double, ay: Double, az: Double,
        bx: Double, by: Double, bz: Double,
      ) {
        val dx = bx - ax; val dy = by - ay; val dz = bz - az
        val l = sqrt(dx * dx + dy * dy + dz * dz)
        P(g, CYL, fin, color, r, l, r, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, 0.0, atan2(dz, -dx), acos(dy / l))
      }
      // ROWS:SANTA
      // The sleigh.
      P(0, BOX, GLOSS, S_SLEIGH, 2.1, 0.75, 1.15, 0.0, 0.12, 0.0, 0.0, 0.0, 0.0)
      P(0, BOX, GLOSS, S_SLEIGH, 0.28, 1.0, 1.15, -0.98, 0.6, 0.0, 0.0, 0.0, 0.12)
      P(0, BOX, GLOSS, S_SLEIGH, 0.14, 0.95, 1.15, 1.1, 0.28, 0.0, 0.0, 0.0, -0.3)
      P(0, TOR, METAL, S_GOLD, 0.2, 0.07, 0.2, 1.32, 0.62, 0.0, 1.5708, 0.0, 0.0)
      P(0, BOX, METAL, S_GOLD, 2.1, 0.07, 0.05, 0.0, 0.5, 0.59, 0.0, 0.0, 0.0)
      P(0, BOX, METAL, S_GOLD, 2.1, 0.07, 0.05, 0.0, 0.5, -0.59, 0.0, 0.0, 0.0)
      P(0, BOX, METAL, S_GOLD, 2.1, 0.06, 0.05, 0.0, -0.24, 0.59, 0.0, 0.0, 0.0)
      P(0, BOX, METAL, S_GOLD, 2.1, 0.06, 0.05, 0.0, -0.24, -0.59, 0.0, 0.0, 0.0)
      P(0, TOR, METAL, S_GOLD, 0.16, 0.035, 0.16, 0.05, 0.13, 0.59, 1.5708, 0.0, 0.0)
      P(0, TOR, METAL, S_GOLD, 0.16, 0.035, 0.16, 0.05, 0.13, -0.59, 1.5708, 0.0, 0.0)
      ROD(0, METAL, S_GOLD, 0.055, -1.2, -0.62, 0.45, 1.4, -0.62, 0.45)
      ROD(0, METAL, S_GOLD, 0.055, -1.2, -0.62, -0.45, 1.4, -0.62, -0.45)
      P(0, TOR, METAL, S_GOLD, 0.22, 0.055, 0.22, 1.4, -0.4, 0.45, 1.5708, 0.0, 0.0)
      P(0, TOR, METAL, S_GOLD, 0.22, 0.055, 0.22, 1.4, -0.4, -0.45, 1.5708, 0.0, 0.0)
      ROD(0, METAL, S_GOLD, 0.04, -0.6, -0.62, 0.45, -0.6, -0.24, 0.45)
      ROD(0, METAL, S_GOLD, 0.04, 0.6, -0.62, 0.45, 0.6, -0.24, 0.45)
      ROD(0, METAL, S_GOLD, 0.04, -0.6, -0.62, -0.45, -0.6, -0.24, -0.45)
      ROD(0, METAL, S_GOLD, 0.04, 0.6, -0.62, -0.45, 0.6, -0.24, -0.45)
      // The sack of presents behind Santa.
      P(0, ELL, CLOTH, S_SACK, 0.45, 0.5, 0.45, -0.85, 1.05, 0.0, 0.0, 0.0, 0.2)
      P(0, ELL, CLOTH, S_SACK, 0.16, 0.14, 0.16, -0.95, 1.55, 0.0, 0.0, 0.0, 0.2)
      P(0, BOX, GLOSS, S_GREEN, 0.36, 0.36, 0.36, -0.62, 1.42, 0.22, 0.2, 0.5, 0.1)
      P(0, BOX, GLOSS, S_BLUE, 0.3, 0.3, 0.3, -0.75, 1.48, -0.25, -0.2, 0.3, -0.15)
      // Reins to the reindeer.
      ROD(0, CLOTH, S_REIN, 0.025, 1.15, 0.45, 0.3, 3.25, 0.6, 0.2)
      ROD(0, CLOTH, S_REIN, 0.025, 1.15, 0.45, -0.3, 3.25, 0.6, -0.2)
      ROD(0, CLOTH, S_REIN, 0.025, 3.4, 0.35, 0.3, 5.25, 0.8, 0.2)
      ROD(0, CLOTH, S_REIN, 0.025, 3.4, 0.35, -0.3, 5.25, 0.8, -0.2)
      // Santa.
      P(1, ELL, CLOTH, S_RED, 0.62, 0.72, 0.55, 0.0, 0.75, 0.0, 0.0, 0.0, 0.0)
      P(1, CYL, GLOSS, S_BLACK, 0.61, 0.13, 0.545, 0.0, 0.55, 0.0, 0.0, 0.0, 0.0)
      P(1, BOX, METAL, S_GOLD, 0.22, 0.17, 0.05, 0.0, 0.55, 0.55, 0.0, 0.0, 0.0)
      P(1, BOX, GLOSS, S_BLACK, 0.12, 0.08, 0.02, 0.0, 0.55, 0.58, 0.0, 0.0, 0.0)
      P(1, ELL, CLOTH, S_RED, 0.3, 0.22, 0.3, -0.42, 1.12, 0.0, 0.0, 0.0, 0.4)
      P(1, ELL, CLOTH, S_RED, 0.3, 0.22, 0.3, 0.42, 1.12, 0.0, 0.0, 0.0, -0.4)
      P(1, ELL, CLOTH, S_RED, 0.16, 0.38, 0.17, -0.62, 0.82, 0.12, -0.35, 0.0, -0.25)
      P(1, TOR, FUR, S_FUR, 0.15, 0.065, 0.15, -0.71, 0.49, 0.24, -0.35, 0.0, -0.25)
      P(1, ELL, CLOTH, S_GLOVE, 0.13, 0.15, 0.12, -0.73, 0.38, 0.28, 0.0, 0.0, 0.0)
      P(1, ELL, FUR, S_FUR, 0.31, 0.26, 0.27, 0.0, 1.6, -0.06, 0.0, 0.0, 0.0)
      P(1, ELL, SKIN, S_SKIN, 0.29, 0.31, 0.28, 0.0, 1.63, 0.03, 0.0, 0.0, 0.0)
      P(1, ELL, FUR, S_FUR, 0.36, 0.36, 0.27, 0.0, 1.3, 0.12, 0.0, 0.0, 0.0)
      P(1, ELL, FUR, S_FUR, 0.24, 0.28, 0.19, 0.0, 1.05, 0.2, 0.25, 0.0, 0.0)
      P(1, ELL, FUR, S_FUR, 0.16, 0.065, 0.08, -0.11, 1.535, 0.29, 0.0, 0.0, 0.35)
      P(1, ELL, FUR, S_FUR, 0.16, 0.065, 0.08, 0.11, 1.535, 0.29, 0.0, 0.0, -0.35)
      P(1, ELL, SKIN, S_NOSE, 0.07, 0.065, 0.07, 0.0, 1.6, 0.31, 0.0, 0.0, 0.0)
      P(1, ELL, SKIN, S_CHEEK, 0.08, 0.06, 0.05, -0.15, 1.6, 0.25, 0.0, 0.0, 0.0)
      P(1, ELL, SKIN, S_CHEEK, 0.08, 0.06, 0.05, 0.15, 1.6, 0.25, 0.0, 0.0, 0.0)
      P(1, ELL, GLOSS, S_EYE, 0.035, 0.04, 0.03, -0.1, 1.69, 0.28, 0.0, 0.0, 0.0)
      P(1, ELL, GLOSS, S_EYE, 0.035, 0.04, 0.03, 0.1, 1.69, 0.28, 0.0, 0.0, 0.0)
      P(1, ELL, FUR, S_FUR, 0.09, 0.03, 0.04, -0.11, 1.775, 0.27, 0.0, 0.0, 0.2)
      P(1, ELL, FUR, S_FUR, 0.09, 0.03, 0.04, 0.11, 1.775, 0.27, 0.0, 0.0, -0.2)
      P(1, TOR, FUR, S_FUR, 0.29, 0.085, 0.29, 0.0, 1.84, -0.02, -0.18, 0.0, 0.0)
      P(1, CONE, CLOTH, S_RED, 0.28, 0.62, 0.28, 0.0, 1.86, -0.04, -0.75, 0.6, 0.0)
      P(1, ELL, FUR, S_FUR, 0.1, 0.1, 0.1, -0.25, 2.29, -0.39, 0.0, 0.0, 0.0)
      // His waving arm, from the shoulder, pointing up.
      P(2, ELL, CLOTH, S_RED, 0.16, 0.36, 0.16, 0.0, 0.3, 0.0, 0.0, 0.0, 0.0)
      P(2, TOR, FUR, S_FUR, 0.15, 0.065, 0.15, 0.0, 0.64, 0.0, 0.0, 0.0, 0.0)
      P(2, ELL, CLOTH, S_GLOVE, 0.13, 0.16, 0.11, 0.0, 0.8, 0.0, 0.0, 0.0, 0.0)
      P(2, ELL, CLOTH, S_GLOVE, 0.05, 0.08, 0.05, -0.1, 0.78, 0.03, 0.0, 0.0, 0.5)
      // END ROWS
      for (g in listOf(3, 4)) {
        // ROWS:DEER
        P(g, ELL, CLOTH, S_DEER, 0.72, 0.36, 0.32, 0.0, 0.0, 0.0, 0.0, 0.0, 0.05)
        P(g, ELL, CLOTH, S_LIGHT, 0.55, 0.22, 0.27, 0.05, -0.13, 0.0, 0.0, 0.0, 0.05)
        P(g, ELL, CLOTH, S_DEER, 0.2, 0.42, 0.19, 0.58, 0.3, 0.0, 0.0, 0.0, -0.55)
        P(g, ELL, CLOTH, S_DEER, 0.3, 0.17, 0.16, 0.9, 0.68, 0.0, 0.0, 0.0, -0.25)
        P(g, ELL, CLOTH, S_LIGHT, 0.15, 0.12, 0.13, 1.12, 0.6, 0.0, 0.0, 0.0, -0.25)
        P(g, ELL, GLOSS, S_DARK, 0.06, 0.055, 0.065, 1.25, 0.58, 0.0, 0.0, 0.0, 0.0)
        P(g, ELL, GLOSS, S_DARK, 0.035, 0.04, 0.03, 0.96, 0.75, 0.13, 0.0, 0.0, 0.0)
        P(g, ELL, GLOSS, S_DARK, 0.035, 0.04, 0.03, 0.96, 0.75, -0.13, 0.0, 0.0, 0.0)
        P(g, ELL, CLOTH, S_DEER, 0.11, 0.045, 0.05, 0.78, 0.82, 0.15, 0.5, 0.0, 0.4)
        P(g, ELL, CLOTH, S_DEER, 0.11, 0.045, 0.05, 0.78, 0.82, -0.15, -0.5, 0.0, 0.4)
        ROD(g, CLOTH, S_ANTLER, 0.03, 0.82, 0.82, 0.08, 0.7, 1.25, 0.25)
        ROD(g, CLOTH, S_ANTLER, 0.025, 0.76, 1.04, 0.17, 0.92, 1.22, 0.2)
        ROD(g, CLOTH, S_ANTLER, 0.022, 0.73, 1.15, 0.21, 0.6, 1.32, 0.27)
        ROD(g, CLOTH, S_ANTLER, 0.022, 0.7, 1.25, 0.25, 0.82, 1.4, 0.3)
        ROD(g, CLOTH, S_ANTLER, 0.03, 0.82, 0.82, -0.08, 0.7, 1.25, -0.25)
        ROD(g, CLOTH, S_ANTLER, 0.025, 0.76, 1.04, -0.17, 0.92, 1.22, -0.2)
        ROD(g, CLOTH, S_ANTLER, 0.022, 0.73, 1.15, -0.21, 0.6, 1.32, -0.27)
        ROD(g, CLOTH, S_ANTLER, 0.022, 0.7, 1.25, -0.25, 0.82, 1.4, -0.3)
        ROD(g, CLOTH, S_DEER, 0.07, 0.45, -0.18, 0.15, 0.72, -0.5, 0.15)
        ROD(g, CLOTH, S_DEER, 0.055, 0.72, -0.5, 0.15, 1.0, -0.42, 0.15)
        ROD(g, CLOTH, S_DEER, 0.07, 0.45, -0.18, -0.15, 0.72, -0.5, -0.15)
        ROD(g, CLOTH, S_DEER, 0.055, 0.72, -0.5, -0.15, 1.0, -0.42, -0.15)
        ROD(g, CLOTH, S_DEER, 0.075, -0.45, -0.18, 0.15, -0.8, -0.45, 0.15)
        ROD(g, CLOTH, S_DEER, 0.055, -0.8, -0.45, 0.15, -1.15, -0.4, 0.15)
        ROD(g, CLOTH, S_DEER, 0.075, -0.45, -0.18, -0.15, -0.8, -0.45, -0.15)
        ROD(g, CLOTH, S_DEER, 0.055, -0.8, -0.45, -0.15, -1.15, -0.4, -0.15)
        P(g, ELL, GLOSS, S_DARK, 0.07, 0.06, 0.07, 1.02, -0.42, 0.15, 0.0, 0.0, 0.0)
        P(g, ELL, GLOSS, S_DARK, 0.07, 0.06, 0.07, 1.02, -0.42, -0.15, 0.0, 0.0, 0.0)
        P(g, ELL, GLOSS, S_DARK, 0.07, 0.06, 0.07, -1.17, -0.4, 0.15, 0.0, 0.0, 0.0)
        P(g, ELL, GLOSS, S_DARK, 0.07, 0.06, 0.07, -1.17, -0.4, -0.15, 0.0, 0.0, 0.0)
        P(g, ELL, FUR, S_FUR, 0.09, 0.12, 0.08, -0.74, 0.18, 0.0, 0.0, 0.0, 0.6)
        P(g, TOR, CLOTH, S_SLEIGH, 0.2, 0.05, 0.19, 0.52, 0.22, 0.0, 0.0, 0.0, -0.55)
        P(g, ELL, METAL, S_GOLD, 0.06, 0.06, 0.06, 0.71, 0.1, 0.0, 0.0, 0.0, 0.0)
        P(g, TOR, CLOTH, S_SLEIGH, 0.345, 0.045, 0.31, 0.25, 0.0, 0.0, 0.0, 0.0, 1.5708)
        P(g, ELL, METAL, S_GOLD, 0.05, 0.05, 0.05, 0.25, 0.15, 0.3, 0.0, 0.0, 0.0)
        P(g, ELL, METAL, S_GOLD, 0.05, 0.05, 0.05, 0.25, -0.15, 0.3, 0.0, 0.0, 0.0)
        // END ROWS
      }
      return parts
    }
  }
}

// COLOURS
private const val S_RED = 0xb3121f
private const val S_FUR = 0xf7f4ee
private const val S_SKIN = 0xf0c09a
private const val S_NOSE = 0xe99a86
private const val S_CHEEK = 0xe48a78
private const val S_EYE = 0x2b1d14
private const val S_BLACK = 0x1d1d1f
private const val S_GOLD = 0xe0b040
private const val S_GLOVE = 0xf2f2f2
private const val S_SLEIGH = 0x9e1020
private const val S_SACK = 0x7a5232
private const val S_GREEN = 0x1b7f3b
private const val S_BLUE = 0x1f4fbf
private const val S_REIN = 0x5a1a12
private const val S_DEER = 0x8a5a33
private const val S_LIGHT = 0xd8b48a
private const val S_DARK = 0x3b2616
private const val S_ANTLER = 0x6b4a2b
// END COLOURS
