"use strict";

/** Routes bidding calls to the V1 signature or the V2+ signature with a minimum CST reward. */
class GameAbiAdapter {
	/**
	@param {import("ethers").Contract} gameContract_ Proxy bound to the right ABI for `version_`.
	@param {1 | 2 | 3 | 4} version_
	*/
	constructor(gameContract_, version_) {
		this.contract = gameContract_;
		this.version = version_;
	}

	get address() {
		return this.contract.target;
	}

	connect(signer_) {
		return new GameAbiAdapter(this.contract.connect(signer_), this.version);
	}

	/**
	@param {bigint} randomWalkNftId_ `-1n` for none.
	@param {string} message_
	@param {bigint} minReward_ V2+ `bidCstRewardAmountMinLimit_`; ignored on V1.
	@param {{value: bigint, gasPrice?: bigint}} overrides_
	*/
	bidWithEth(randomWalkNftId_, message_, minReward_, overrides_) {
		return (this.version === 1) ?
			this.contract.bidWithEth(randomWalkNftId_, message_, overrides_) :
			this.contract.bidWithEth(randomWalkNftId_, message_, minReward_, overrides_);
	}

	bidWithEthAndDonateToken(randomWalkNftId_, message_, minReward_, tokenAddress_, amount_, overrides_) {
		return (this.version === 1) ?
			this.contract.bidWithEthAndDonateToken(randomWalkNftId_, message_, tokenAddress_, amount_, overrides_) :
			this.contract.bidWithEthAndDonateToken(randomWalkNftId_, message_, minReward_, tokenAddress_, amount_, overrides_);
	}

	bidWithEthAndDonateNft(randomWalkNftId_, message_, minReward_, nftAddress_, nftId_, overrides_) {
		return (this.version === 1) ?
			this.contract.bidWithEthAndDonateNft(randomWalkNftId_, message_, nftAddress_, nftId_, overrides_) :
			this.contract.bidWithEthAndDonateNft(randomWalkNftId_, message_, minReward_, nftAddress_, nftId_, overrides_);
	}

	bidWithCst(cstPriceMaxLimit_, message_, minReward_, overrides_ = {}) {
		return (this.version === 1) ?
			this.contract.bidWithCst(cstPriceMaxLimit_, message_, overrides_) :
			this.contract.bidWithCst(cstPriceMaxLimit_, message_, minReward_, overrides_);
	}

	bidWithCstAndDonateToken(cstPriceMaxLimit_, message_, minReward_, tokenAddress_, amount_, overrides_ = {}) {
		return (this.version === 1) ?
			this.contract.bidWithCstAndDonateToken(cstPriceMaxLimit_, message_, tokenAddress_, amount_, overrides_) :
			this.contract.bidWithCstAndDonateToken(cstPriceMaxLimit_, message_, minReward_, tokenAddress_, amount_, overrides_);
	}

	claimMainPrize(overrides_ = {}) {
		return this.contract.claimMainPrize(overrides_);
	}

	donateEth(overrides_) {
		return this.contract.donateEth(overrides_);
	}

	donateEthWithInfo(data_, overrides_) {
		return this.contract.donateEthWithInfo(data_, overrides_);
	}
}

module.exports = {
	GameAbiAdapter,
};
