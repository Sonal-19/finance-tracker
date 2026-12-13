package lol.u4.ft.ftnative.receipts

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.net.Uri
import androidx.exifinterface.media.ExifInterface
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStream
import java.util.UUID
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Receipt photos on Android, mirroring ReceiptKit.swift: saved upright as
 * JPEG under filesDir/receipts (the same folder expo-file-system's
 * `Paths.document` gives JS), read with ML Kit, paper found from the pixels
 * (the web app's method), flattened with a perspective matrix.
 */
object ReceiptFiles {
  const val MAX_SIDE = 2560

  fun folder(ctx: Context): File = File(ctx.filesDir, "receipts").apply { mkdirs() }

  private const val MAX_PDF_BYTES = 10L * 1024 * 1024

  /** A picked PDF copied as `<uuid>--<its name>.pdf` (≤ 10 MB), like one
   * shared in, so `localPdfName` shows its name. */
  fun copyPdf(ctx: Context, uri: Uri): Map<String, Any> {
    val name = ctx.contentResolver.query(
      uri, arrayOf(android.provider.OpenableColumns.DISPLAY_NAME), null, null, null,
    )?.use { c -> if (c.moveToFirst()) c.getString(0) else null } ?: "Receipt"
    val base = name.removeSuffix(".pdf").removeSuffix(".PDF")
      .replace(Regex("[^A-Za-z0-9_-]+"), "_").trim('_').take(60).ifEmpty { "Receipt" }
    val out = File(folder(ctx), "${UUID.randomUUID()}--$base.pdf")
    ctx.contentResolver.openInputStream(uri)?.use { input ->
      out.outputStream().use { input.copyTo(it) }
    } ?: throw IllegalArgumentException("Couldn't open that file")
    if (out.length() > MAX_PDF_BYTES) {
      out.delete()
      throw IllegalArgumentException("That PDF is over 10 MB, the most an entry can attach.")
    }
    return mapOf("uri" to Uri.fromFile(out).toString(), "width" to 0, "height" to 0, "size" to out.length())
  }

  /** A saved photo's file now; found again by name if the path moved. */
  fun resolve(ctx: Context, uri: String): File? {
    val path = Uri.parse(uri).path ?: return null
    val f = File(path)
    if (f.exists()) return f
    val moved = File(folder(ctx), f.name)
    return if (moved.exists()) moved else null
  }

  private fun open(ctx: Context, uri: String): InputStream =
    if (uri.startsWith("content:")) {
      ctx.contentResolver.openInputStream(Uri.parse(uri))
        ?: throw IllegalArgumentException("Couldn't open that photo")
    } else {
      FileInputStream(resolve(ctx, uri) ?: File(Uri.parse(uri).path ?: uri))
    }

  /** Decoded upright (EXIF applied), at most about 2×MAX_SIDE before scaling. */
  fun decode(ctx: Context, uri: String, maxSide: Int = MAX_SIDE): Bitmap {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    open(ctx, uri).use { BitmapFactory.decodeStream(it, null, bounds) }
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0)
      throw IllegalArgumentException("That file isn't a photo")
    var sample = 1
    while (max(bounds.outWidth, bounds.outHeight) / (sample * 2) >= maxSide) sample *= 2
    val opts = BitmapFactory.Options().apply {
      inSampleSize = sample
      inPreferredConfig = Bitmap.Config.ARGB_8888
    }
    val bmp = open(ctx, uri).use { BitmapFactory.decodeStream(it, null, opts) }
      ?: throw IllegalArgumentException("That file isn't a photo")
    val orientation = try {
      open(ctx, uri).use {
        ExifInterface(it).getAttributeInt(
          ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
      }
    } catch (_: Exception) {
      ExifInterface.ORIENTATION_NORMAL
    }
    val m = Matrix()
    when (orientation) {
      ExifInterface.ORIENTATION_ROTATE_90 -> m.postRotate(90f)
      ExifInterface.ORIENTATION_ROTATE_180 -> m.postRotate(180f)
      ExifInterface.ORIENTATION_ROTATE_270 -> m.postRotate(270f)
      ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> m.postScale(-1f, 1f)
      ExifInterface.ORIENTATION_FLIP_VERTICAL -> m.postScale(1f, -1f)
      ExifInterface.ORIENTATION_TRANSPOSE -> { m.postRotate(90f); m.postScale(-1f, 1f) }
      ExifInterface.ORIENTATION_TRANSVERSE -> { m.postRotate(270f); m.postScale(-1f, 1f) }
      else -> return bmp
    }
    val out = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true)
    if (out !== bmp) bmp.recycle()
    return out
  }

  /** Scaled to MAX_SIDE, saved as JPEG; the ReceiptImage JS expects. */
  fun save(ctx: Context, image: Bitmap): Map<String, Any> {
    val k = min(1.0, MAX_SIDE.toDouble() / max(image.width, image.height).coerceAtLeast(1))
    val bmp = if (k < 1.0) {
      Bitmap.createScaledBitmap(
        image, (image.width * k).roundToInt(), (image.height * k).roundToInt(), true)
    } else image
    val file = File(folder(ctx), "${UUID.randomUUID()}.jpg")
    FileOutputStream(file).use { bmp.compress(Bitmap.CompressFormat.JPEG, 85, it) }
    val result = mapOf(
      "uri" to Uri.fromFile(file).toString(),
      "width" to bmp.width,
      "height" to bmp.height,
      "size" to file.length().toInt(),
    )
    if (bmp !== image) bmp.recycle()
    return result
  }

  fun prepare(ctx: Context, uri: String): Map<String, Any> {
    val bmp = decode(ctx, uri)
    try {
      return save(ctx, bmp)
    } finally {
      bmp.recycle()
    }
  }

  /** Pages of one long receipt, one under the other at the same width. */
  fun stitch(pages: List<Bitmap>): Bitmap {
    if (pages.size == 1) return pages[0]
    val width = min(pages.maxOf { it.width }, MAX_SIDE)
    val heights = pages.map { (it.height * width.toDouble() / it.width).roundToInt() }
    val out = Bitmap.createBitmap(width, heights.sum(), Bitmap.Config.ARGB_8888)
    val canvas = Canvas(out)
    canvas.drawColor(Color.WHITE)
    var y = 0
    val paint = Paint(Paint.FILTER_BITMAP_FLAG)
    pages.forEachIndexed { i, page ->
      canvas.drawBitmap(page, null, android.graphics.Rect(0, y, width, y + heights[i]), paint)
      y += heights[i]
    }
    return out
  }

  fun remove(ctx: Context, uri: String) {
    val f = resolve(ctx, uri) ?: return
    if (f.canonicalPath.startsWith(folder(ctx).canonicalPath)) f.delete()
  }

  fun sweep(ctx: Context, keep: List<String>) {
    val kept = keep.mapNotNull { Uri.parse(it).lastPathSegment }.toSet()
    folder(ctx).listFiles()?.forEach { if (it.name !in kept) it.delete() }
  }
}

object ReceiptOcr {
  private val client by lazy { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }

  /** Words with [left, top, right, bottom] boxes (0–1), like Vision's. */
  fun read(ctx: Context, uri: String): Map<String, Any> {
    val bmp = ReceiptFiles.decode(ctx, uri)
    try {
      val text = Tasks.await(client.process(InputImage.fromBitmap(bmp, 0)))
      val w = bmp.width.toDouble()
      val h = bmp.height.toDouble()
      val words = mutableListOf<Map<String, Any>>()
      var line = 0
      for (block in text.textBlocks) {
        for (l in block.lines) {
          for (e in l.elements) {
            val r = e.boundingBox ?: continue
            words.add(
              mapOf(
                "text" to e.text,
                "box" to listOf(
                  (r.left / w).coerceIn(0.0, 1.0),
                  (r.top / h).coerceIn(0.0, 1.0),
                  (r.right / w).coerceIn(0.0, 1.0),
                  (r.bottom / h).coerceIn(0.0, 1.0),
                ),
                "line" to line,
              ))
          }
          line++
        }
      }
      return mapOf(
        "width" to bmp.width,
        "height" to bmp.height,
        "words" to words,
        "engine" to "text",
      )
    } finally {
      bmp.recycle()
    }
  }

  /**
   * Quarter turns clockwise that make the photo upright (0 when it already
   * is). ML Kit reads sideways text almost as well as upright text, so
   * (unlike Vision on iOS) comparing how much is read at each turn can't
   * tell them apart; it reports each line's angle instead. The angles vote,
   * weighted by letters; a turn wins only with a clear majority. Upside-down
   * text often reads as noise at 0°, so 0 vs 180° is still settled by
   * reading both ways.
   */
  fun uprightTurns(ctx: Context, uri: String): Int {
    val small = ReceiptFiles.decode(ctx, uri, maxSide = 1280)
    try {
      val text = Tasks.await(client.process(InputImage.fromBitmap(small, 0)))
      val votes = DoubleArray(4)
      for (b in text.textBlocks) for (l in b.lines) {
        val letters = l.text.count { it.isLetterOrDigit() }
        if (letters < 3) continue
        // angle: the line's rotation, degrees clockwise from horizontal.
        val turn = Math.floorMod((-l.angle / 90f).roundToInt(), 4)
        votes[turn] += letters * l.confidence.toDouble().coerceIn(0.1, 1.0)
      }
      val total = votes.sum()
      val best = votes.indices.maxByOrNull { votes[it] } ?: 0
      if (total >= 20 && best != 0 && votes[best] >= total * 0.6) return best

      // Upright or upside down: whichever way reads more, clearly.
      fun score(bmp: Bitmap) = Tasks.await(client.process(InputImage.fromBitmap(bmp, 0)))
        .textBlocks.sumOf { b ->
          b.lines.sumOf { l ->
            l.elements.sumOf { e ->
              e.text.count { it.isLetterOrDigit() } * e.confidence.toDouble()
            }
          }
        }
      val flipped = Bitmap.createBitmap(
        small, 0, 0, small.width, small.height, Matrix().apply { postRotate(180f) }, true)
      try {
        val up = score(small)
        val down = score(flipped)
        return if (down >= 20 && down > up * 1.6) 2 else 0
      } finally {
        flipped.recycle()
      }
    } finally {
      small.recycle()
    }
  }
}

object ReceiptCrop {
  private const val SMALL = 256

  private fun otsu(hist: IntArray, total: Int): Int {
    var sum = 0.0
    for (i in 0 until 256) sum += i * hist[i].toDouble()
    var sumB = 0.0
    var wB = 0
    var best = 0.0
    var at = 128
    for (i in 0 until 256) {
      wB += hist[i]
      if (wB == 0) continue
      val wF = total - wB
      if (wF == 0) break
      sumB += i * hist[i].toDouble()
      val mB = sumB / wB
      val mF = (sum - sumB) / wF
      val between = wB.toDouble() * wF * (mB - mF) * (mB - mF)
      if (between > best) {
        best = between
        at = i
      }
    }
    return at
  }

  private fun area(q: List<DoubleArray>): Double {
    var s = 0.0
    for (i in q.indices) {
      val a = q[i]
      val b = q[(i + 1) % q.size]
      s += a[0] * b[1] - b[0] * a[1]
    }
    return abs(s) / 2
  }

  private fun isConvex(q: List<DoubleArray>): Boolean {
    var sign = 0
    for (i in 0 until 4) {
      val a = q[i]
      val b = q[(i + 1) % 4]
      val c = q[(i + 2) % 4]
      val z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])
      if (z == 0.0) continue
      val s = if (z > 0) 1 else -1
      if (sign == 0) sign = s else if (s != sign) return false
    }
    return sign != 0
  }

  /**
   * The paper: the largest bright, unsaturated patch on a small copy, its
   * corners the points furthest towards each corner (the web app's
   * `paperQuad`, `apps/web/src/components/scan/crop.ts`). Corners as
   * [tlx, tly, trx, try, brx, bry, blx, bly], 0–1; null when no patch looks
   * like a sheet.
   */
  fun detect(ctx: Context, uri: String): List<Double>? {
    val full = ReceiptFiles.decode(ctx, uri, maxSide = 1024)
    val k = SMALL.toDouble() / max(full.width, full.height)
    val w = max(8, (full.width * k).roundToInt())
    val h = max(8, (full.height * k).roundToInt())
    val small = Bitmap.createScaledBitmap(full, w, h, true)
    if (small !== full) full.recycle()
    val px = IntArray(w * h)
    small.getPixels(px, 0, w, 0, 0, w, h)
    small.recycle()

    val n = w * h
    val score = IntArray(n)
    val hist = IntArray(256)
    for (i in 0 until n) {
      val c = px[i]
      val r = (c shr 16) and 0xff
      val g = (c shr 8) and 0xff
      val b = c and 0xff
      val lum = 0.299 * r + 0.587 * g + 0.114 * b
      val sat = max(r, max(g, b)) - min(r, min(g, b))
      val s = (lum - sat * 0.6).roundToInt().coerceIn(0, 255)
      score[i] = s
      hist[s]++
    }
    val thr = otsu(hist, n)
    val mask = BooleanArray(n) { score[it] > thr }

    val label = IntArray(n)
    val stack = IntArray(n)
    var bestId = 0
    var bestSize = 0
    var id = 0
    for (s in 0 until n) {
      if (!mask[s] || label[s] != 0) continue
      id++
      var top = 0
      stack[top++] = s
      label[s] = id
      var size = 0
      while (top > 0) {
        val i = stack[--top]
        size++
        val x = i % w
        fun push(j: Int) {
          if (!mask[j] || label[j] != 0) return
          label[j] = id
          stack[top++] = j
        }
        if (x > 0) push(i - 1)
        if (x < w - 1) push(i + 1)
        if (i >= w) push(i - w)
        if (i < w * (h - 1)) push(i + w)
      }
      if (size > bestSize) {
        bestSize = size
        bestId = id
      }
    }
    if (bestId == 0 || bestSize < n * 0.08) return null

    var tl = intArrayOf(w, h)
    var tr = intArrayOf(0, h)
    var br = intArrayOf(0, 0)
    var bl = intArrayOf(w, 0)
    var touches = 0
    for (i in 0 until n) {
      if (label[i] != bestId) continue
      val x = i % w
      val y = i / w
      if (x == 0 || y == 0 || x == w - 1 || y == h - 1) touches++
      if (x + y < tl[0] + tl[1]) tl = intArrayOf(x, y)
      if (x - y > tr[0] - tr[1]) tr = intArrayOf(x, y)
      if (x + y > br[0] + br[1]) br = intArrayOf(x, y)
      if (y - x > bl[1] - bl[0]) bl = intArrayOf(x, y)
    }
    val q = listOf(tl, tr, br, bl).map {
      doubleArrayOf(((it[0] + 0.5) / w).coerceIn(0.0, 1.0), ((it[1] + 0.5) / h).coerceIn(0.0, 1.0))
    }
    val cover = area(q)
    if (!isConvex(q) || cover < 0.1 || cover > 0.97) return null
    if (bestSize / (cover * n) < 0.82) return null
    if (touches > (w + h) * 0.6) return null
    return q.flatMap { listOf(it[0], it[1]) }
  }

  /**
   * The photo turned `turns` quarter turns clockwise, then the four corners
   * (0–1 on the turned photo, clockwise from top-left) flattened into an
   * upright rectangle and saved like any receipt photo.
   */
  fun crop(ctx: Context, uri: String, quad: List<Double>, turns: Int): Map<String, Any> {
    require(quad.size == 8) { "A crop needs four corners" }
    val src = ReceiptFiles.decode(ctx, uri)
    val t = ((turns % 4) + 4) % 4
    val turned = if (t == 0) src else Bitmap.createBitmap(
      src, 0, 0, src.width, src.height, Matrix().apply { postRotate(90f * t) }, true)
    if (turned !== src) src.recycle()
    val w = turned.width.toFloat()
    val h = turned.height.toFloat()
    val p = FloatArray(8) { i -> (quad[i] * if (i % 2 == 0) w else h).toFloat() }
    fun d(a: Int, b: Int) = hypot(p[a * 2] - p[b * 2], p[a * 2 + 1] - p[b * 2 + 1])
    var outW = (d(0, 1) + d(3, 2)) / 2
    var outH = (d(0, 3) + d(1, 2)) / 2
    val k = min(1f, ReceiptFiles.MAX_SIDE / max(outW, outH).coerceAtLeast(1f))
    outW *= k
    outH *= k
    val ow = outW.roundToInt()
    val oh = outH.roundToInt()
    if (ow < 8 || oh < 8) {
      turned.recycle()
      throw IllegalArgumentException("That crop is too small")
    }
    val dst = floatArrayOf(0f, 0f, ow.toFloat(), 0f, ow.toFloat(), oh.toFloat(), 0f, oh.toFloat())
    val m = Matrix()
    if (!m.setPolyToPoly(p, 0, dst, 0, 4)) {
      turned.recycle()
      throw IllegalArgumentException("Couldn't flatten that crop")
    }
    val out = Bitmap.createBitmap(ow, oh, Bitmap.Config.ARGB_8888)
    Canvas(out).apply {
      drawColor(Color.WHITE)
      drawBitmap(turned, m, Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG))
    }
    turned.recycle()
    try {
      return ReceiptFiles.save(ctx, out)
    } finally {
      out.recycle()
    }
  }
}
