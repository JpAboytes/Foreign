import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useUser } from '../../../context/UserContext';
import MaxWidthContainer from '../../../components/MaxWidthContainer';
import Segmented from '../../../components/ui/Segmented';
import MentorListScreen from '../../extra/mentorList';
import ReceivedChatsScreen from '../../extra/receivedChats';
import { colors, spacing } from '../../../theme';

const TABS = [
  { value: 'mentores', label: 'Mentores' },
  { value: 'recibidos', label: 'Recibidos' },
] as const;

export default function MentorScreen() {
  const { userProfile } = useUser();
  const [activeTab, setActiveTab] = useState<'mentores' | 'recibidos'>('mentores');

  if (!userProfile?.isMentor) {
    return (
      <View style={styles.container}>
        <MaxWidthContainer>
          <MentorListScreen />
        </MaxWidthContainer>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <MaxWidthContainer>
        <View style={styles.tabs}>
          <Segmented options={TABS} value={activeTab} onChange={setActiveTab} />
        </View>
        {activeTab === 'mentores' ? <MentorListScreen /> : <ReceivedChatsScreen />}
      </MaxWidthContainer>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  tabs: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
});
