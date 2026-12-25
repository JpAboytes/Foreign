import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ForumQuestion } from '../../services/forumService';
import { formatTimeAgo } from '../../utils/formatters';
import { colors, radius, spacing } from '../../theme';
import ModerationActions from '../moderation/ModerationActions';
import AppText from '../ui/AppText';
import Card from '../ui/Card';
import Tag from '../ui/Tag';
import TextLink from '../ui/TextLink';
import AuthorRow from './AuthorRow';
import Stat from './Stat';

interface QuestionCardProps {
  question: ForumQuestion;
  categoryName?: string;
  onPress: () => void;
  onReply: () => void;
  onUserPress: (userId: string) => void;
  currentUserId?: string | null;
  onAuthorBlocked?: (authorId: string) => void;
}

export default function QuestionCard({
  question, categoryName, onPress, onReply, onUserPress, currentUserId, onAuthorBlocked,
}: QuestionCardProps) {
  const answers = question.answerCount || 0;
  return (
    // El lector de pantalla abre la pregunta desde su título: si la tarjeta fuera un solo botón, en iOS no
    // alcanzaría los de adentro.
    <Pressable accessible={false} focusable={false} onPress={onPress}>
      {({ pressed }) => (
        <Card style={[styles.card, pressed && styles.pressed]}>
          <AuthorRow
            author={question.user}
            time={formatTimeAgo(question.timestamp)}
            onPress={() => onUserPress(question.user.id)}
          >
            <ModerationActions
              currentUserId={currentUserId}
              authorId={question.user.id}
              authorName={question.user.name}
              targetType="forum_question"
              targetId={question.id}
              reportTitle="Reportar pregunta"
              onBlocked={onAuthorBlocked}
            />
          </AuthorRow>
          <AppText variant="headline" accessibilityRole="button" onPress={onPress}>
            {question.title}
          </AppText>
          {!!question.answerExcerpt && (
            <View style={styles.excerpt}>
              <AppText variant="caption" color={colors.textMuted}>
                En una respuesta
              </AppText>
              <AppText variant="detail">{question.answerExcerpt}</AppText>
            </View>
          )}
          <View style={styles.footer}>
            {!!categoryName && <Tag label={categoryName} />}
            <Stat icon="chatbubble-outline" text={`${answers} ${answers === 1 ? 'respuesta' : 'respuestas'}`} />
            <View style={styles.reply}>
              <TextLink title="Responder" accessibilityLabel={`Responder a ${question.user.name}`} onPress={onReply} />
            </View>
          </View>
        </Card>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, padding: spacing.lg },
  pressed: { opacity: 0.75 },
  excerpt: { gap: spacing.xs, padding: spacing.md, borderRadius: radius.small, backgroundColor: colors.surfaceRaised },
  footer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.md },
  // El relleno del enlace sale de la tarjeta para que el texto quede alineado con la orilla.
  reply: { marginLeft: 'auto', marginRight: -spacing.md },
});
