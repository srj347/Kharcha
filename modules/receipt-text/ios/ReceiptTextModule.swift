import ExpoModulesCore
import ImageIO
import Vision

// Reads the printed text of a photo on the device with Apple Vision. Returns
// each piece of text with its box, as fractions of the photo from the top
// left. The app groups the boxes into lines (src/features/bills/receipt-parser.ts).
public class ReceiptTextModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ReceiptText")

    // Vision is slow on a large photo, so this runs off the main thread.
    AsyncFunction("recognize") { (uri: String) -> [[String: Any]] in
      guard let url = URL(string: uri),
            let source = CGImageSourceCreateWithURL(url as CFURL, nil),
            let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else {
        throw ReceiptImageException(uri)
      }
      let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any]
      let orientation = (properties?[kCGImagePropertyOrientation] as? UInt32).flatMap { CGImagePropertyOrientation(rawValue: $0) } ?? .up

      let request = VNRecognizeTextRequest()
      request.recognitionLevel = .accurate
      // Item names and amounts are not words of a language: correction
      // changes them.
      request.usesLanguageCorrection = false
      request.recognitionLanguages = ["en-US"]
      try VNImageRequestHandler(cgImage: image, orientation: orientation).perform([request])

      return (request.results ?? []).compactMap { observation in
        guard let candidate = observation.topCandidates(1).first else { return nil }
        let box = observation.boundingBox // origin at the bottom left
        return ["text": candidate.string, "x": box.minX, "y": 1 - box.maxY, "width": box.width, "height": box.height]
      }
    }
  }
}

internal final class ReceiptImageException: GenericException<String> {
  override var reason: String {
    "Could not open the photo at \(param)"
  }
}
