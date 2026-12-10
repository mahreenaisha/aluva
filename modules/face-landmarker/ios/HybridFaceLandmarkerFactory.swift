import Foundation
import NitroModules

final class HybridFaceLandmarkerFactory: HybridFaceLandmarkerFactorySpec {
  func createFaceLandmarker(options: FaceLandmarkerOptions) throws -> any HybridFaceLandmarkerSpec {
    return try HybridFaceLandmarker(options: options)
  }
}
