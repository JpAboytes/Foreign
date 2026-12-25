import AsyncStorage from '@react-native-async-storage/async-storage';

// Los consejos de seguridad de los planes se muestran una vez por cuenta en este teléfono.
const tipsKey = (userId: string) => `planes:consejos:${userId}`;
export const hasSeenPlanTips = async (userId: string): Promise<boolean> =>
  (await AsyncStorage.getItem(tipsKey(userId))) === '1';
export const markPlanTipsSeen = (userId: string): Promise<void> => AsyncStorage.setItem(tipsKey(userId), '1');
