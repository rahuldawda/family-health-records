package dev.fhr.intake

// What a picked file is, judged from its first bytes only (security S5-A7 R2.2): never from the picker's MIME type and never from the display name. HEIC is told apart so it can be refused with its own code (R6).
internal object Sniff {
  const val PDF = "pdf"
  const val JPEG = "jpeg"
  const val PNG = "png"
  const val WEBP = "webp"
  const val HEIC = "heic"
  const val UNSUPPORTED = "unsupported_type"

  private val HEIF_BRANDS = setOf("heic", "heix", "hevc", "hevx", "heim", "heis", "hevm", "hevs", "mif1", "msf1")

  /** `head` holds the first bytes of the file (at least 12 when the file has that many). */
  fun kind(head: ByteArray, length: Int): String {
    fun at(i: Int): Int = if (i < length) head[i].toInt() and 0xff else -1
    fun text(from: Int, count: Int): String? = if (from + count <= length) String(head, from, count, Charsets.ISO_8859_1) else null
    if (text(0, 5) == "%PDF-") return PDF
    if (at(0) == 0xff && at(1) == 0xd8 && at(2) == 0xff) return JPEG
    if (at(0) == 0x89 && text(1, 3) == "PNG" && at(4) == 0x0d && at(5) == 0x0a && at(6) == 0x1a && at(7) == 0x0a) return PNG
    if (text(0, 4) == "RIFF" && text(8, 4) == "WEBP") return WEBP
    if (text(4, 4) == "ftyp") { val brand = text(8, 4); if (brand != null && brand in HEIF_BRANDS) return HEIC }
    return UNSUPPORTED
  }
}
