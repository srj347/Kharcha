// Checks plugins/ios/BankMessageQueue.swift on the Mac.
// Run: tools/native-tests/run.sh
import Foundation

var failures = 0
func check(_ condition: Bool, _ message: String) {
  if condition { print("ok   \(message)") } else { failures += 1; print("FAIL \(message)") }
}

let suite = "kharcha.tests.\(UUID().uuidString)"
let defaults = UserDefaults(suiteName: suite)!
defer { defaults.removePersistentDomain(forName: suite) }
func queue() -> [[String: Any]] { (defaults.array(forKey: BankMessageQueue.queueKey) as? [[String: Any]]) ?? [] }
func seqs() -> [Int] { queue().map { ($0["seq"] as! NSNumber).intValue } }

BankMessageQueue.append("  Rs.450 debited to swiggy@ybl  ", to: defaults, now: Date(timeIntervalSince1970: 1_800_000_000))
check(seqs() == [1], "first message gets seq 1")
check(queue().first?["text"] as? String == "Rs.450 debited to swiggy@ybl", "text is trimmed")
check((queue().first?["receivedAt"] as? NSNumber)?.doubleValue == 1_800_000_000_000, "receivedAt is in milliseconds")

BankMessageQueue.append("   ", to: defaults)
check(seqs() == [1], "blank text is ignored")

BankMessageQueue.append("second", to: defaults)
BankMessageQueue.append("third", to: defaults)
check(seqs() == [1, 2, 3], "seq grows")

// JS finished up to seq 2 (it writes a Double).
defaults.set(2.0, forKey: BankMessageQueue.processedKey)
BankMessageQueue.append("fourth", to: defaults)
check(seqs() == [3, 4], "processed messages are dropped on the next append")

defaults.set(4.0, forKey: BankMessageQueue.processedKey)
BankMessageQueue.append("fifth", to: defaults)
check(seqs() == [5], "seq continues after the queue empties")

for index in 0..<250 { BankMessageQueue.append("bulk \(index)", to: defaults) }
check(queue().count == BankMessageQueue.maxMessages, "queue keeps at most \(BankMessageQueue.maxMessages)")
check(queue().last?["text"] as? String == "bulk 249", "newest message is kept")

BankMessageQueue.append(String(repeating: "x", count: 5000), to: defaults)
check((queue().last?["text"] as? String)?.count == BankMessageQueue.maxLength, "long text is cut")

print(failures == 0 ? "\nall passed" : "\n\(failures) failed")
exit(failures == 0 ? 0 : 1)
