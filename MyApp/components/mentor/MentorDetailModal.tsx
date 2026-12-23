import React from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { UserProfile } from '../../services/userService';
import { formatOrigin } from '../../utils/profileOptions';
import { colors, radius, spacing } from '../../theme';
import Avatar from '../common/Avatar';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import IconButton from '../ui/IconButton';
import Tag from '../ui/Tag';

interface MentorDetailModalProps {
  mentor: UserProfile | null;
  isVisible: boolean;
  onStartChat?: (mentorId: string) => void;
  onClose: () => void;
}

export default function MentorDetailModal({ mentor, isVisible, onStartChat, onClose }: MentorDetailModalProps) {
  const { top, bottom } = useSafeAreaInsets();
  if (!mentor) return null;
  const origin = formatOrigin(mentor);

  return (
    <Modal visible={isVisible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[styles.overlay, { paddingTop: top + spacing.xl }]}>
        <View style={styles.sheet}>
          <IconButton icon="close" accessibilityLabel="Cerrar" onPress={onClose} style={styles.close} />
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottom + spacing.xl }]}>
            <Avatar name={mentor.name} photo={mentor.photo || undefined} size={112} />
            <View style={styles.center}>
              <AppText variant="title" accessibilityRole="header" style={styles.text}>
                {mentor.name}
              </AppText>
              {!!mentor.university && (
                <AppText color={colors.textMuted} style={styles.text}>
                  {mentor.university}
                </AppText>
              )}
              {!!origin && (
                <AppText color={colors.textMuted} style={styles.text}>
                  De {origin}
                </AppText>
              )}
            </View>

            {!!mentor.interests?.length && (
              <View style={styles.center}>
                <AppText variant="label">Intereses</AppText>
                <View style={styles.tags}>
                  {mentor.interests.map((interest) => (
                    <Tag key={interest} label={interest} />
                  ))}
                </View>
              </View>
            )}

            {onStartChat && (
              <Button
                testID="mentor-start-chat"
                title="Enviar mensaje"
                size="large"
                onPress={() => onStartChat(mentor.uid)}
              />
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  sheet: {
    width: '100%',
    maxWidth: 600,
    maxHeight: '100%',
    alignSelf: 'center',
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    backgroundColor: colors.surface,
  },
  close: { position: 'absolute', top: spacing.md, right: spacing.md, zIndex: 1 },
  content: { alignItems: 'center', gap: spacing.xl, padding: spacing.xl, paddingTop: spacing.xxl },
  center: { alignItems: 'center', gap: spacing.sm },
  text: { textAlign: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
});
