const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// The calculations (risk, target, time series) are the website's own files,
// so the two can never disagree on a figure. They live outside this folder:
// Metro has to watch them, and to look for packages here.
config.watchFolders = [path.resolve(__dirname, '../frontend/src/lib')];
config.resolver.nodeModulesPaths = [path.resolve(__dirname, 'node_modules')];

module.exports = config;
