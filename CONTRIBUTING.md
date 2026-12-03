# Contributing to the eCourier Node.js SDK

Thank you for helping. Use Node.js 22 or later, and install the development dependencies with `npm ci`.

## Running the tests

```sh
npm test
```

The command checks formatting, builds the strict TypeScript declarations, runs ESLint, compiles the README's examples, and runs the SDK's own tests. Those tests use local servers on loopback and never call the eCourier API. One of them installs the packed package into a temporary project, from the npm cache where it can. `npm run format` applies Prettier.

The limit of two minutes in the test command is for a whole test file on Node.js 22, and for each test on later versions. Keep it above what the slowest file takes on a slow machine: the packaging test builds and installs the package.

## The conformance fixtures

Every eCourier SDK is also tested against a shared set of conformance fixtures, which make each public method behave the same in every language. The fixtures are kept in a repository of eCourier's own and are not part of this one.

- Without them, `npm test` runs everything else, and its last line says that the fixtures were not run. The checks on a pull request run this way too, so that a pull request from a fork gets a real result.
- A maintainer runs the fixtures before a change is merged, and again before a release.

So a pull request can pass here and still need a change once a maintainer has run the fixtures. They will say what failed.

## For maintainers

A maintainer has a checkout of the fixtures, and a lock file that names the commit of them this SDK implements. Neither is committed here. Two variables name them:

```sh
CONFORMANCE_DIR=<the checkout> CONFORMANCE_LOCK=<the lock file> npm test
```

`npm test` then runs the fixtures as its last step and ends with a count of them. With `CONFORMANCE_DIR` set, the command fails where the fixtures or the lock file are missing, so a pass means that they ran. When the lock file holds a commit, the fixture run refuses a checkout that is at another commit or has changes.

## Pull requests

The notes of a release are made from the pull requests since the last one, by their titles. So give a pull request a title that says what changes for a caller, in the SDK's public names. Where a change breaks a caller, say in the description what the caller does about it.

`SECURITY.md` is the same in every eCourier SDK. Propose a change to it in an issue, and not in a pull request here.

## Releasing

A maintainer makes a release by publishing a release on GitHub. That starts the workflow that publishes the package.

1. Pin the reviewed commit of the fixtures in the lock file. The lock file also names the platform release the SDK was built against. While it names none, there is no release.
2. Run the command under "For maintainers", on every supported Node.js line you can. Nothing on GitHub runs the fixtures.
3. On GitHub, draft a release on `master` with the new tag `v<version>`. Let GitHub generate its notes, which lists the pull requests since the last release. Add the platform release and the commit from the lock file, and say that the footer of the eCourier portal shows the release that is running, so that a reader can find it. Then publish the release.

The workflow `publish.yml` runs when the release is published. It runs the SDK's own tests on every supported Node.js line, takes the version from the tag, and publishes the package to npm with provenance.

There is no changelog file: the notes of the releases are the changelog. Edit them where a caller needs more than the titles say.

The version is not set in the repository. `package.json`, `package-lock.json`, and `src/version.ts` hold the placeholder `0.0.0`, and a test fails when they differ. The workflow writes the release's version into the package it publishes.

A release that GitHub marks as a prerelease, or whose version is such as `1.2.0-rc.1`, is published to npm under `next` and not `latest`.

The workflow needs one thing set up once: an npm trusted publisher for this repository and the workflow `publish.yml`. It holds no secret. [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)
