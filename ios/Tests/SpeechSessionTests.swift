import XCTest

@testable import ExpoStt

// Keep in sync with SpeechSession-test.ts and SpeechSessionTest.kt.
final class SpeechSessionTests: XCTestCase {
  private var log: [String] = []
  private let started = ["resolved", "start"]

  private func makeSession(interimResults: Bool = true, continuous: Bool = false) -> SpeechSession {
    SpeechSession(
      interimResults: interimResults,
      continuous: continuous,
      delegate: SpeechSessionDelegate(
        emit: { event in
          switch event {
          case .start:
            self.log.append("start")
          case .result(let alternatives, let isFinal, _):
            self.log.append("result:\(alternatives[0]):\(isFinal ? "final" : "interim")")
          case .error(let code, _):
            self.log.append("error:\(code.rawValue)")
          case .end(let reason):
            self.log.append("end:\(reason)")
          }
        },
        onStarted: { self.log.append("resolved") },
        onStartFailed: { code, _ in self.log.append("rejected:\(code.rawValue)") },
        onNextSegment: { self.log.append("next") },
        onClosed: { self.log.append("closed") }
      )
    )
  }

  func testCompletesWithFinalResult() {
    let session = makeSession()
    session.started()
    session.result(["a"], isFinal: false)
    session.result(["a b"], isFinal: true)
    XCTAssertEqual(
      log,
      started + ["result:a:interim", "closed", "result:a b:final", "end:completed"]
    )
  }

  func testHidesInterimResultsButStillPromotesThem() {
    let session = makeSession(interimResults: false)
    session.started()
    session.result(["a"], isFinal: false)
    session.finish()
    XCTAssertEqual(log, started + ["closed", "result:a:final", "end:completed"])
  }

  func testStartsImplicitlyWhenResultComesFirst() {
    makeSession().result(["a"], isFinal: false)
    XCTAssertEqual(log, started + ["result:a:interim"])
  }

  func testRejectsWithoutEventsWhenFailingBeforeStarting() {
    makeSession().fail(.network, "")
    makeSession().fail(.noSpeech, "")
    XCTAssertEqual(log, ["closed", "rejected:network", "closed", "rejected:no-speech"])
  }

  func testRejectsWhenCancelledBeforeStarting() {
    let stopped = makeSession()
    XCTAssertFalse(stopped.requestStop())
    stopped.started()
    let aborted = makeSession()
    aborted.abort()
    aborted.started()
    XCTAssertEqual(log, ["closed", "rejected:aborted", "closed", "rejected:aborted"])
  }

  func testEmitsErrorBeforeEnd() {
    let session = makeSession()
    session.started()
    session.fail(.network, "")
    XCTAssertEqual(log, started + ["closed", "error:network", "end:error"])
  }

  func testReportsSilenceAsNoSpeech() {
    let session = makeSession()
    session.started()
    session.result([" "], isFinal: true)
    XCTAssertEqual(log, started + ["closed", "error:no-speech", "end:error"])
  }

  func testCompletesSilentlyWhenStoppedWithoutSpeech() {
    let session = makeSession()
    session.started()
    XCTAssertTrue(session.requestStop())
    session.fail(.noSpeech, "")
    XCTAssertEqual(log, started + ["closed", "end:completed"])
  }

  func testKeepsLastHypothesisOnNoSpeech() {
    let session = makeSession(interimResults: false)
    session.started()
    session.result(["a"], isFinal: false)
    session.fail(.noSpeech, "")
    XCTAssertEqual(log, started + ["closed", "result:a:final", "end:completed"])
  }

  func testDropsResultWhenAborted() {
    let session = makeSession(interimResults: false)
    session.started()
    session.result(["a"], isFinal: false)
    session.abort()
    XCTAssertEqual(log, started + ["closed", "end:aborted"])
  }

  func testIgnoresEverythingAfterEnd() {
    let session = makeSession()
    session.started()
    session.abort()
    let before = log
    session.started()
    session.result(["late"], isFinal: true)
    session.fail(.network, "")
    session.finish()
    session.abort()
    XCTAssertFalse(session.requestStop())
    XCTAssertEqual(log, before)
  }

  func testOnlyStopsOnce() {
    let session = makeSession()
    session.started()
    XCTAssertTrue(session.requestStop())
    XCTAssertFalse(session.requestStop())
  }

  func testContinuesWithNextPhrase() {
    let session = makeSession(interimResults: false, continuous: true)
    session.started()
    session.result(["a"], isFinal: true)
    session.result(["b"], isFinal: false)
    XCTAssertTrue(session.requestStop())
    session.finish()
    XCTAssertEqual(
      log,
      started + ["result:a:final", "next", "closed", "result:b:final", "end:completed"]
    )
  }

  func testContinuesThroughSilence() {
    let session = makeSession(continuous: true)
    session.started()
    session.fail(.noSpeech, "")
    XCTAssertEqual(log, started + ["next"])
  }

  func testEndsContinuousSessionOnError() {
    let session = makeSession(continuous: true)
    session.started()
    session.fail(.network, "")
    XCTAssertEqual(log, started + ["closed", "error:network", "end:error"])
  }
}
