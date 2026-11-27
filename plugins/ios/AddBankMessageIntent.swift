import AppIntents
import Foundation

// "Read Bank SMS": hands one bank SMS to Kharcha without opening the app. Used
// from a Shortcuts personal automation (Automation › Message › Message
// Contains "spent", "sent" or "debited" › Run Immediately). Kharcha reads the queued SMS with
// the on-device model the next time it is open (BankMessageQueue.swift).
// Shortcuts finds the action by this type name, not by its title, so keep the
// name: renaming it breaks the automations that users already made.
@available(iOS 26.0, *)
struct AddBankMessageIntent: AppIntent {
  static let title: LocalizedStringResource = "Read Bank SMS"
  static let description = IntentDescription(
    "Gives a bank SMS to Kharcha. Kharcha adds the expense the next time you open it."
  )
  static let supportedModes: IntentModes = .background

  @Parameter(title: "Message", description: "The text of the bank SMS.")
  var message: String

  static var parameterSummary: some ParameterSummary {
    Summary("Read \(\.$message) with Kharcha")
  }

  func perform() async throws -> some IntentResult {
    BankMessageQueue.append(message)
    return .result()
  }
}
