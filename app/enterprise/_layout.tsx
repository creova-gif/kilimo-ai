import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { hydrateEnterpriseOrgs } from '../../lib/enterprise/orgHydration';
import { hydrateCoopMembers } from '../../lib/enterprise/memberSync';
import { hydrateEnterpriseDeliveries } from '../../lib/enterprise/deliverySync';
import { hydrateEudrLots } from '../../lib/enterprise/lotSync';
import { hydrateApprovals } from '../../lib/enterprise/approvals';

export default function EnterpriseLayout() {
  useEffect(() => {
    // Hydrate real org memberships once per enterprise-section mount so
    // intake/lots/payouts run against Supabase org UUIDs when the user has
    // them. Fails closed — demo seed orgs remain for unauthenticated use.
    hydrateEnterpriseOrgs()
      .then(() =>
        // Members, deliveries, lots, and approvals each only merge their own
        // collection — independent once org UUIDs are resolved, so they
        // hydrate in parallel instead of four serial network round trips.
        Promise.all([
          hydrateCoopMembers(),
          hydrateEnterpriseDeliveries(),
          hydrateEudrLots(),
          hydrateApprovals(),
        ])
      )
      .catch(() => {});
  }, []);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="contracts" />
      <Stack.Screen name="fast-intake" />
      <Stack.Screen name="intake" />
      <Stack.Screen name="lots" />
      <Stack.Screen name="operations" />
      <Stack.Screen name="reconciliation" />
      <Stack.Screen name="approvals" />
    </Stack>
  );
}
