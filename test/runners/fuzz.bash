#!/usr/bin/bash

# Runs the unified Cosmic Signature fuzz campaign (`test/tests-src/FuzzTest.js`)
# in several configurations. See the header of that file for the env knobs.
#
# Usage:
#   ./fuzz.bash               # one production-like run + two assert-enabled runs
#                               # (each is the default 20-minute soak of repeated V1->V2->V3->V4 campaigns)
#   FUZZ_SEED=0x... ./fuzz.bash
#   FUZZ_MAX_SECONDS=300 ./fuzz.bash   # shorter soak
#   FUZZ_MULTI=8 ./fuzz.bash  # additional N soak runs with random seeds
#   LONG_TEST_MODE_CODE=1 ./fuzz.bash   # quick CI profile (single bounded campaign)

declare -g -i outcomeCodeBitMask=0

function main()
{
	clear

	if [[ ! "${FUZZ_MULTI:-0}" =~ ^[0-9]+$ ]] ; then
		read -r -n 1 -s -p 'Error. FUZZ_MULTI shall be a nonnegative integer. Press any key to finish.'
		echo 1>&2
		return 4
	fi
	local -i -r numSoakRuns_=$(( 10#${FUZZ_MULTI:-0} ))

	if ! cd -- ../.. ; then
		read -r -n 1 -s -p 'Error. Could not cd to the project root. Press any key to finish.'
		echo 1>&2
		return 4
	fi

	# local -r -x HACK_SUPPORT_BIGINT_TOJSON=true
	local -i -r -x HARDHAT_MODE_CODE=1

	# Production-like build (no preprocessor, no asserts) - closest to mainnet bytecode.
	tryRunFuzzTest false false 0 production-like

	# Assert-enabled builds.
	tryRunFuzzTest true true 0 asserts-enabled
	tryRunFuzzTest true true 1 asserts-and-preprocessing-for-SMTChecker-enabled

	# Optional multi-seed soak (production-like) for deeper coverage.
	if (( numSoakRuns_ > 0 && (outcomeCodeBitMask & 4) == 0 )) ; then
		unset FUZZ_SEED
		local -i index_
		for (( index_ = 1; index_ <= numSoakRuns_; ++ index_ )) ; do
			tryRunFuzzTest false false 0 "soak run ${index_}/${numSoakRuns_} (random seed)"
		done
	fi

	if (( (outcomeCodeBitMask & 4) == 0 )) ; then
		echo $'\nAll fuzz runs passed.'
	fi
	return "${outcomeCodeBitMask}"
}

function tryRunFuzzTest()
{
	if (( outcomeCodeBitMask & 4 )) ; then
		return
	fi

	local -r -x ENABLE_HARDHAT_PREPROCESSOR="${1}"
	local -r -x ENABLE_ASSERTS="${2}"
	local -i -r -x ENABLE_SMTCHECKER="${3}"
	local -r label_="${4}"

	echo $'\n=================================================================='
	echo "  FUZZ RUN: ${label_}"
	echo ==================================================================
	if ! npx hardhat test test/tests-src/FuzzTest.js ; then
		read -r -n 1 -s -p "Error. Fuzz run ${label_} failed. See the printed FUZZ_SEED to reproduce. Press any key to finish."
		echo 1>&2
		outcomeCodeBitMask=$(( outcomeCodeBitMask | 4 ))
	fi
}

main
