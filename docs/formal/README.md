# Formal Specifications

## `KilimoSupplyEscrow.tla`

Models the agro-dealer purchase-order escrow + 90-minute SLA auto-cascade state
machine implemented in `lib/supply/inputSupplierOrchestrator.ts`.

Safety invariants checked:
- `NoInventoryOvercommit` — supplier stock never goes negative or exceeds capacity
- `FulfilledImpliesPaymentReleased` — escrow releases only on fulfillment
- `CancelledRestoresStock` — cancelled/rejected POs fully restore reserved stock
- `EscrowReleasedOnlyAfterFulfillment` — escrow cannot release early
- `TypeOK` — state typing incl. the bounded `cascadeCount`

### Reproduce

```bash
curl -sL -o /tmp/tla2tools.jar \
  https://github.com/tlaplus/tlaplus/releases/latest/download/tla2tools.jar
java -cp /tmp/tla2tools.jar tlc2.TLC -workers 4 -deadlock \
  docs/formal/KilimoSupplyEscrow.tla
```

`-deadlock` is intentional: `FULFILLED`/`CANCELLED`/`REJECTED` are designed
terminal states, not stuck states.

### Verified result (2026-11-28)

82 distinct states, depth 12, **zero invariant violations**.

Known model bound: `cascadeCount` is capped at `MaxCascades = 3` for a finite
state space. Production `cascadeTimedOutPurchaseOrder` is unbounded and only
excludes the immediately-previous supplier, so A→B→A ping-pong cascades are
possible in production — the model bounds this for tractability.
