import AppIntents
import Foundation

// "Log Expense": opens Kharcha on the Add tab, which starts listening at once.
// Shows up in the Shortcuts app with no setup, so it can be assigned to
// Back Tap (Settings › Accessibility › Touch › Back Tap) or the Action Button.
//
// OpenURLIntent only accepts universal links, so a kharcha:// URL is refused
// on a device. Instead iOS opens the app, and this intent leaves a time stamp
// in UserDefaults; the JS side (src/features/shortcut/shortcut-request.ts)
// reads it and goes to the Add tab.
@available(iOS 26.0, *)
struct LogExpenseIntent: AppIntent {
  static let title: LocalizedStringResource = "Log Expense"
  static let description = IntentDescription("Opens Kharcha ready to hear an expense, like “spent 500 on Swiggy”.")
  static let supportedModes: IntentModes = .foreground

  @MainActor
  func perform() async throws -> some IntentResult {
    UserDefaults.standard.set(Date().timeIntervalSince1970, forKey: "kharcha.shortcutRequestedAt")
    return .result()
  }
}

@available(iOS 26.0, *)
struct KharchaShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: LogExpenseIntent(),
      phrases: [
        "Log expense in \(.applicationName)",
        "Add expense in \(.applicationName)",
        "Log an expense with \(.applicationName)",
      ],
      shortTitle: "Log Expense",
      systemImageName: "indianrupeesign.circle"
    )
  }
}
