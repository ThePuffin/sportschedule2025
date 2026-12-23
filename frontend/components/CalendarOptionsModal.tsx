import React, { useCallback } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { translateWord } from '@/utils/utils';

interface CalendarOptionsModalProps {
  visible: boolean;
  onClose: () => void;
  selectedMatchesCount: number;
  isSyncEnabled: boolean;
  isSyncing: boolean;
  isCalendarSyncAvailable: boolean;
  isCalendarSyncReady: boolean;
  toggleCalendarSync: () => void;
  downloadAllFavoritesIcs: () => Promise<void>;
  textColor: string;
  iconColor: string;
  modalBackgroundColor: string;
}

export const CalendarOptionsModal = ({
  visible,
  onClose,
  selectedMatchesCount,
  isSyncEnabled,
  isSyncing,
  isCalendarSyncAvailable,
  isCalendarSyncReady,
  toggleCalendarSync,
  downloadAllFavoritesIcs,
  textColor,
  iconColor,
  modalBackgroundColor,
}: CalendarOptionsModalProps) => {
  const handleExportAllFavorites = useCallback(async () => {
    onClose();
    try {
      await downloadAllFavoritesIcs();
    } catch (error: unknown) {
      console.error('Failed to export bookmarked matches to ICS:', error);
      Alert.alert(translateWord('icsExportError'));
    }
  }, [downloadAllFavoritesIcs, onClose]);
  return (
    <Modal
      animationType="fade"
      transparent
      visible={visible}
      onRequestClose={onClose}
    >
      <Pressable
        style={styles.centeredView}
        onPress={onClose}
      >
        <Pressable
          style={[styles.modalView, { backgroundColor: modalBackgroundColor }]}
          onPress={(event) => event.stopPropagation()}
        >
          <View style={styles.calendarOptionsHeader}>
            <Text style={[styles.modalText, { color: textColor, marginBottom: 0 }]}>
              {translateWord('addToCalendar')}
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={translateWord('cancel')}
              onPress={onClose}
            >
              <Ionicons name="close" size={24} color={iconColor} />
            </TouchableOpacity>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`${translateWord('downloadAllICS')} (${selectedMatchesCount})`}
            disabled={selectedMatchesCount === 0}
            onPress={handleExportAllFavorites}
            style={[
              styles.calendarExportButton,
              selectedMatchesCount === 0 && { opacity: 0.4 },
            ]}
          >
            <Ionicons name="download-outline" size={20} color="#fff" />
            <View style={styles.calendarExportText}>
              <Text style={styles.calendarExportTitle}>
                {translateWord('downloadAllICS')}
              </Text>
              <Text style={styles.calendarDuplicateWarning}>
                {translateWord('icsDuplicateWarning')}
              </Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={translateWord(
              isSyncEnabled ? 'disableCalendarSync' : 'enableCalendarSync',
            )}
            disabled={!isCalendarSyncAvailable || !isCalendarSyncReady || isSyncing}
            onPress={() => void toggleCalendarSync()}
            style={[
              styles.calendarSyncButton,
              (!isCalendarSyncAvailable || !isCalendarSyncReady || isSyncing) && {
                opacity: 0.45,
              },
            ]}
          >
            <Ionicons name="sync" size={20} color="#fff" />
            <View style={styles.calendarExportText}>
              <Text style={styles.calendarExportTitle}>
                {translateWord(
                  isSyncEnabled ? 'disableCalendarSync' : 'enableCalendarSync',
                )}
              </Text>
              <Text style={styles.calendarSyncButtonDescription}>
                {translateWord('syncBookmarkedMatches')}
              </Text>
            </View>
          </TouchableOpacity>
          {!isCalendarSyncAvailable && (
            <Text style={[styles.calendarSyncDescription, { color: textColor }]}>
              {translateWord('nativeCalendarUnavailable')}
            </Text>
          )}
          {isSyncing && (
            <Text style={[styles.calendarSyncDescription, { color: textColor }]}>
              {translateWord('inProgress')}
            </Text>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
};
const styles = StyleSheet.create({
  centeredView: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalView: {
    margin: 20,
    borderRadius: 20,
    padding: 20,
    width: '90%',
    maxWidth: 500,
    alignItems: 'center',
  },
  calendarOptionsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    width: '100%',
  },
  modalText: {
    marginBottom: 15,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: 'bold',
  },
  calendarExportButton: {
    width: '100%',
    minHeight: 58,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#3157A4',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 10,
  },
  calendarExportText: {
    flex: 1,
    gap: 3,
  },
  calendarExportTitle: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  calendarDuplicateWarning: {
    color: '#fff',
    fontSize: 11,
    opacity: 0.9,
  },
  calendarSyncButton: {
    width: '100%',
    minHeight: 58,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#475569',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  calendarSyncButtonDescription: {
    color: '#fff',
    fontSize: 12,
    opacity: 0.9,
  },
  calendarSyncDescription: {
    fontSize: 12,
    opacity: 0.8,
    marginTop: 8,
  },
});
