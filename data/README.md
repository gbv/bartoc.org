This directory contains data maintained by BARTOC.org.

Auxiliary vocabularies such as BARTOC formats, access modes, languages, and KOS types are maintained in
[bartoc-vocabularies](https://github.com/gbv/bartoc-vocabularies) and imported by `bin/import-vocabularies.sh`.

## Local identifiers

The CSV files map legacy BARTOC URLs to current identifiers. They are used by `routes/redirects.js` and must remain available at runtime.

## Legacy data

Subdirectory `legacy` contained legacy data from the original BARTOC.org database until summer 2020. It was removed in late 2026 but the files are still retrievable from  git history up to BARTOC release v1.9.0.
