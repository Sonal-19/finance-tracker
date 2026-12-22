Pod::Spec.new do |s|
  s.name           = 'FtNative'
  s.version        = '1.0.0'
  s.summary        = 'SpentOwl native features: one Expo module per folder (see README.md)'
  s.author         = 'Finance Tracker'
  s.homepage       = 'https://spentowl.com'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '18.0' }
  s.source         = { git: '' }
  s.static_framework = true
  s.swift_version  = '5.9'
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'ActivityKit', 'WidgetKit', 'Security', 'Vision', 'VisionKit', 'PhotosUI', 'CoreImage', 'AudioToolbox', 'Network', 'SceneKit', 'AuthenticationServices'
  s.libraries      = 'sqlite3' # FtKv: one-time move out of expo-sqlite
  s.weak_frameworks = 'FoundationModels'
  s.source_files   = '**/*.swift'
  # The "saved" chimes (scripts/make-sounds.ts) and the festival scenes'
  # tunes (scripts/festive-sounds.ts, SceneTune.swift), copied into the app bundle.
  s.resources      = ['Sounds/*.{wav,m4a}']
end
