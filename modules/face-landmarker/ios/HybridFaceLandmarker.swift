import Foundation
import MediaPipeTasksVision
import NitroModules
import UIKit
import VisionCamera

final class HybridFaceLandmarker: HybridFaceLandmarkerSpec {
  private let landmarker: MediaPipeTasksVision.FaceLandmarker
  private let ids: [Int]
  private let matrixOffset: Int
  private let payloadSize: Int
  private let activeDelegate: FaceLandmarkerDelegate
  private var lastTimestampMs = 0

  var delegate: FaceLandmarkerDelegate { activeDelegate }

  init(options: FaceLandmarkerOptions) throws {
    ids = options.landmarkIds.map { Int($0) }
    matrixOffset = 3 + ids.count * 3
    payloadSize = matrixOffset + 16

    guard let modelPath = Bundle.main.path(forResource: "face_landmarker", ofType: "task") else {
      throw RuntimeError.error(withMessage: "face_landmarker.task is missing from the app bundle")
    }

    func make(_ delegate: MediaPipeTasksVision.Delegate) throws -> MediaPipeTasksVision.FaceLandmarker {
      let mp = MediaPipeTasksVision.FaceLandmarkerOptions()
      mp.baseOptions.modelAssetPath = modelPath
      mp.baseOptions.delegate = delegate
      mp.runningMode = .video
      mp.numFaces = 1
      mp.minFaceDetectionConfidence = Float(options.minFaceDetectionConfidence)
      mp.minFacePresenceConfidence = Float(options.minFacePresenceConfidence)
      mp.minTrackingConfidence = Float(options.minTrackingConfidence)
      mp.outputFaceBlendshapes = false
      mp.outputFacialTransformationMatrixes = true
      return try MediaPipeTasksVision.FaceLandmarker(options: mp)
    }

    if options.delegate == .gpu, let gpu = try? make(.GPU) {
      landmarker = gpu
      activeDelegate = .gpu
    } else {
      landmarker = try make(.CPU)
      activeDelegate = .cpu
    }
    super.init()
  }

  func detect(frame: any HybridFrameSpec) throws -> [Double] {
    var out = [Double](repeating: 0, count: payloadSize)
    guard let nativeFrame = frame as? any NativeFrame, let sampleBuffer = nativeFrame.sampleBuffer else {
      return out
    }
    let orientation = frame.orientation.toUIImageOrientation(isMirrored: frame.isMirrored)
    let image = try MPImage(sampleBuffer: sampleBuffer, orientation: orientation)

    var timestamp = Int(CACurrentMediaTime() * 1000)
    if timestamp <= lastTimestampMs { timestamp = lastTimestampMs + 1 }
    lastTimestampMs = timestamp

    let started = CACurrentMediaTime()
    let result = try landmarker.detect(videoFrame: image, timestampInMilliseconds: timestamp)
    out[1] = (CACurrentMediaTime() - started) * 1000

    let width = Double(frame.width)
    let height = Double(frame.height)
    let sideways = orientation == .left || orientation == .right || orientation == .leftMirrored || orientation == .rightMirrored
    if width > 0 && height > 0 {
      out[2] = sideways ? height / width : width / height
    }

    guard let landmarks = result.faceLandmarks.first, landmarks.count > (ids.max() ?? 0) else {
      return out
    }
    out[0] = 1
    for (i, id) in ids.enumerated() {
      let p = landmarks[id]
      out[3 + i * 3] = Double(p.x)
      out[3 + i * 3 + 1] = Double(p.y)
      out[3 + i * 3 + 2] = Double(p.z)
    }
    if let matrix = result.facialTransformationMatrixes.first {
      let count = min(16, matrix.rows * matrix.columns)
      for k in 0..<count {
        out[matrixOffset + k] = Double(matrix.data[k])
      }
    }
    return out
  }
}

private extension CameraOrientation {
  func toUIImageOrientation(isMirrored: Bool) -> UIImage.Orientation {
    switch self {
    case .up: return isMirrored ? .upMirrored : .up
    case .down: return isMirrored ? .downMirrored : .down
    case .left: return isMirrored ? .leftMirrored : .left
    case .right: return isMirrored ? .rightMirrored : .right
    }
  }
}
