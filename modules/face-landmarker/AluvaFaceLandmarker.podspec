require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

Pod::Spec.new do |s|
  s.name         = "AluvaFaceLandmarker"
  s.version      = package["version"]
  s.summary      = package["description"]
  s.homepage     = package["homepage"]
  s.license      = package["license"]
  s.authors      = package["author"]

  s.platforms    = { :ios => "16.0" }
  s.source       = { :git => "https://github.com/aluva/aluva.git", :tag => "#{s.version}" }

  s.source_files = [
    "ios/**/*.{swift}",
    "ios/**/*.{m,mm}",
  ]
  # Copied into the main app bundle so Bundle.main can find it offline.
  s.resources = ["assets/face_landmarker.task"]
  s.frameworks = ["AVFoundation"]

  load "nitrogen/generated/ios/AluvaFaceLandmarker+autolinking.rb"
  add_nitrogen_files(s)

  s.dependency "MediaPipeTasksVision", "1.0.1"
  s.dependency "VisionCamera"
  s.dependency "React-jsi"
  s.dependency "React-callinvoker"
  install_modules_dependencies(s)
end
