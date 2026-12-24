/** @type {import('next').NextConfig} */
const path = require("path");

module.exports = {
  output: "export",
  basePath: process.env.NEXT_PUBLIC_BASE_PATH,
  assetPrefix: process.env.NEXT_PUBLIC_BASE_PATH,
  sassOptions: {
    includePaths: [path.join(__dirname, "styles")],
    silenceDeprecations: ["import", "global-builtin"],
    // Bootstrap uses older Sass features; hide warnings from its files only
    quietDeps: true,
  },
  reactStrictMode: true,
  // Stop `next dev` from writing an AGENTS.md file into the repo
  agentRules: false,
  experimental: { agentUpgrade: false },
  images: {
    unoptimized: true,
  },
};
