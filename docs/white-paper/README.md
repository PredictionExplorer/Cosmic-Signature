# Cosmic Signature white paper

[Read technical edition 1.3.1](cosmic-signature-white-paper-v1.3.1.md) or
[download the technical PDF](cosmic-signature-white-paper-v1.3.1.pdf).

The Markdown here is the source for the technical edition. The
[web edition](https://cosmicsignature.com/white-paper) has its own layout,
section numbers and post-upgrade snapshot. Both editions use **Gesture** for
the action, **Last Signer** for the participant who made the most recent Gesture,
and **Last CST Signer** for the participant who most recently used CST.
The successful finalizer receives the Signature Allocation.

The [V3 upgrade](https://arbiscan.io/tx/0x6adb029eadca055f12ded5d48c606edd8f84dad3433e0eab08d841d7962569ad)
took place on October 21, 2026. The technical edition preserves the earlier
October 17 V2 snapshot and records the transition in Section 10.3.
The previous [1.3 source](cosmic-signature-white-paper-v1.3.md) and
[1.3 PDF](cosmic-signature-white-paper-v1.3.pdf) remain available as published.
The frontend repository retains the web edition's older PDFs and translations.

## Source evidence

- [Deployment snapshot](deployment-snapshot.json): raw getter values at Arbitrum
  block 515784460, deployment/upgrade transaction references, exact-match
  Sourcify records, runtime hashes, and baseline source comparisons. All numeric
  quantities are decimal strings in their contract units.
- [Validation record](review-validation.json): compilation, the four quick-test
  configurations, unchanged Solidity instructions, and a local fork rehearsal
  with its explicit precompile simulation limits.
- [Documentation review](../documentation-review-v3.md): review scope, claim
  references, corrections, validation results, and per-file coverage.
- [V2-to-V3 technical changes](../v3-vs-v2-changes.md): detailed behavior, ABI,
  initialization, storage, and optional wallet replacement.

The snapshot is historical evidence, not a live configuration feed. Its source
URLs use Sourcify API v2. To recheck it, read the EIP-1967 implementation slot,
the listed getters, and runtime bytecode at its exact block; compare source
files with its recorded baseline commit and runtime hashes with the verified
records. Do not overwrite a historical snapshot with current values and retain
its old date.

## Build and verify the PDF

Install Node.js, Pandoc, and Tectonic. From any directory:

```bash
node /path/to/Cosmic-Signature/docs/white-paper/build.mjs
node /path/to/Cosmic-Signature/docs/white-paper/build.mjs --check
```

The build derives its title, author, date, sections, tables, and content from
the Markdown. It records the source, build-script, and PDF SHA-256 digests in
`artifact-manifest.json`. The check verifies those digests; it does not certify
contract accuracy or visual layout. Re-render and inspect the PDF after content
changes, and commit the source, PDF, and manifest together. Tool versions are
recorded because PDF bytes can depend on the toolchain.

Substantive future revisions should receive a new paper version and extend its
revision history. Keep published versions citable. Recheck current on-chain
state before describing a proposed upgrade as deployed, and record any new
implementation or wallet address with its transaction evidence.
