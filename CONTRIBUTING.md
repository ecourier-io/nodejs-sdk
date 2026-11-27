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

## Releasing

1. Pin the reviewed commit of the fixtures in the lock file.
2. Set the version in `package.json`, `package-lock.json`, and `src/version.ts`. A test fails when they differ. `0.0.0` is the placeholder between releases.
3. Run the command under "For maintainers", on every supported Node.js line you can. Nothing on GitHub runs the fixtures.
4. Push the tag `v<version>`. The release workflow checks the tag against the version, runs the SDK's own tests on every supported Node.js line, and publishes the package to npm with provenance.

The release workflow needs one thing set up once: an npm trusted publisher for this repository and the workflow `publish.yml`. It holds no secret. Record the commit from the lock file in the release notes. [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)
