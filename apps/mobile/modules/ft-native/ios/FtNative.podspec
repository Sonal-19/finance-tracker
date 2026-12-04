Pod::Spec.new do |s|
  s.name           = 'FtNative'
  s.version        = '1.0.0'
  s.summary        = 'Finance Tracker: Live Activities and the session shared with extensions'
  s.author         = 'Finance Tracker'
  s.homepage       = 'https://ft.u4.lol'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '17.0' }
  s.source         = { git: '' }
  s.static_framework = true
  s.swift_version  = '5.9'
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'ActivityKit', 'WidgetKit', 'Security'
  s.source_files   = '**/*.swift'
end
