### Cosmic Signature Contracts Audit Considerations

#### Files and Docs to Review

Paths and commands below are relative to the project root folder containing `hardhat.config.js`. We recommend reviewing all project files, with particular attention to the following.

- [docs/numbered-annotations.md](numbered-annotations.md)
- [README.md](../README.md)
- [docs/cosmic-signature-contracts-class-diagram-and-calls.svg](cosmic-signature-contracts-class-diagram-and-calls.svg)
- [docs/cosmic-signature-contracts-functional-requirements.md](cosmic-signature-contracts-functional-requirements.md)
- [tasks/docs/](../tasks/docs/)

The `.svg` class diagram and its `.dia` source depict the original V1 inheritance and call relationships. Further versions are similar in general, however their inheritance hierarchy is more complex: some later version contracts inherit their earlier version counterparts.

The files under `certora/` are historical work; their reported results do not establish verification of this release. Note that according to Comment-202612114, I have deleted those files, while retaining them in a Git branch.

#### Contracts to Audit

- The production sources are in `contracts/production/`. That folder includes shared contracts, libraries, and interfaces; it is not a list of contracts to redeploy for every upgrade. Those contracts are the most important to audit. Other contracts deserve a review as well, but only due to their integration with the production contracts.

- We have now deployed the contracts and then upgraded the `CosmicSignatureGame` contract a few times. If a new audit is going to be conducted, only the latest `CosmicSignatureGame` contract version is to be audited. It reuses some parts from older versions. An auditor might want to also review other contracts that the Game contract touches; they have already been audited and deployed and some of them cannot be replaced.

- `contracts/external/` contains production contracts from other projects. The `RandomWalkNFT` contract was developed and deployed by the same team a few years before. It has been refactored a little to be compatible with this project environment.

- Test contracts are in `contracts/tests/`. The former `contracts/upgrade-prototype/` folder is available on the `20261125-CosmicSignatureGameV3-snapshot` branch.

#### Hardhat Tests and Solidity Coverage

Run `npm run hardhat-test-full` for Hardhat tests or `npm run hardhat-coverage` for Solidity coverage.

The scripts are in `test/runners/`. You can run them directly as well. For Solidity coverage notes, see Comment-202505289.

We have achieved 100% Solidity coverage of production sources, except the `BiddingCommon._onlyRoundIsActive` modifier, as well as its counterpart in later versions, because they are not called.

`BiddingCommonV2._onlyNonFirstRound` and `CosmicSignatureGameV2Base._onlyIfPrevVersionWasInitialized`, as well as its counterpart in later versions, do nothing when asserts are disabled. Despite of them being called and covered, we have observed that for some reason they are flagged as not fully covered.

Because some tests are driven by random numbers, occasionally you can observe some code locations not covered or a signer running out of gas.

Some tests test the exact timings of actions. They can fail, more likely if the system is under stress.

In case a test fails, send the whole test suite log to us to investigate. In case some code locations not covered or a test fails, run the test suite again.

#### Benevolent Owner

We assume that the contract owner is not malicious. One implication is that we assume that they will not upgrade the Game contract to one doing anything malicious, such as stealing assets held in `PrizesWallet`.

#### Other Important Notes

There may be some comments in the project that are intended to be read by the auditor. To find them, perform a global search for `audit` (not whole word, case insensitive). Actually I have deleted most, if not all of them.
