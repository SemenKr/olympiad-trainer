# Finish writer compatibility

The owner adopted a database-enforced Finish protocol and a local release operator workflow for OT-RELEASE-HARDENING. Practice XP semantics and the browser request and receipt contracts remain the existing outcome-sensitive XP contracts.

A new Finish sets the compiled server protocol with transaction-local `set_config` on the authenticated learner transaction. A matching receipt returns the original award before the setting or any protected insert. The trigger checks the protocol and pause state on both receipt tables and on the award table. Any refusal rolls back the entire Finish. The existing save retry retains the exact pending browser request, including the session ID and assistance facts.

Finish takes the learner lock first. The first protected insert takes a shared lock on the policy row until commit. Activation updates only that row and takes no learner or receipt lock. A transaction admitted under the previous policy commits before activation can commit. A delayed transaction reaches the trigger after activation and is checked against the new policy. Trigger installation uses bounded, immediate table locks so it can fail and retry without waiting in a lock cycle. Requests from an old URL and requests already in flight share these rules.

The policy row and trigger function belong to the migration owner. The trigger uses a fixed search path and binds to its installation schema. Transaction-local settings do not persist across requests on pooled connections. The protocol declares application compatibility inside the existing trusted runtime SQL boundary.

A clean database starts at active protocol 1. The Production expansion runner installs migration 0030 and the paused policy in one transaction. P2 and the XP deployment at `afce3ea` are both unversioned. Missing and malformed protocols fail closed after installation. The retired P2 hostname denial and Recovery Firewall rule are retained.

After activation an application rollback keeps the active protocol and pauses new Finish writes before switching to an approved older reader. History and matching receipt replays remain available. A compatible fix-forward release or explicitly authorized recovery restores writes. Application rollback keeps the live additive schema and all learner records.

See the [operator workflow](../05-development/production-release.md#local-release-command) for the one-time bootstrap and disposable verification.
