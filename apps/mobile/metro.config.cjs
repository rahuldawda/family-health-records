// expo/metro-config detects the pnpm workspace root itself (Expo monorepo guide, SDK 52+),
// so no watchFolders or nodeModulesPaths are needed. Babel needs no config file: Expo's default
// (babel-preset-expo) applies when none exists.
const { getDefaultConfig } = require('expo/metro-config');

module.exports = getDefaultConfig(__dirname);
