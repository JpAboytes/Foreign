import AsyncStorage from '@react-native-async-storage/async-storage';

// Los consejos de viaje se muestran una vez por cuenta en este teléfono.
const tipsKey = (userId: string) => `raites:consejos:${userId}`;
export const hasSeenRaiteTips = async (userId: string): Promise<boolean> =>
  (await AsyncStorage.getItem(tipsKey(userId))) === '1';
export const markRaiteTipsSeen = (userId: string): Promise<void> => AsyncStorage.setItem(tipsKey(userId), '1');
