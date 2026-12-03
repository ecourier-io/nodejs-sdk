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

## The changelog

`CHANGELOG.md` lists what changes for a caller, by version. Once the SDK has had a release, a change that a caller can see gets an entry under `Unreleased`, in the SDK's public names. A change that breaks a caller says what the caller does about it. A change a caller cannot see gets none: a test, a change to CI, or source that is written another way.

`SECURITY.md` is the same in every eCourier SDK. Propose a change to it in an issue, and not in a pull request here.

## Releasing

1. Pin the reviewed commit of the fixtures in the lock file. The lock file also names the platform release the SDK was built against. While it names none, there is no release.
2. Set the version in `package.json`, `package-lock.json`, and `src/version.ts`. A test fails when they differ. `0.0.0` is the placeholder between releases.
3. In `CHANGELOG.md`, give what is under `Unreleased` the heading of the version and the date, as `## 1.2.0 - 2026-12-03`, and leave an empty `Unreleased` above it.
4. Run the command under "For maintainers", on every supported Node.js line you can. Nothing on GitHub runs the fixtures.
5. Push the tag `v<version>`. The release workflow checks the tag against the version, runs the SDK's own tests on every supported Node.js line, and publishes the package to npm with provenance.
6. Write the release notes from that version's section of `CHANGELOG.md`, and name the commit and the platform release from the lock file in them. Say there that the footer of the eCourier portal shows the release that is running, so that a reader can find it.

The release workflow needs one thing set up once: an npm trusted publisher for this repository and the workflow `publish.yml`. It holds no secret. [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)
