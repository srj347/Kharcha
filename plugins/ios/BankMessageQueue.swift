import Foundation

// A small inbox for bank SMS, kept in UserDefaults. The "Add Bank SMS" intent
// appends here without opening the app; the JS side
// (src/features/bank-sms/bank-message-queue.ts) reads it when the app is open.
//
// Each side owns one key, so they never overwrite each other:
// - this code writes `queueKey` (the messages, each with a growing `seq`);
// - JS writes `processedKey` (the highest `seq` it has finished).
// On each append, messages at or below `processedKey` are dropped.
enum BankMessageQueue {
  static let queueKey = "kharcha.bankMessages"
  static let processedKey = "kharcha.bankMessagesProcessedSeq"
  static let maxMessages = 200
  static let maxLength = 1000

  static func append(_ text: String, to defaults: UserDefaults = .standard, now: Date = Date()) {
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !trimmed.isEmpty else { return }

    let processed = defaults.integer(forKey: processedKey)
    var messages = ((defaults.array(forKey: queueKey) as? [[String: Any]]) ?? []).filter { seq(of: $0) > processed }
    let lastSeq = max(processed, messages.map(seq(of:)).max() ?? 0)

    messages.append([
      "seq": lastSeq + 1,
      "text": String(trimmed.prefix(maxLength)),
      "receivedAt": (now.timeIntervalSince1970 * 1000).rounded(),
    ])
    if messages.count > maxMessages {
      messages.removeFirst(messages.count - maxMessages)
    }
    defaults.set(messages, forKey: queueKey)
  }

  private static func seq(of message: [String: Any]) -> Int {
    (message["seq"] as? NSNumber)?.intValue ?? 0
  }
}
