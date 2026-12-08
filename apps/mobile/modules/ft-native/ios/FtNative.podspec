Pod::Spec.new do |s|
  s.name           = 'FtNative'
  s.version        = '1.0.0'
  s.summary        = 'Finance Tracker: Live Activities, the session shared with extensions, on-device receipt scanning'
  s.author         = 'Finance Tracker'
  s.homepage       = 'https://spentowl.com'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '18.0' }
  s.source         = { git: '' }
  s.static_framework = true
  s.swift_version  = '5.9'
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'ActivityKit', 'WidgetKit', 'Security', 'Vision', 'VisionKit', 'PhotosUI', 'CoreImage', 'AudioToolbox'
  s.weak_frameworks = 'FoundationModels'
  s.source_files   = '**/*.swift'
  # The "saved" chimes (scripts/make-sounds.ts), copied into the app bundle.
  s.resources      = ['sounds/*.wav']
end
