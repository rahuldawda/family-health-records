package dev.fhr.pdf

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.EOFException
import java.util.zip.InflaterInputStream
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/** What is asked for one picture (STORY-126, ADR-015): how its bytes are packed, its size, and the size and quality of the new one. Nothing is done for numbers outside these limits. */
internal class PictureSpec private constructor(
  val jpeg: Boolean, val predictor: Int, val width: Int, val height: Int, val channels: Int, val toWidth: Int, val toHeight: Int, val quality: Int,
) {
  companion object {
    private const val MAX_PIXELS = 40_000_000L // SETTINGS.maxPixels of packages/core/src/pdf/shrink.ts
    private const val MAX_SIDE = 16_384 // SETTINGS.maxSide

    fun of(n: IntArray?): PictureSpec? {
      if (n == null || n.size != 8) return null
      val (kind, predictor, width, height, channels) = n
      val toWidth = n[5]
      val toHeight = n[6]
      val quality = n[7]
      val good = (kind == 0 || kind == 1) && (predictor == 1 || predictor == 2 || predictor in 10..15) && width in 1..MAX_SIDE && height in 1..MAX_SIDE && width.toLong() * height <= MAX_PIXELS &&
        (channels == 1 || channels == 3) && toWidth in 1..width && toHeight in 1..height && quality in 1..95
      return if (good) PictureSpec(kind == 0, predictor, width, height, channels, toWidth, toHeight, quality) else null
    }
  }
}

// The Android half of packages/core/src/pdf/picture-rows.ts: the same resizing and the same check, with Android's own JPEG decoder and encoder. Runs in the isolated service only. Every sample is a pixel
// of three colours here (a grey one has three equal ones), because Bitmap.compress writes no grey JPEG.
internal object PictureWork {
  private const val ROWS = 64
  private const val TILE = 32
  private const val MAX_TILE_SHIFT = 10.0
  private const val MAX_MEAN_SHIFT = 5.0

  /** The new JPEG, or null when the picture cannot be read or the new one is not what was meant. */
  fun shrink(bytes: ByteArray, spec: PictureSpec): ByteArray? {
    val pixels = (if (spec.jpeg) fromJpeg(bytes, spec) else fromFlate(bytes, spec)) ?: return null
    val out = ByteArrayOutputStream()
    val small = Bitmap.createBitmap(pixels, spec.toWidth, spec.toHeight, Bitmap.Config.ARGB_8888)
    small.setHasAlpha(false)
    val written = small.compress(Bitmap.CompressFormat.JPEG, spec.quality, out)
    small.recycle()
    if (!written) return null
    val jpeg = out.toByteArray()
    val back = open(jpeg, 1) ?: return null
    try {
      if (back.width != spec.toWidth || back.height != spec.toHeight) return null
      return if (looksSame(pixels, back)) jpeg else null
    } finally {
      back.recycle()
    }
  }

  private fun open(jpeg: ByteArray, sample: Int): Bitmap? {
    val options = BitmapFactory.Options()
    options.inScaled = false
    options.inSampleSize = sample
    options.inPreferredConfig = Bitmap.Config.ARGB_8888
    return BitmapFactory.decodeByteArray(jpeg, 0, jpeg.size, options)
  }

  private fun fromJpeg(bytes: ByteArray, spec: PictureSpec): IntArray? {
    val bounds = BitmapFactory.Options()
    bounds.inJustDecodeBounds = true
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
    if (bounds.outWidth != spec.width || bounds.outHeight != spec.height || bounds.outMimeType != "image/jpeg") return null
    // a picture of more than twice the size is opened at a half, a quarter: the decoder averages it itself, and it takes that much less memory
    var sample = 1
    while (spec.width / (sample * 2) >= spec.toWidth && spec.height / (sample * 2) >= spec.toHeight) sample *= 2 // never below the new size
    val bitmap = open(bytes, sample) ?: return null
    try {
      if (bitmap.width < spec.toWidth || bitmap.height < spec.toHeight) return null
      val resizer = Resizer(bitmap.width, bitmap.height, spec.toWidth, spec.toHeight)
      val rows = IntArray(bitmap.width * ROWS)
      var y = 0
      while (y < bitmap.height) {
        val count = min(ROWS, bitmap.height - y)
        bitmap.getPixels(rows, 0, bitmap.width, 0, y, bitmap.width, count)
        for (r in 0 until count) resizer.take(rows, r * bitmap.width)
        y += count
      }
      return resizer.done()
    } finally {
      bitmap.recycle()
    }
  }

  /** Packed rows of samples, with the differences between pixels undone (PDF predictors 1, 2 and 10 to 15). Nothing after the last row is opened. */
  private fun fromFlate(bytes: ByteArray, spec: PictureSpec): IntArray? {
    val n = spec.channels
    val size = spec.width * n
    var above = ByteArray(size)
    var own = ByteArray(size)
    val row = IntArray(spec.width)
    val resizer = Resizer(spec.width, spec.height, spec.toWidth, spec.toHeight)
    try {
      DataInputStream(InflaterInputStream(ByteArrayInputStream(bytes))).use { stream ->
        for (y in 0 until spec.height) {
          val filter = if (spec.predictor >= 10) stream.readUnsignedByte() else if (spec.predictor == 2) 1 else 0
          if (filter > 4) return null
          stream.readFully(own)
          if (filter != 0) for (i in 0 until size) {
            val left = if (i >= n) own[i - n].toInt() and 255 else 0
            val up = above[i].toInt() and 255
            val guess = when (filter) {
              1 -> left
              2 -> up
              3 -> (left + up) shr 1
              else -> {
                val corner = if (i >= n) above[i - n].toInt() and 255 else 0
                val p = left + up - corner
                val a = abs(p - left)
                val b = abs(p - up)
                val c = abs(p - corner)
                if (a <= b && a <= c) left else if (b <= c) up else corner
              }
            }
            own[i] = (own[i] + guess).toByte()
          }
          for (x in 0 until spec.width) {
            val r = own[x * n].toInt() and 255
            row[x] = if (n == 1) OPAQUE or (r * 0x010101) else OPAQUE or (r shl 16) or ((own[x * n + 1].toInt() and 255) shl 8) or (own[x * n + 2].toInt() and 255)
          }
          resizer.take(row, 0)
          val swap = above
          above = own
          own = swap
        }
      }
    } catch (e: EOFException) {
      return null
    }
    return resizer.done()
  }

  /** The average colour of every tile of 32 by 32 pixels, and of the whole, is that of the picture that was meant. */
  private fun looksSame(want: IntArray, got: Bitmap): Boolean {
    val width = got.width
    val height = got.height
    val rows = IntArray(width * TILE)
    var whole = 0.0
    var tiles = 0
    var top = 0
    while (top < height) {
      val count = min(TILE, height - top)
      got.getPixels(rows, 0, width, 0, top, width, count)
      var left = 0
      while (left < width) {
        val right = min(width, left + TILE)
        for (shift in intArrayOf(16, 8, 0)) {
          var sum = 0L
          for (y in 0 until count) for (x in left until right) sum += ((want[(top + y) * width + x] shr shift) and 255) - ((rows[y * width + x] shr shift) and 255)
          val off = abs(sum.toDouble()) / (count * (right - left))
          if (off > MAX_TILE_SHIFT) return false
          whole += off
          tiles++
        }
        left = right
      }
      top += count
    }
    return whole / tiles <= MAX_MEAN_SHIFT
  }

  const val OPAQUE = 0xff shl 24
}

/** For each of `to` new pixels in a line of `from` old ones: the first old pixel it looks at, and how much it takes of each (Lanczos with three lobes, as in picture-rows.ts). */
private class Taps(from: Int, to: Int) {
  val first = IntArray(to)
  val start = IntArray(to + 1)
  val weights: FloatArray

  init {
    val step = from.toDouble() / to
    val wide = LOBES * step
    val all = FloatArray(to * (2 * ceil(wide).toInt() + 2))
    var n = 0
    for (x in 0 until to) {
      val centre = (x + 0.5) * step
      val a = max(0, ceil(centre - wide - 0.5).toInt())
      val b = min(from - 1, floor(centre + wide - 0.5).toInt())
      first[x] = a
      start[x] = n
      var sum = 0.0
      for (k in a..b) {
        val v = (k + 0.5 - centre) / step
        val w = sinc(v) * sinc(v / LOBES)
        all[n++] = w.toFloat()
        sum += w
      }
      for (k in start[x] until n) all[k] = (all[k] / sum).toFloat()
    }
    start[to] = n
    weights = all.copyOf(n)
  }

  private fun sinc(v: Double): Double = if (v == 0.0) 1.0 else sin(PI * v) / (PI * v)

  companion object {
    const val LOBES = 3
  }
}

/** Takes the rows of a picture from the top and makes it smaller. Only the new rows that are being filled are held. */
internal class Resizer(private val width: Int, private val height: Int, private val toWidth: Int, private val toHeight: Int) {
  private val out = IntArray(toWidth * toHeight)
  private val across = Taps(width, toWidth)
  private val down = Taps(height, toHeight)
  private val row = FloatArray(toWidth * 3)
  private val held = Array(OPEN) { FloatArray(toWidth * 3) }
  private var y = 0
  private var line = 0

  /** The next row of the picture, from `from` in `pixels`. */
  fun take(pixels: IntArray, from: Int) {
    if (y >= height) return
    for (x in 0 until toWidth) {
      var r = 0f
      var g = 0f
      var b = 0f
      var at = from + across.first[x]
      for (k in across.start[x] until across.start[x + 1]) {
        val p = pixels[at++]
        val w = across.weights[k]
        r += ((p shr 16) and 255) * w
        g += ((p shr 8) and 255) * w
        b += (p and 255) * w
      }
      row[3 * x] = r
      row[3 * x + 1] = g
      row[3 * x + 2] = b
    }
    // the new rows that this old one is part of: the first of them is done when this was its last
    var l = line
    while (l < toHeight && down.first[l] <= y) {
      val sum = held[l % OPEN]
      val k = down.start[l] + y - down.first[l]
      val w = down.weights[k]
      for (i in row.indices) sum[i] += row[i] * w
      if (k == down.start[l + 1] - 1) {
        for (x in 0 until toWidth) out[l * toWidth + x] = PictureWork.OPAQUE or (sample(sum[3 * x]) shl 16) or (sample(sum[3 * x + 1]) shl 8) or sample(sum[3 * x + 2])
        sum.fill(0f)
        line = l + 1
      }
      l++
    }
    y++
  }

  private fun sample(v: Float): Int = if (v <= 0f) 0 else if (v >= 255f) 255 else (v + 0.5f).toInt()

  fun done(): IntArray? = if (y == height && line == toHeight) out else null

  private companion object {
    const val OPEN = 2 * Taps.LOBES + 2
  }
}
