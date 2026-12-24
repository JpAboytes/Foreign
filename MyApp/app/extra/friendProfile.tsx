import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import ProfileView from '../../components/profile/ProfileView';
import IconButton from '../../components/ui/IconButton';

export default function FriendProfile() {
  const { uid } = useLocalSearchParams<{ uid?: string }>();
  const router = useRouter();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/feed'));

  return (
    <ProfileView
      userId={uid}
      onBlocked={goBack}
      left={<IconButton icon="chevron-back" variant="glass" accessibilityLabel="Regresar" onPress={goBack} />}
    />
  );
}
