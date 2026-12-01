module.exports = {
  dependencies: {
    // Only iOS uses it: see scenes/safeArea.tsx.
    'react-native-safe-area-context': { platforms: { android: null } },
  },
};
