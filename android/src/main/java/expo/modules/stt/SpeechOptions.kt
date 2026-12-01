package expo.modules.stt

import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

internal class SpeechOptions : Record {
  @Field
  val locale: String? = null

  @Field
  val continuous: Boolean = false

  @Field
  val interimResults: Boolean = true

  @Field
  val maxAlternatives: Int = 1

  @Field
  val silenceTimeout: Double = 2000.0

  @Field
  val contextualStrings: List<String> = emptyList()

  @Field
  val punctuation: Boolean = true

  @Field
  val requiresOnDeviceRecognition: Boolean = false

  val silenceMillis get() = silenceTimeout.toLong().coerceAtLeast(0)
}
