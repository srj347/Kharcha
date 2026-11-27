// Prompt accuracy check against Apple's on-device Foundation Model, run on a
// Mac (macOS 26+ with Apple Intelligence). Uses the same instructions text the
// app builds (tools/eval/instructions.txt, made by build-instructions.js) and
// the same output shape, with the category limited to the category names.
//
// Run: tools/eval/run-eval.sh
import Foundation
import FoundationModels

@Generable
struct Record {
    @Guide(description: "merchant, person or item in 1 to 4 words, Title Case")
    var note: String
    @Guide(description: "amount spent in Indian rupees, 0 when not said")
    var amountRupees: Double
    @Guide(description: "true when no amount was said clearly")
    var amountUnsure: Bool
    @Guide(description: "one category name from the list", .anyOf(["Food", "Groceries", "Travel", "Shopping", "Bills", "Fun", "Health", "Other"]))
    var category: String
    @Guide(description: "true when no category clearly fits")
    var categoryUnsure: Bool
    @Guide(description: "false only when the sentence is not about spending money")
    var isExpense: Bool
}

// Same fields and order as Record, with the SMS field descriptions the app
// sends for bank SMS (src/features/bank-sms/sms-prompt.ts).
@Generable
struct SmsRecord {
    @Guide(description: "merchant, person or item in 1 to 4 words, Title Case")
    var note: String
    @Guide(description: "amount spent in Indian rupees, 0 when not said")
    var amountRupees: Double
    @Guide(description: "true when no amount was said clearly")
    var amountUnsure: Bool
    @Guide(description: "one category name from the list", .anyOf(["Food", "Groceries", "Travel", "Shopping", "Bills", "Fun", "Health", "Other"]))
    var category: String
    @Guide(description: "true when no category clearly fits")
    var categoryUnsure: Bool
    @Guide(description: "false for OTP, credit, refund, reminder, future debit, request, declined, balance, card bill payment, ATM, self transfer and offer messages")
    var isExpense: Bool
}

// Record plus the activity field, last, as the app adds it when the user has
// open activities (src/features/extract/model-extractor.ts). The names must
// match the sample activities in build-instructions.js.
@Generable
struct ActivityRecord {
    @Guide(description: "merchant, person or item in 1 to 4 words, Title Case")
    var note: String
    @Guide(description: "amount spent in Indian rupees, 0 when not said")
    var amountRupees: Double
    @Guide(description: "true when no amount was said clearly")
    var amountUnsure: Bool
    @Guide(description: "one category name from the list", .anyOf(["Food", "Groceries", "Travel", "Shopping", "Bills", "Fun", "Health", "Other"]))
    var category: String
    @Guide(description: "true when no category clearly fits")
    var categoryUnsure: Bool
    @Guide(description: "false only when the sentence is not about spending money")
    var isExpense: Bool
    @Guide(description: "activity name from the list when the sentence names it or clearly belongs to it, else None", .anyOf(["Goa Trip", "Tirupati Visit", "Fitness", "Riya's Wedding", "None"]))
    var activity: String
}

// Record plus the payment field, last, as the app adds it when the user has
// saved payment methods. The names must match PAYMENTS in build-instructions.js.
@Generable
struct PaymentRecord {
    @Guide(description: "merchant, person or item in 1 to 4 words, Title Case")
    var note: String
    @Guide(description: "amount spent in Indian rupees, 0 when not said")
    var amountRupees: Double
    @Guide(description: "true when no amount was said clearly")
    var amountUnsure: Bool
    @Guide(description: "one category name from the list", .anyOf(["Food", "Groceries", "Travel", "Shopping", "Bills", "Fun", "Health", "Other"]))
    var category: String
    @Guide(description: "true when no category clearly fits")
    var categoryUnsure: Bool
    @Guide(description: "false only when the sentence is not about spending money")
    var isExpense: Bool
    @Guide(description: "payment method from the list when the sentence says how the user paid, else None", .anyOf(["HDFC Regalia", "Axis Ace", "SBI Debit", "ICICI Savings", "GPay", "Cash", "None"]))
    var paymentMethod: String
}

// Both optional fields, in the app's order: activity, then paymentMethod.
@Generable
struct PaymentActivityRecord {
    @Guide(description: "merchant, person or item in 1 to 4 words, Title Case")
    var note: String
    @Guide(description: "amount spent in Indian rupees, 0 when not said")
    var amountRupees: Double
    @Guide(description: "true when no amount was said clearly")
    var amountUnsure: Bool
    @Guide(description: "one category name from the list", .anyOf(["Food", "Groceries", "Travel", "Shopping", "Bills", "Fun", "Health", "Other"]))
    var category: String
    @Guide(description: "true when no category clearly fits")
    var categoryUnsure: Bool
    @Guide(description: "false only when the sentence is not about spending money")
    var isExpense: Bool
    @Guide(description: "activity name from the list when the sentence names it or clearly belongs to it, else None", .anyOf(["Goa Trip", "Tirupati Visit", "Fitness", "Riya's Wedding", "None"]))
    var activity: String
    @Guide(description: "payment method from the list when the sentence says how the user paid, else None", .anyOf(["HDFC Regalia", "Axis Ace", "SBI Debit", "ICICI Savings", "GPay", "Cash", "None"]))
    var paymentMethod: String
}

// Record plus the split fields, last, as the app adds them when the Split
// feature is on (src/features/extract/model-extractor.ts).
@Generable
struct SplitRecord {
    @Guide(description: "merchant, person or item in 1 to 4 words, Title Case")
    var note: String
    @Guide(description: "amount spent in Indian rupees, 0 when not said")
    var amountRupees: Double
    @Guide(description: "true when no amount was said clearly")
    var amountUnsure: Bool
    @Guide(description: "one category name from the list", .anyOf(["Food", "Groceries", "Travel", "Shopping", "Bills", "Fun", "Health", "Other"]))
    var category: String
    @Guide(description: "true when no category clearly fits")
    var categoryUnsure: Bool
    @Guide(description: "false only when the sentence is not about spending money")
    var isExpense: Bool
    @Guide(description: "first names of the other people the cost is split with, comma separated, else None")
    var splitWith: String
    @Guide(description: "number of people who share the cost, the user too, 0 when not said")
    var splitWays: Double
    @Guide(description: "true unless the sentence says the user has no share")
    var splitIncludesMe: Bool
}

// Record with one more category the user made (CORRECTIONS in build-instructions.js).
@Generable
struct CorrectionRecord {
    @Guide(description: "merchant, person or item in 1 to 4 words, Title Case")
    var note: String
    @Guide(description: "amount spent in Indian rupees, 0 when not said")
    var amountRupees: Double
    @Guide(description: "true when no amount was said clearly")
    var amountUnsure: Bool
    @Guide(description: "one category name from the list", .anyOf(["Food", "Groceries", "Travel", "Shopping", "Bills", "Fun", "Health", "Other", "Personal Care"]))
    var category: String
    @Guide(description: "true when no category clearly fits")
    var categoryUnsure: Bool
    @Guide(description: "false only when the sentence is not about spending money")
    var isExpense: Bool
}

// Every optional field, in the app's order: activity, paymentMethod, then the split.
@Generable
struct AllRecord {
    @Guide(description: "merchant, person or item in 1 to 4 words, Title Case")
    var note: String
    @Guide(description: "amount spent in Indian rupees, 0 when not said")
    var amountRupees: Double
    @Guide(description: "true when no amount was said clearly")
    var amountUnsure: Bool
    @Guide(description: "one category name from the list", .anyOf(["Food", "Groceries", "Travel", "Shopping", "Bills", "Fun", "Health", "Other"]))
    var category: String
    @Guide(description: "true when no category clearly fits")
    var categoryUnsure: Bool
    @Guide(description: "false only when the sentence is not about spending money")
    var isExpense: Bool
    @Guide(description: "activity name from the list when the sentence names it or clearly belongs to it, else None", .anyOf(["Goa Trip", "Tirupati Visit", "Fitness", "Riya's Wedding", "None"]))
    var activity: String
    @Guide(description: "payment method from the list when the sentence says how the user paid, else None", .anyOf(["HDFC Regalia", "Axis Ace", "SBI Debit", "ICICI Savings", "GPay", "Cash", "None"]))
    var paymentMethod: String
    @Guide(description: "first names of the other people the cost is split with, comma separated, else None")
    var splitWith: String
    @Guide(description: "number of people who share the cost, the user too, 0 when not said")
    var splitWays: Double
    @Guide(description: "true unless the sentence says the user has no share")
    var splitIncludesMe: Bool
}

struct Answer {
    let note: String
    let amountRupees: Double
    let amountUnsure: Bool
    let category: String
    let isExpense: Bool
    var activity: String? = nil
    var payment: String? = nil
    var splitWith: String? = nil
    var splitWays: Double? = nil
    var splitIncludesMe: Bool? = nil
}

struct Phrase: Decodable {
    let sentence: String
    let amount: Double?
    let category: [String]?
    let expense: Bool?
    let activity: String?
    let payment: String?
    let split: [String]? // other people's names; [] for a head count only
    let ways: Int?
    let includeMe: Bool?
}

// The split the app keeps from the model's answer, with the same guards as
// readSplit in decide.ts: the sentence must say split, share or divide; each
// name must be in the sentence; a head count counts only from 2 to 20. The
// raw answer is printed too, so what the guards drop stays visible.
func words(_ text: String) -> [String] {
    text.lowercased().split(whereSeparator: { !($0.isLetter || $0.isNumber) }).map(String.init)
}

func keptSplit(_ sentence: String, _ splitWith: String, _ ways: Double) -> (names: [String], ways: Int) {
    let splitWords: Set<String> = ["split", "splitting", "share", "shared", "sharing", "divide", "divided", "ways"]
    let sentenceWords = words(sentence)
    if !sentenceWords.contains(where: { splitWords.contains($0) }) { return ([], 0) }
    var names: [String] = []
    for raw in splitWith.lowercased().replacingOccurrences(of: " and ", with: ",").replacingOccurrences(of: "&", with: ",").split(separator: ",") {
        let name = raw.trimmingCharacters(in: .whitespaces)
        let nameWords = words(name)
        if nameWords.isEmpty || ["none", "me", "i", "myself", "us", "everyone", "all"].contains(name) || names.contains(name) { continue }
        if nameWords.allSatisfy({ sentenceWords.contains($0) }) { names.append(name) }
    }
    let count = ways == ways.rounded() && ways >= 2 && ways <= 20 ? Int(ways) : 0
    return (names, count)
}

// Arguments: <folder> [instructions file] [samples file] [prompt label]
let arguments = CommandLine.arguments
let folder = URL(fileURLWithPath: arguments[1])
let instructionsFile = arguments.count > 2 ? arguments[2] : "instructions.txt"
let samplesFile = arguments.count > 3 ? arguments[3] : "phrases.json"
let label = arguments.count > 4 ? arguments[4] : "Sentence"
let mode = arguments.count > 5 ? arguments[5] : ""
let activityMode = mode == "activity" || mode == "payment-activity" || mode == "all"
let paymentMode = mode == "payment" || mode == "payment-activity" || mode == "all"
let splitMode = mode == "split" || mode == "all"
let instructions = try String(contentsOf: folder.appendingPathComponent(instructionsFile), encoding: .utf8)
let phrases = try JSONDecoder().decode([Phrase].self, from: Data(contentsOf: folder.appendingPathComponent(samplesFile)))

// Same text clean-up as the app's prompt builders.
func promptText(_ text: String) -> String {
    let single = text.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
    return single.replacingOccurrences(of: "\"", with: "'")
}

var amountRight = 0, amountTotal = 0, categoryRight = 0, categoryTotal = 0, decisionRight = 0
var activityRight = 0, activityTotal = 0, activityFalse = 0
var paymentRight = 0, paymentTotal = 0, paymentFalse = 0
var splitRight = 0, splitTotal = 0, splitFalse = 0
var latencies: [Double] = []

for phrase in phrases {
    let session = LanguageModelSession(instructions: instructions)
    let started = Date()
    do {
        let prompt = "\(label): \"\(label == "SMS" ? promptText(phrase.sentence) : phrase.sentence)\"\nRecord:"
        let options = GenerationOptions(samplingMode: .greedy)
        let r: Answer
        if mode == "corrections" {
            let c = try await session.respond(to: prompt, generating: CorrectionRecord.self, options: options).content
            r = Answer(note: c.note, amountRupees: c.amountRupees, amountUnsure: c.amountUnsure, category: c.category, isExpense: c.isExpense)
        } else if mode == "all" {
            let c = try await session.respond(to: prompt, generating: AllRecord.self, options: options).content
            r = Answer(note: c.note, amountRupees: c.amountRupees, amountUnsure: c.amountUnsure, category: c.category, isExpense: c.isExpense, activity: c.activity, payment: c.paymentMethod, splitWith: c.splitWith, splitWays: c.splitWays, splitIncludesMe: c.splitIncludesMe)
        } else if splitMode {
            let c = try await session.respond(to: prompt, generating: SplitRecord.self, options: options).content
            r = Answer(note: c.note, amountRupees: c.amountRupees, amountUnsure: c.amountUnsure, category: c.category, isExpense: c.isExpense, splitWith: c.splitWith, splitWays: c.splitWays, splitIncludesMe: c.splitIncludesMe)
        } else if mode == "payment-activity" {
            let c = try await session.respond(to: prompt, generating: PaymentActivityRecord.self, options: options).content
            r = Answer(note: c.note, amountRupees: c.amountRupees, amountUnsure: c.amountUnsure, category: c.category, isExpense: c.isExpense, activity: c.activity, payment: c.paymentMethod)
        } else if paymentMode {
            let c = try await session.respond(to: prompt, generating: PaymentRecord.self, options: options).content
            r = Answer(note: c.note, amountRupees: c.amountRupees, amountUnsure: c.amountUnsure, category: c.category, isExpense: c.isExpense, payment: c.paymentMethod)
        } else if activityMode {
            let c = try await session.respond(to: prompt, generating: ActivityRecord.self, options: options).content
            r = Answer(note: c.note, amountRupees: c.amountRupees, amountUnsure: c.amountUnsure, category: c.category, isExpense: c.isExpense, activity: c.activity)
        } else if label == "SMS" {
            let c = try await session.respond(to: prompt, generating: SmsRecord.self, options: options).content
            r = Answer(note: c.note, amountRupees: c.amountRupees, amountUnsure: c.amountUnsure, category: c.category, isExpense: c.isExpense)
        } else {
            let c = try await session.respond(to: prompt, generating: Record.self, options: options).content
            r = Answer(note: c.note, amountRupees: c.amountRupees, amountUnsure: c.amountUnsure, category: c.category, isExpense: c.isExpense)
        }
        latencies.append(Date().timeIntervalSince(started))
        var notes: [String] = []

        if phrase.expense == false {
            if !r.isExpense { decisionRight += 1 } else { notes.append("should not be an expense") }
        } else {
            if let expected = phrase.amount {
                amountTotal += 1
                if abs(r.amountRupees - expected) < 0.01 && !r.amountUnsure { amountRight += 1 } else { notes.append("amount \(r.amountRupees) unsure=\(r.amountUnsure) want \(expected)") }
            } else {
                amountTotal += 1
                if r.amountUnsure || r.amountRupees == 0 { amountRight += 1 } else { notes.append("invented amount \(r.amountRupees)") }
            }
            if let allowed = phrase.category {
                categoryTotal += 1
                if allowed.contains(r.category) { categoryRight += 1 } else { notes.append("category \(r.category) want \(allowed)") }
            }
            if r.isExpense { decisionRight += 1 } else { notes.append("marked not an expense") }
        }
        if activityMode, let got = r.activity {
            let expected = phrase.activity ?? "None"
            activityTotal += 1
            if got == expected { activityRight += 1 } else {
                notes.append("activity \(got) want \(expected)")
                if expected == "None" { activityFalse += 1 }
            }
        }
        if paymentMode, phrase.expense != false, let got = r.payment {
            let expected = phrase.payment ?? "None"
            paymentTotal += 1
            if got == expected { paymentRight += 1 } else {
                notes.append("payment \(got) want \(expected)")
                if expected == "None" { paymentFalse += 1 }
            }
        }
        if splitMode, phrase.expense != false, let got = r.splitWith, let ways = r.splitWays, let includeMe = r.splitIncludesMe {
            let kept = keptSplit(phrase.sentence, got, ways)
            let names = kept.names
            splitTotal += 1
            if let expected = phrase.split {
                let wantNames = Set(expected.map { $0.lowercased() })
                let wantMe = phrase.includeMe ?? true
                // With names, the app opens the editor only when the head count is
                // more than the named people (and the user); without names, the
                // head count must be right.
                let waysOk = expected.isEmpty ? kept.ways == (phrase.ways ?? 0) : kept.ways <= expected.count + (wantMe ? 1 : 0)
                // With no names the app opens the split editor, so includeMe is not used.
                let meOk = expected.isEmpty || includeMe == wantMe
                if Set(names) == wantNames && waysOk && meOk { splitRight += 1 } else {
                    notes.append("split \(names) ways=\(kept.ways) me=\(includeMe) want \(expected) ways=\(phrase.ways.map(String.init) ?? "-") me=\(wantMe)")
                }
            } else if names.isEmpty && kept.ways == 0 {
                splitRight += 1
            } else {
                splitFalse += 1
                notes.append("split \(names) ways=\(kept.ways) where none was said")
            }
        }
        let mark = notes.isEmpty ? "ok  " : "MISS"
        let activityText = (r.activity.map { " [\($0)]" } ?? "") + (r.payment.map { " {\($0)}" } ?? "") + (r.splitWith.map { " <\($0) /\(r.splitWays ?? 0) me=\(r.splitIncludesMe ?? true)>" } ?? "")
        print("\(mark) \(phrase.sentence) -> ₹\(r.amountRupees) \(r.category)\(activityText) \"\(r.note)\" \(notes.joined(separator: "; "))")
    } catch {
        print("ERR  \(phrase.sentence): \(error)")
    }
}

func percent(_ a: Int, _ b: Int) -> String { b == 0 ? "-" : String(format: "%.0f%%", Double(a) / Double(b) * 100) }
let sorted = latencies.sorted()
let median = sorted.isEmpty ? 0 : sorted[sorted.count / 2]
print("")
print("amount:   \(amountRight)/\(amountTotal) \(percent(amountRight, amountTotal))")
print("category: \(categoryRight)/\(categoryTotal) \(percent(categoryRight, categoryTotal))")
print("expense?: \(decisionRight)/\(phrases.count) \(percent(decisionRight, phrases.count))")
if activityMode {
    print("activity: \(activityRight)/\(activityTotal) \(percent(activityRight, activityTotal)) (\(activityFalse) set where none was said)")
}
if paymentMode {
    print("payment:  \(paymentRight)/\(paymentTotal) \(percent(paymentRight, paymentTotal)) (\(paymentFalse) set where none was said)")
}
if splitMode {
    print("split:    \(splitRight)/\(splitTotal) \(percent(splitRight, splitTotal)) (\(splitFalse) set where none was said)")
}
print(String(format: "median latency: %.2f s", median))
