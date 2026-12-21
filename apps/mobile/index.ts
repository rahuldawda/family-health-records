// The app's entry (package.json "main"). The log hardening comes first, so the console is quiet before Expo Router draws anything; then Expo Router's own entry.
import './src/install-release-logging.ts';
import 'expo-router/entry';
