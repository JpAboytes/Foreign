import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { ForumQuestion } from '../../services/forumService';
import { formatTimeAgo } from '../../utils/formatters';
import { spacing } from '../../theme';
import ModerationActions from '../moderation/ModerationActions';
import AppText from '../ui/AppText';
import Card from '../ui/Card';
import AuthorRow from './AuthorRow';
import Stat from './Stat';

interface QuestionCardProps {
  question: ForumQuestion;
  onPress: () => void;
  onUserPress: (userId: string) => void;
  currentUserId?: string | null;
  onAuthorBlocked?: (authorId: string) => void;
}

export default function QuestionCard({ question, onPress, onUserPress, currentUserId, onAuthorBlocked }: QuestionCardProps) {
  const answers = question.answerCount || 0;
  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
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
          <AppText variant="headline">{question.title}</AppText>
          <Stat icon="chatbubble-outline" text={`${answers} ${answers === 1 ? 'respuesta' : 'respuestas'}`} />
        </Card>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, padding: spacing.lg },
  pressed: { opacity: 0.75 },
});
