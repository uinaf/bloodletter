import { execFileSync } from "node:child_process";
import { appendFileSync, writeFileSync } from "node:fs";
import { analyzeCommits } from "@semantic-release/commit-analyzer";
import { generateNotes } from "@semantic-release/release-notes-generator";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const { GITHUB_OUTPUT, GITHUB_REPOSITORY, GITHUB_SHA } = process.env;
const gitHead = git("rev-parse", "HEAD");
if (gitHead !== GITHUB_SHA) throw new Error("Unexpected checkout");
const gitTag = git("tag", "--merged", "HEAD", "--sort=-version:refname", "--list", "v*").split("\n")[0];
if (gitTag && !/^v\d+\.\d+\.\d+$/.test(gitTag)) throw new Error(`Unexpected tag: ${gitTag}`);
const commits = git("log", "-z", "--format=%H%x00%cI%x00%B", gitTag ? `${gitTag}..HEAD` : "HEAD")
  .split("\0").slice(0, -1);
const context = {
  commits: [],
  cwd: import.meta.dirname,
  lastRelease: gitTag ? { gitTag, version: gitTag.slice(1) } : {},
  logger: console,
  options: { repositoryUrl: `https://github.com/${GITHUB_REPOSITORY}` },
};
for (let i = 0; i < commits.length; i += 3) {
  context.commits.push({ hash: commits[i], committerDate: new Date(commits[i+1]), message: commits[i+2].trim() });
}
const preset = "conventionalcommits";
const type = await analyzeCommits({ preset, releaseRules: [{ breaking: true, release: "minor" }] }, context);
if (type) {
  const [major, minor, patch] = (context.lastRelease.version ?? "0.0.0").split(".").map(Number);
  const version = { major: [major + 1, 0, 0], minor: [major, minor + 1, 0], patch: [major, minor, patch + 1] }[type].join(".");
  const nextRelease = { type, version, gitHead, gitTag: `v${version}` };
  writeFileSync("notes.md", await generateNotes({ preset }, { ...context, nextRelease }));
  appendFileSync(GITHUB_OUTPUT, `version=${version}\n`);
}
