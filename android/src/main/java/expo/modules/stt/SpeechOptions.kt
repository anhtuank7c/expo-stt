package expo.modules.stt

import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

internal class SpeechOptions : Record {
  @Field
  val locale: String? = null

  @Field
  val interimResults: Boolean = true

  @Field
  val maxAlternatives: Int = 1

  @Field
  val requiresOnDeviceRecognition: Boolean = false
}
