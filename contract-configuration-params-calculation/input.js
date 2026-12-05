"use strict";

const input = {
	ethDutchAuctionDuration: 2n * 24n * 60n * 60n,

	// // This no longer exists in the current codebase
	// cstDutchAuctionDuration: 1n * 24n * 60n * 60n / 2n,

	roundLateBidDuration: 20n * 60n,
	initialDurationUntilMainPrize: 1n * 24n * 60n * 60n,
	mainPrizeTimeIncrementInMicroSeconds: 1n * 60n * 60n * 1_000_000n,
};

module.exports = {input,};
