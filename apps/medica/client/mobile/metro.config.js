const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

// Watch all files in the monorepo
config.watchFolders = [workspaceRoot];

// Let Metro know where to resolve packages from - mobile first!
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(workspaceRoot, "node_modules"),
];

// Force resolution of React ecosystem from mobile's node_modules
const mobileModules = path.resolve(projectRoot, "node_modules");
config.resolver.extraNodeModules = new Proxy(
  {
    react: path.resolve(mobileModules, "react"),
    "react-native": path.resolve(mobileModules, "react-native"),
    "react/jsx-runtime": path.resolve(mobileModules, "react/jsx-runtime"),
    "react/jsx-dev-runtime": path.resolve(mobileModules, "react/jsx-dev-runtime"),
  },
  {
    get: (target, name) => {
      if (target.hasOwnProperty(name)) {
        return target[name];
      }
      // Fall back to mobile node_modules, then root
      const mobilePath = path.resolve(mobileModules, name);
      const rootPath = path.resolve(workspaceRoot, "node_modules", name);
      try {
        require.resolve(mobilePath);
        return mobilePath;
      } catch {
        return rootPath;
      }
    },
  }
);

// Block the root React to prevent version conflicts
config.resolver.blockList = [
  new RegExp(`^${escapeRegExp(workspaceRoot)}/node_modules/react/.*$`),
  new RegExp(`^${escapeRegExp(workspaceRoot)}/node_modules/react-dom/.*$`),
];

function escapeRegExp(string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

module.exports = config;
