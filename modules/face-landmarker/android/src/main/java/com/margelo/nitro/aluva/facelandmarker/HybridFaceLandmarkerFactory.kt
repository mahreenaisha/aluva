package com.margelo.nitro.aluva.facelandmarker

import androidx.annotation.Keep
import com.facebook.proguard.annotations.DoNotStrip

@DoNotStrip
@Keep
class HybridFaceLandmarkerFactory : HybridFaceLandmarkerFactorySpec() {
  @DoNotStrip
  @Keep
  override fun createFaceLandmarker(options: FaceLandmarkerOptions): HybridFaceLandmarkerSpec {
    return HybridFaceLandmarker(options)
  }
}
