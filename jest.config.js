module.exports = {
  preset: "jest-expo",
  testPathIgnorePatterns: [
    "/node_modules/",
    "/vendor/",
    "/tools/",
    "/\\.agents/"
  ],
  modulePathIgnorePatterns: [
    "<rootDir>/vendor/",
    "<rootDir>/tools/",
    "<rootDir>/\\.agents/"
  ],
  moduleNameMapper: {
    // lucide-react-native >=1.17 resolves via the `react-native` export
    // condition to an .mjs file that Jest's transform doesn't cover. Pin to
    // the CJS build.
    "^lucide-react-native$": "<rootDir>/node_modules/lucide-react-native/dist/cjs/lucide-react-native.js",
  },
  transformIgnorePatterns: [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg|react-native-qrcode-svg|lucide-react-native|@noble)"
  ],
  // @testing-library/react-native v13 auto-extends Jest matchers on import,
  // so no separate extend-expect setup file is required.
};
