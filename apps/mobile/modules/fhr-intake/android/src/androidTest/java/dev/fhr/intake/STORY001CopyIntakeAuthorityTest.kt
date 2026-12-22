package dev.fhr.intake

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test

/** STORY-001.copyIntake (S5-A7 security L-A7-1): the own-authority check reads the authority after parsing, so a user prefix ("0@"), a port, upper case or an encoded "@" cannot hide our own provider. Invented addresses only. */
class STORY001CopyIntakeAuthorityTest {
  private lateinit var context: Context
  private lateinit var engine: IntakeEngine
  private val cap = 200L

  @Before fun setUp() {
    context = ApplicationProvider.getApplicationContext()
    engine = IntakeEngine(context)
    TestProvider.reset()
    engine.sweepInbox()
  }

  @After fun tearDown() { engine.sweepInbox(); TestProvider.reset() }

  @Test fun STORY_001_copyIntake_aUserPrefixOrPortCannotHideOurOwnAuthority() {
    TestProvider.bytes["pdf"] = ("%PDF-1.4\n").toByteArray().copyOf(50)
    val own = context.packageName
    for (address in listOf("content://0@$own.own/cases/pdf", "content://12@$own.own/cases/pdf", "content://0@$own/cases/pdf", "content://x%400@$own.own/cases/pdf", "content://$own.own:80/cases/pdf", "content://0@${own.uppercase()}.own/cases/pdf")) {
      val r = engine.copyIntake(address, cap)
      assertEquals("an own authority behind a prefix or port must be refused: ${address.length} characters", false, r["ok"])
      assertEquals("unreadable", r["code"])
    }
    assertEquals(0, engine.inboxDir().listFiles()?.size ?: 0)
  }
}
