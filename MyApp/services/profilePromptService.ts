import AsyncStorage from '@react-native-async-storage/async-storage';

const key = (userId: string) => `completeProfileSeen:${userId}`;

// «Completa tu perfil» se ofrece una sola vez por cuenta en este dispositivo.
export const hasSeenProfilePrompt = async (userId: string): Promise<boolean> =>
  (await AsyncStorage.getItem(key(userId))) !== null;

export const markProfilePromptSeen = async (userId: string): Promise<void> => {
  await AsyncStorage.setItem(key(userId), '1');
};
