import { useState, useEffect, useCallback } from 'react';
import { Alert } from '../utils/alerts';
import { ObjectionableContentError } from '../utils/contentFilter';
import { 
  getReceivedChatSessions, 
  getSentChatSessions,
  getChatMessages,
  sendChatMessage,
  startChatSession,
  markMessagesAsRead,
  ChatSession,
  ChatMessage
} from '../services/mentorService';
import { markChatNotificationsRead } from '../services/notificationService';

import { logError } from '../services/monitoring';

// El chat se crea antes de mandar el primer mensaje: si ese no salió (sin red, por el filtro de contenido), queda vacío.
// Igual que en «Mensajes», los no leídos también indican que hay conversación.
const hasMessages = ({ lastMessage, unreadCount }: ChatSession) => !!lastMessage || unreadCount > 0;

export function useChats(userId: string, isMentor: boolean) {
  const [chatSessions, setChatSessions] = useState<ChatSession[]>([]);
  const [activeSession, setActiveSession] = useState<ChatSession | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState({
    sessions: true,
    messages: false
  });
  const [newMessage, setNewMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  
  // Cargar sesiones de chat
  useEffect(() => {
    if (!userId) return;
    
    setLoading(prev => ({ ...prev, sessions: true }));
    
    const onSessions = (sessions: ChatSession[]) => {
      setChatSessions(sessions.filter(hasMessages));
      setError(null);
      setLoading(prev => ({ ...prev, sessions: false }));
    };
    const onError = () => {
      setError('No pudimos cargar tus conversaciones.');
      setLoading(prev => ({ ...prev, sessions: false }));
    };
    
    const unsubscribe = isMentor
      ? getReceivedChatSessions(userId, onSessions, onError)
      : getSentChatSessions(userId, onSessions, onError);
    
    return unsubscribe;
  }, [userId, isMentor, attempt]);

  // Reintenta la carga de sesiones (vuelve a suscribirse)
  const reload = useCallback(() => {
    setError(null);
    setAttempt(n => n + 1);
  }, []);
  
  // Cargar mensajes cuando cambia la sesión activa
  useEffect(() => {
    if (!activeSession) {
      setMessages([]);
      return;
    }
    
    setLoading(prev => ({ ...prev, messages: true }));
    
    // Marcar mensajes (y sus notificaciones) como leídos
    markMessagesAsRead(activeSession.id, userId);
    markChatNotificationsRead(userId, activeSession.id).catch(() => {});
    
    const unsubscribe = getChatMessages(activeSession.id, (loadedMessages) => {
      setMessages(loadedMessages);
      setLoading(prev => ({ ...prev, messages: false }));
    });
    
    return unsubscribe;
  }, [activeSession, userId]);
  
  // Enviar mensaje
  const handleSendMessage = async () => {
    if (!newMessage.trim() || !activeSession) return;
    
    try {
      await sendChatMessage(activeSession.id, userId, newMessage.trim());
      setNewMessage('');
    } catch (error) {
      if (error instanceof ObjectionableContentError) {
        Alert.alert('Contenido no permitido', error.message);
        return;
      }
      logError('Error enviando mensaje', error);
    }
  };
  
  // Iniciar nuevo chat
  const startNewChat = async (mentorId: string, initialMessage: string) => {
    if (!initialMessage.trim()) return null;
    
    try {
      const sessionId = await startChatSession(userId, mentorId, initialMessage.trim());
      return sessionId;
    } catch (error) {
      if (error instanceof ObjectionableContentError) {
        Alert.alert('Contenido no permitido', error.message);
        return null;
      }
      logError('Error iniciando chat', error);
      return null;
    }
  };
  
  return {
    chatSessions,
    activeSession,
    messages,
    loading,
    error,
    reload,
    newMessage,
    setActiveSession,
    setNewMessage,
    handleSendMessage,
    startNewChat
  };
}