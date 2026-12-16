# Security policy

aibridge-studio is a sandbox for AI coding agents: it blocks access to secret
files (`.env`, `.ssh`, keys), restricts which commands an agent may run, and scans
written files for leaked credentials. Because it is itself a security control, a
weakness here can expose the very things it is meant to protect, so reports are
very welcome.

## Reporting a vulnerability

Please report privately through this repository's **Security → Report a
vulnerability** tab (GitHub private vulnerability reporting), not a public issue.
Especially valuable: a way to escape the sandbox (read a denied path, run a
command off the allowlist, or exfiltrate a scanned secret). I aim to acknowledge
within a few days and to fix or explain within 90 days.

## Scope

The sandbox policy and its enforcement in this repository are in scope. The agents
or models it wraps are out of scope.
