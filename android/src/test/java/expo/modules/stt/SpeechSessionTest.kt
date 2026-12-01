package expo.modules.stt

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

// Keep in sync with SpeechSession-test.ts and SpeechSessionTests.swift.
class SpeechSessionTest {
  private val log = mutableListOf<String>()
  private val started = listOf("resolved", "start")

  private fun session(interimResults: Boolean = true, continuous: Boolean = false) = SpeechSession(
    interimResults,
    continuous,
    object : SpeechSessionDelegate {
      override fun emit(event: SpeechEvent) {
        log += when (event) {
          is SpeechEvent.Start -> "start"
          is SpeechEvent.Result ->
            "result:${event.alternatives.first()}:${if (event.isFinal) "final" else "interim"}"
          is SpeechEvent.Error -> "error:${event.code.value}"
          is SpeechEvent.End -> "end:${event.reason}"
        }
      }

      override fun onStarted() {
        log += "resolved"
      }

      override fun onStartFailed(code: SpeechErrorCode, message: String) {
        log += "rejected:${code.value}"
      }

      override fun onNextSegment() {
        log += "next"
      }

      override fun onClosed() {
        log += "closed"
      }
    }
  )

  @Test
  fun `completes with a final result`() {
    val session = session()
    session.started()
    session.result(listOf("a"), false)
    session.result(listOf("a b"), true)
    assertEquals(
      started + listOf("result:a:interim", "closed", "result:a b:final", "end:completed"),
      log
    )
  }

  @Test
  fun `hides interim results but still promotes them`() {
    val session = session(interimResults = false)
    session.started()
    session.result(listOf("a"), false)
    session.finish()
    assertEquals(started + listOf("closed", "result:a:final", "end:completed"), log)
  }

  @Test
  fun `starts implicitly when a result comes first`() {
    session().result(listOf("a"), false)
    assertEquals(started + "result:a:interim", log)
  }

  @Test
  fun `rejects without events when it fails before starting`() {
    session().fail(SpeechErrorCode.NETWORK, "")
    session().fail(SpeechErrorCode.NO_SPEECH, "")
    assertEquals(listOf("closed", "rejected:network", "closed", "rejected:no-speech"), log)
  }

  @Test
  fun `rejects when cancelled before starting`() {
    session().apply { requestStop() }.started()
    session().apply { abort() }.started()
    assertEquals(listOf("closed", "rejected:aborted", "closed", "rejected:aborted"), log)
  }

  @Test
  fun `emits error before end`() {
    val session = session()
    session.started()
    session.fail(SpeechErrorCode.NETWORK, "")
    assertEquals(started + listOf("closed", "error:network", "end:error"), log)
  }

  @Test
  fun `reports silence as no-speech`() {
    val session = session()
    session.started()
    session.result(listOf(" "), true)
    assertEquals(started + listOf("closed", "error:no-speech", "end:error"), log)
  }

  @Test
  fun `completes silently when stopped without speech`() {
    val session = session()
    session.started()
    assertTrue(session.requestStop())
    session.fail(SpeechErrorCode.NO_SPEECH, "")
    assertEquals(started + listOf("closed", "end:completed"), log)
  }

  @Test
  fun `keeps the last hypothesis when the recognizer reports no-speech`() {
    val session = session(interimResults = false)
    session.started()
    session.result(listOf("a"), false)
    session.fail(SpeechErrorCode.NO_SPEECH, "")
    assertEquals(started + listOf("closed", "result:a:final", "end:completed"), log)
  }

  @Test
  fun `drops the result when aborted`() {
    val session = session(interimResults = false)
    session.started()
    session.result(listOf("a"), false)
    session.abort()
    assertEquals(started + listOf("closed", "end:aborted"), log)
  }

  @Test
  fun `ignores everything after the end`() {
    val session = session()
    session.started()
    session.abort()
    val before = log.toList()
    session.started()
    session.result(listOf("late"), true)
    session.fail(SpeechErrorCode.NETWORK, "")
    session.finish()
    session.abort()
    assertFalse(session.requestStop())
    assertEquals(before, log)
  }

  @Test
  fun `only stops once`() {
    val session = session()
    session.started()
    assertTrue(session.requestStop())
    assertFalse(session.requestStop())
  }

  @Test
  fun `continues with the next phrase`() {
    val session = session(interimResults = false, continuous = true)
    session.started()
    session.result(listOf("a"), true)
    session.result(listOf("b"), false)
    assertTrue(session.requestStop())
    session.finish()
    assertEquals(
      started + listOf("result:a:final", "next", "closed", "result:b:final", "end:completed"),
      log
    )
  }

  @Test
  fun `continues through silence`() {
    val session = session(continuous = true)
    session.started()
    session.fail(SpeechErrorCode.NO_SPEECH, "")
    assertEquals(started + "next", log)
  }

  @Test
  fun `ends a continuous session on an error`() {
    val session = session(continuous = true)
    session.started()
    session.fail(SpeechErrorCode.NETWORK, "")
    assertEquals(started + listOf("closed", "error:network", "end:error"), log)
  }
}
