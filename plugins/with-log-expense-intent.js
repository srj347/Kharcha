// Expo config plugin: adds Kharcha's App Intents (plugins/ios/*.swift) to the
// main app target. App Shortcuts must live in the app target to be found by
// the Shortcuts app.
// - LogExpenseIntent.swift: "Log Expense" (Back Tap, Action Button, Siri)
// - AddBankMessageIntent.swift + BankMessageQueue.swift: "Read Bank SMS"
const fs = require('fs');
const path = require('path');
const { IOSConfig, withDangerousMod, withXcodeProject } = require('expo/config-plugins');

const SWIFT_FILES = ['LogExpenseIntent.swift', 'AddBankMessageIntent.swift', 'BankMessageQueue.swift'];

function withLogExpenseIntent(config) {
  config = withDangerousMod(config, [
    'ios',
    (modConfig) => {
      const projectName = IOSConfig.XcodeUtils.getProjectName(modConfig.modRequest.projectRoot);
      for (const file of SWIFT_FILES) {
        const source = path.join(modConfig.modRequest.projectRoot, 'plugins', 'ios', file);
        const target = path.join(modConfig.modRequest.platformProjectRoot, projectName, file);
        fs.copyFileSync(source, target);
      }
      return modConfig;
    },
  ]);

  return withXcodeProject(config, (modConfig) => {
    const projectName = IOSConfig.XcodeUtils.getProjectName(modConfig.modRequest.projectRoot);
    const project = modConfig.modResults;
    for (const file of SWIFT_FILES) {
      const filepath = `${projectName}/${file}`;
      if (!project.hasFile(filepath)) {
        IOSConfig.XcodeUtils.addBuildSourceFileToGroup({ filepath, groupName: projectName, project });
      }
    }
    return modConfig;
  });
}

module.exports = withLogExpenseIntent;
