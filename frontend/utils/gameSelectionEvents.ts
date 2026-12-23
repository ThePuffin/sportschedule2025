import { DeviceEventEmitter, EmitterSubscription } from 'react-native';

const GAME_SELECTION_CHANGED_EVENT = 'nativeCalendarGameSelectionChanged';

export const emitGameSelectionChanged = (): void => {
  DeviceEventEmitter.emit(GAME_SELECTION_CHANGED_EVENT);
};

export const subscribeToGameSelectionChanges = (listener: () => void): (() => void) => {
  const subscription: EmitterSubscription = DeviceEventEmitter.addListener(
    GAME_SELECTION_CHANGED_EVENT,
    listener,
  );
  return () => subscription.remove();
};
