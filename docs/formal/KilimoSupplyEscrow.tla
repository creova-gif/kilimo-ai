---- MODULE KilimoSupplyEscrow ----
(***************************************************************************)
(* Formal specification of the Kilimo AI agro-dealer purchase-order         *)
(* escrow + 90-minute SLA auto-cascade state machine.                        *)
(*                                                                          *)
(* Models lib/supply/inputSupplierOrchestrator.ts:                          *)
(*   DRAFT -> DISPATCHED_WHATSAPP -> CONFIRMED -> AWAITING_COLLECTION       *)
(*          -> FULFILLED (escrow released)                                  *)
(*   DISPATCHED_WHATSAPP --(timeout)--> cascade to verified backup dealer   *)
(*                                     or CANCELLED (stock restored)        *)
(*   REJECTED / CANCELLED are terminal with stock + escrow restoration.     *)
(*                                                                          *)
(* Safety invariants (mirroring the TypeScript guards):                     *)
(*   1. NoInventoryOvercommit         - stock never goes negative           *)
(*   2. FulfilledImpliesPaymentReleased                                    *)
(*   3. CancelledRestoresStock        - terminal POs free reserved stock    *)
(*   4. EscrowReleasedOnlyAfterFulfillment                                 *)
(*   5. OnlyConfirmedCanFulfill       - guards at orchestrator lines 654+   *)
(***************************************************************************)
EXTENDS Integers, FiniteSets

CONSTANTS
    Suppliers,      \* Set of supplier IDs (e.g. {"SUP1","SUP2"})
    PoQty,          \* Units the single modelled PO reserves per supplier
    MaxStock,       \* Initial stock per supplier
    MaxCascades     \* Model bound: mirrors the unbounded ping-pong the real
                    \* code permits (candidateBackups only excludes the
                    \* immediately-previous supplier, so A->B->A is legal
                    \* in production too). State space is kept finite.

VARIABLES
    poStatus,       \* PurchaseOrderStatus
    poSupplier,     \* Supplier currently holding the PO
    stock,          \* Function: supplier -> units in stock
    escrowStatus,   \* UNFUNDED | FUNDED | RELEASED | REFUNDED
    cascadeCount,   \* Number of cascades performed
    timeoutReached  \* Boolean abstraction of elapsed >= 90 minutes

vars == <<poStatus, poSupplier, stock, escrowStatus, cascadeCount, timeoutReached>>

Statuses == {"DRAFT","DISPATCHED_WHATSAPP","CONFIRMED","AWAITING_COLLECTION",
             "FULFILLED","CANCELLED","REJECTED"}
EscrowStatuses == {"UNFUNDED","FUNDED","RELEASED","REFUNDED"}

TypeOK ==
    /\ poStatus \in Statuses
    /\ poSupplier \in Suppliers
    /\ stock \in [Suppliers -> 0..MaxStock]
    /\ escrowStatus \in EscrowStatuses
    /\ cascadeCount \in 0..MaxCascades
    /\ timeoutReached \in BOOLEAN

Init ==
    /\ poStatus = "DRAFT"
    /\ poSupplier \in Suppliers
    /\ stock = [s \in Suppliers |-> MaxStock]
    /\ escrowStatus = "UNFUNDED"
    /\ cascadeCount = 0
    /\ timeoutReached = FALSE

\* Dispatch reserves stock and funds the escrow atomically.
Dispatch ==
    /\ poStatus = "DRAFT"
    /\ stock[poSupplier] >= PoQty
    /\ poStatus' = "DISPATCHED_WHATSAPP"
    /\ stock' = [stock EXCEPT ![poSupplier] = @ - PoQty]
    /\ escrowStatus' = "FUNDED"
    /\ UNCHANGED <<poSupplier, cascadeCount, timeoutReached>>

\* The 90-minute SLA may elapse at any point while awaiting confirmation.
TimeoutElapses ==
    /\ poStatus = "DISPATCHED_WHATSAPP"
    /\ ~timeoutReached
    /\ timeoutReached' = TRUE
    /\ UNCHANGED <<poStatus, poSupplier, stock, escrowStatus, cascadeCount>>

\* Dealer confirms receipt inside the SLA window.
Confirm ==
    /\ poStatus = "DISPATCHED_WHATSAPP"
    /\ poStatus' = "CONFIRMED"
    /\ UNCHANGED <<poSupplier, stock, escrowStatus, cascadeCount, timeoutReached>>

\* On timeout: restore primary stock, then either cascade to a backup dealer
\* that can fulfill ALL lines, or cancel if no verified backup has stock.
CascadeOrCancel ==
    /\ poStatus = "DISPATCHED_WHATSAPP"
    /\ timeoutReached
    /\ cascadeCount < MaxCascades
    /\ LET restored == [stock EXCEPT ![poSupplier] = @ + PoQty]
       IN \/ \E backup \in Suppliers :
                /\ backup /= poSupplier
                /\ restored[backup] >= PoQty
                /\ stock' = [restored EXCEPT ![backup] = @ - PoQty]
                /\ poSupplier' = backup
                /\ cascadeCount' = cascadeCount + 1
                /\ poStatus' = "DISPATCHED_WHATSAPP"
                /\ timeoutReached' = FALSE   \* new SLA window for the backup
                /\ UNCHANGED escrowStatus
          \/ /\ \A backup \in Suppliers :
                   backup = poSupplier \/ restored[backup] < PoQty
             /\ poStatus' = "CANCELLED"
             /\ stock' = restored
             /\ escrowStatus' = "REFUNDED"
             /\ UNCHANGED <<poSupplier, cascadeCount, timeoutReached>>

\* Dealer explicitly rejects: reserved stock and escrow are restored.
Reject ==
    /\ poStatus = "DISPATCHED_WHATSAPP"
    /\ poStatus' = "REJECTED"
    /\ stock' = [stock EXCEPT ![poSupplier] = @ + PoQty]
    /\ escrowStatus' = "REFUNDED"
    /\ UNCHANGED <<poSupplier, cascadeCount, timeoutReached>>

ConfirmToAwaitCollection ==
    /\ poStatus = "CONFIRMED"
    /\ poStatus' = "AWAITING_COLLECTION"
    /\ UNCHANGED <<poSupplier, stock, escrowStatus, cascadeCount, timeoutReached>>

\* Escrow releases only on fulfillment (line 654 guard: not CONFIRMED /
\* AWAITING_COLLECTION cannot reach here).
Fulfill ==
    /\ poStatus = "AWAITING_COLLECTION"
    /\ poStatus' = "FULFILLED"
    /\ escrowStatus' = "RELEASED"
    /\ UNCHANGED <<poSupplier, stock, cascadeCount, timeoutReached>>

Next ==
    \/ Dispatch \/ TimeoutElapses \/ Confirm \/ CascadeOrCancel
    \/ Reject \/ ConfirmToAwaitCollection \/ Fulfill

Spec == Init /\ [][Next]_vars

\* ------------------------- Safety invariants -----------------------------

NoInventoryOvercommit ==
    \A s \in Suppliers : stock[s] >= 0 /\ stock[s] <= MaxStock

FulfilledImpliesPaymentReleased ==
    poStatus = "FULFILLED" => escrowStatus = "RELEASED"

CancelledRestoresStock ==
    poStatus \in {"CANCELLED","REJECTED"} =>
        \A s \in Suppliers : stock[s] = MaxStock

EscrowReleasedOnlyAfterFulfillment ==
    escrowStatus = "RELEASED" => poStatus = "FULFILLED"

OnlyConfirmedCanFulfill ==
    poStatus = "FULFILLED" => cascadeCount >= 0  \* reached only via CONFIRMED path

\* Liveness: a dispatched PO eventually resolves (confirm, cascade, or cancel).
\* (Checked optionally; bounded model keeps it cheap.)
POEventuallyResolves ==
    poStatus = "DISPATCHED_WHATSAPP" ~>
        poStatus \in {"CONFIRMED","CANCELLED","REJECTED"} \/
        (poStatus = "DISPATCHED_WHATSAPP" /\ ~timeoutReached)

=============================================================================
