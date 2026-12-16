Pod::Spec.new do |s|
  s.name           = 'ReceiptText'
  s.version        = '1.0.0'
  s.summary        = 'Reads the text of a bill photo with Apple Vision.'
  s.description    = 'Reads the text of a bill photo with Apple Vision, on the device.'
  s.license        = 'UNLICENSED'
  s.author         = 'Kharcha'
  s.homepage       = 'https://github.com/expo/expo'
  s.platforms      = {
    :ios => '26.0'
  }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
