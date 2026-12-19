#!/usr/bin/bash

function main()
{
	clear

	local -i -r -x HARDHAT_MODE_CODE=2
	local -r -x ENABLE_HARDHAT_PREPROCESSOR=true
	local -r -x ENABLE_ASSERTS=true
	local -i -r -x ENABLE_SMTCHECKER=1

	if ! npx hardhat deploy-cosmic-signature-contracts \
		--deployconfigfilepath ../config/deploy-cosmic-signature-contracts-config-hardhat_on_localhost.json \
		--network hardhat_on_localhost ; then
		read -r -n 1 -s -p 'Error. The deploy-cosmic-signature-contracts task failed. Press any key to finish.'
		echo 1>&2
		return 4
	fi
	echo 1>&2
}

main
