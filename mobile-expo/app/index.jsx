import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useMobileCampus } from '../src/context/MobileCampusContext';

export default function IndexGate() {
  const { booting, authenticated, colors } = useMobileCampus();

  if (booting) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return <Redirect href={authenticated ? '/(tabs)' : '/sign-in'} />;
}
