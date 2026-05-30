# Semantic Shadow

Loader-compatible example for semantic preflight diagnostics.

This package intentionally declares a protocol token that is already owned by built-in metadata. The external loader should still load the package and report a shadowed semantic preflight warning.
