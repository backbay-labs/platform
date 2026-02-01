import { ExpoConfig } from "expo/config";

const config: ExpoConfig = {
  name: "Out of Scope Mobile",
  slug: "out-of-scope-mobile",
  version: "0.1.0",
  orientation: "portrait",
  scheme: "oosmobile",
  platforms: ["ios", "android", "web"],
  jsEngine: "hermes",
  userInterfaceStyle: "dark",
  extra: {
    eas: {
      projectId: "local-placeholder"
    }
  }
};

export default config;
