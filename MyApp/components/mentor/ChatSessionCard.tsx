import React from 'react';
import { ChatSession } from '../../services/mentorService';
import { formatTimeAgo } from '../../utils/formatters';
import ConversationRow from '../chat/ConversationRow';

interface ChatSessionCardProps {
  session: ChatSession;
  isMentor: boolean;
  onPress: (session: ChatSession) => void;
}

export default function ChatSessionCard({ session, isMentor, onPress }: ChatSessionCardProps) {
  const person = isMentor ? session.student : session.mentor;
  return (
    <ConversationRow
      name={person?.name || 'Usuario'}
      photo={person?.photo}
      message={session.lastMessage}
      time={session.lastMessageTimestamp ? formatTimeAgo(session.lastMessageTimestamp) : undefined}
      unread={session.unreadCount}
      onPress={() => onPress(session)}
    />
  );
}
