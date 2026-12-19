#!/usr/bin/bash

function main()
{
	clear

	local -i -r -x HARDHAT_MODE_CODE=2
	# local -r -x ENABLE_HARDHAT_PREPROCESSOR=true
	# local -r -x ENABLE_ASSERTS=true
	# local -i -r -x ENABLE_SMTCHECKER=1

	if ! npx hardhat register-cosmic-signature-contracts \
		--deployconfigfilepath ../config/deploy-cosmic-signature-contracts-config-arbitrumOne.json \
		--network arbitrumOne ; then
		read -r -n 1 -s -p 'Error. The register-cosmic-signature-contracts task failed. Press any key to finish.'
		echo 1>&2
		return 4
	fi
	echo 1>&2
}

main
