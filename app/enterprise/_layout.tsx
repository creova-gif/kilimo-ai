import React from 'react';
import { Stack } from 'expo-router';

export default function EnterpriseLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="contracts" />
      <Stack.Screen name="fast-intake" />
      <Stack.Screen name="intake" />
      <Stack.Screen name="lots" />
      <Stack.Screen name="reconciliation" />
    </Stack>
  );
}
