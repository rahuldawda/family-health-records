package dev.fhr.intake

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import androidx.test.core.app.ApplicationProvider
import java.io.ByteArrayOutputStream
import java.io.File
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test

/**
 * STORY-001.copyIntake (S5-A7, security R2.4 and L-A7-3): the intake of a picked file, run on the emulator against a test ContentProvider, and the WebP-to-PNG step. Test names carry the story id
 * (a Kotlin name cannot hold a hyphen below dex 040, so STORY_001). Only invented bytes and names. The cap used here is 200 bytes so the cases are small.
 */
class STORY001CopyIntakeTest {
  private lateinit var context: Context
  private lateinit var engine: IntakeEngine
  private val uuid = Regex("^[0-9a-f-]{36}$")
  private val cap = 200L

  @Before fun setUp() {
    context = ApplicationProvider.getApplicationContext()
    engine = IntakeEngine(context)
    TestProvider.reset()
    engine.sweepInbox()
  }

  @After fun tearDown() { engine.sweepInbox(); TestProvider.reset() }

  private fun uri(key: String) = "content://fhr.test.files/cases/$key"
  private fun inboxCount() = engine.inboxDir().listFiles()?.size ?: 0
  private fun pdf(size: Int): ByteArray = ("%PDF-1.4\n").toByteArray().copyOf(size)
  private fun heic(): ByteArray = ByteArray(40).also { "\u0000\u0000\u0000\u0018ftypheic".toByteArray(Charsets.ISO_8859_1).copyInto(it) }

  // ---- copyIntake -------------------------------------------------------------------------------------------------------------------------------------------------------------------------

  @Test fun STORY_001_copyIntake_aFileOfExactlyTheCapIsCopiedToOneRandomlyNamedFile() {
    TestProvider.bytes["pdf"] = pdf(cap.toInt())
    val r = engine.copyIntake(uri("pdf"), cap)
    assertEquals(true, r["ok"])
    assertEquals(cap.toInt(), r["size"])
    assertEquals("pdf", r["kind"])
    val file = File(r["path"] as String)
    assertEquals(engine.inboxDir().canonicalFile, file.canonicalFile.parentFile)
    assertTrue("the name is a UUID with no extension: ${file.name.length} characters", uuid.matches(file.name))
    assertEquals(1, inboxCount())
  }

  @Test fun STORY_001_copyIntake_theCapPlusOneByteIsRefusedAndLeavesNoFile() {
    TestProvider.bytes["big"] = pdf((cap + 1).toInt())
    val r = engine.copyIntake(uri("big"), cap)
    assertEquals(false, r["ok"])
    assertEquals("too_large", r["code"])
    assertEquals(0, inboxCount())
  }

  @Test fun STORY_001_copyIntake_ourOwnAuthoritiesAreRefused() {
    TestProvider.bytes["pdf"] = pdf(50)
    val own = context.packageName
    for (address in listOf("content://$own.own/cases/pdf", "content://$own/cases/pdf", "content://${own.uppercase()}.own/cases/pdf")) {
      val r = engine.copyIntake(address, cap)
      assertEquals("an own authority must be refused: ${address.length} characters", false, r["ok"])
      assertEquals("unreadable", r["code"])
    }
    // our own file:// address is refused too, and nothing was left
    assertEquals("unreadable", engine.copyIntake("file://" + File(context.filesDir, "inbox").path, cap)["code"])
    assertEquals(0, inboxCount())
  }

  @Test fun STORY_001_copyIntake_aDisplayNameLikeDotDotXNeverReachesThePath() {
    TestProvider.bytes["pdf"] = pdf(60)
    TestProvider.names["pdf"] = "../x"
    val r = engine.copyIntake(uri("pdf"), cap)
    assertEquals(true, r["ok"])
    val file = File(r["path"] as String)
    assertTrue(uuid.matches(file.name))
    assertEquals(engine.inboxDir().canonicalFile, file.canonicalFile.parentFile)
    assertFalse("no file named x was made next to the inbox", File(context.filesDir, "x").exists())
    assertFalse(File(engine.inboxDir(), "x").exists())
    assertTrue("the answer holds no name", r.values.none { it.toString().contains("x") && it.toString().contains("..") })
  }

  @Test fun STORY_001_copyIntake_aPdfDeclaredAsImageJpegIsJudgedByItsBytes() {
    TestProvider.bytes["pdf"] = pdf(80)
    TestProvider.types["pdf"] = "image/jpeg"
    val r = engine.copyIntake(uri("pdf"), cap)
    assertEquals(true, r["ok"])
    assertEquals("pdf", r["kind"])
  }

  @Test fun STORY_001_copyIntake_aHeicDeclaredAsImageJpegIsRefusedAndLeavesNoFile() {
    TestProvider.bytes["heic"] = heic()
    TestProvider.types["heic"] = "image/jpeg"
    val r = engine.copyIntake(uri("heic"), cap)
    assertEquals(false, r["ok"])
    assertEquals("heic", r["code"])
    assertEquals(0, inboxCount())
  }

  @Test fun STORY_001_copyIntake_aFileOfAnotherTypeIsRefusedAndLeavesNoFile() {
    TestProvider.bytes["txt"] = "just some text, not a report".toByteArray()
    val r = engine.copyIntake(uri("txt"), cap)
    assertEquals("unsupported_type", r["code"])
    assertEquals(0, inboxCount())
  }

  @Test fun STORY_001_copyIntake_aProviderThatThrowsGivesARefusalAndLeavesNoFile() {
    val r = engine.copyIntake(uri("throw-revoked"), cap)
    assertEquals(false, r["ok"])
    assertEquals("unreadable", r["code"])
    assertEquals(0, inboxCount())
    // a missing file is the same
    assertEquals("unreadable", engine.copyIntake(uri("missing"), cap)["code"])
    assertEquals(0, inboxCount())
  }

  // ---- webpToPng --------------------------------------------------------------------------------------------------------------------------------------------------------------------------

  /** A 24 x 24 picture with opaque colours and one transparent pixel, so alpha and colour both have to survive. Pixels are what the test compares, not bytes. */
  private fun source(): Bitmap {
    val bmp = Bitmap.createBitmap(24, 24, Bitmap.Config.ARGB_8888)
    for (x in 0 until 24) for (y in 0 until 24) bmp.setPixel(x, y, (0xff shl 24) or ((x * 10) shl 16) or ((y * 10) shl 8) or ((x * y) and 0xff))
    bmp.setPixel(3, 3, 0)
    return bmp
  }

  private fun writeInbox(bytes: ByteArray): File = File(engine.inboxDir(), java.util.UUID.randomUUID().toString()).also { it.writeBytes(bytes) }

  private fun losslessWebp(): ByteArray {
    val out = ByteArrayOutputStream()
    assertTrue(source().compress(Bitmap.CompressFormat.WEBP_LOSSLESS, 100, out))
    return out.toByteArray()
  }

  private fun pixels(file: File): IntArray {
    val b = BitmapFactory.decodeFile(file.path, BitmapFactory.Options().apply { inPreferredConfig = Bitmap.Config.ARGB_8888 })
    assertNotNull("the file decodes", b)
    return IntArray(b.width * b.height).also { b.getPixels(it, 0, b.width, 0, 0, b.width, b.height) }
  }

  @Test fun STORY_001_webpToPng_aLosslessWebpComesBackAsAPngWithTheSamePixelsAndTheWebpIsGone() {
    assumeTrue("WEBP_LOSSLESS needs API 30", Build.VERSION.SDK_INT >= 30)
    val webp = writeInbox(losslessWebp())
    val before = pixels(webp)
    val r = engine.webpToPng(webp.path, 5_000_000L)
    assertEquals(true, r["ok"])
    val png = File(r["path"] as String)
    assertTrue("the PNG has a UUID name", uuid.matches(png.name))
    assertEquals(engine.inboxDir().canonicalFile, png.canonicalFile.parentFile)
    assertFalse("the WebP is gone", webp.exists())
    assertEquals(1, inboxCount())
    val head = ByteArray(8).also { png.inputStream().use { s -> s.read(it) } }
    assertEquals(Sniff.PNG, Sniff.kind(head, 8))
    assertTrue("the decoded pixels are equal", before.contentEquals(pixels(png)))
  }

  @Test fun STORY_001_webpToPng_aPathOutsideTheInboxIsRefusedAndLeavesNoNewFile() {
    assumeTrue(Build.VERSION.SDK_INT >= 30)
    val outside = File(context.cacheDir, "outside.webp").also { it.writeBytes(losslessWebp()) }
    try {
      val r = engine.webpToPng(outside.path, 5_000_000L)
      assertEquals(false, r["ok"])
      assertEquals(0, inboxCount())
      assertTrue("the file outside is untouched", outside.exists())
    } finally { outside.delete() }
  }

  @Test fun STORY_001_webpToPng_aPngOrAJpegIsRefusedAndLeavesNoNewFile() {
    for (kind in listOf(Bitmap.CompressFormat.PNG, Bitmap.CompressFormat.JPEG)) {
      val out = ByteArrayOutputStream(); source().compress(kind, 90, out)
      val file = writeInbox(out.toByteArray())
      val r = engine.webpToPng(file.path, 5_000_000L)
      assertEquals(false, r["ok"])
      assertEquals("unsupported_type", r["code"])
      assertEquals("only the file that was there", 1, inboxCount())
      file.delete()
    }
  }

  @Test fun STORY_001_webpToPng_aTruncatedWebpIsRefusedAndLeavesNoNewFile() {
    assumeTrue(Build.VERSION.SDK_INT >= 30)
    val whole = losslessWebp()
    val file = writeInbox(whole.copyOf(whole.size / 3))
    val r = engine.webpToPng(file.path, 5_000_000L)
    assertEquals(false, r["ok"])
    assertEquals("only the truncated file", 1, inboxCount())
    assertTrue(file.exists())
  }

  @Test fun STORY_001_webpToPng_aCapOfNBytesWithAPngOfNPlusOneLeavesNothingNew() {
    assumeTrue(Build.VERSION.SDK_INT >= 30)
    val webp = writeInbox(losslessWebp())
    val ok = engine.webpToPng(webp.path, 5_000_000L)
    assertEquals(true, ok["ok"])
    val pngSize = (ok["size"] as Int).toLong()
    // again from a fresh WebP, with the cap one byte too small
    val webp2 = writeInbox(losslessWebp())
    val before = inboxCount()
    val r = engine.webpToPng(webp2.path, pngSize - 1)
    assertEquals(false, r["ok"])
    assertEquals("too_large", r["code"])
    assertEquals("no new file; the WebP is still there", before, inboxCount())
    assertTrue(webp2.exists())
  }

  @Test fun STORY_001_webpToPng_aWebpThatDeclaresAHugePictureIsRefusedAndLeavesNoNewFile() {
    // a RIFF/WEBP/VP8L header declaring 16384 x 16384 (more than the decode limit) with no image data behind it: refused whichever way the decoder reports it
    val header = byteArrayOf(
      'R'.code.toByte(), 'I'.code.toByte(), 'F'.code.toByte(), 'F'.code.toByte(), 0x1a, 0, 0, 0,
      'W'.code.toByte(), 'E'.code.toByte(), 'B'.code.toByte(), 'P'.code.toByte(),
      'V'.code.toByte(), 'P'.code.toByte(), '8'.code.toByte(), 'L'.code.toByte(), 0x0d, 0, 0, 0,
      0x2f, 0xff.toByte(), 0xff.toByte(), 0xff.toByte(), 0x0f, 0, 0, 0, 0, 0)
    val file = writeInbox(header)
    val r = engine.webpToPng(file.path, 5_000_000L)
    assertEquals(false, r["ok"])
    assertEquals("only the file that was there", 1, inboxCount())
  }
}
