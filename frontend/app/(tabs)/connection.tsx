import FavModal from '@/components/FavModal';
import { CalendarOptionsModal } from '@/components/CalendarOptionsModal';
import PageHeader from '@/components/PageHeader';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { useThemeColor } from '@/hooks/useThemeColor';
import { getCache } from '@/utils/fetchData';
import { subscribeToGameSelectionChanges } from '@/utils/gameSelectionEvents';
import { flushSync, pushLocalDataToFirestore, syncOnLogin } from '@/utils/syncService';
import { translateWord } from '@/utils/utils';
import { GameFormatted } from '@/utils/types';
import { Icon } from '@rneui/themed';
import React, { useEffect, useState } from 'react';
import { StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { useNativeCalendarSyncSettings } from '@/hooks/useNativeCalendarSync';

// Firebase Auth tools import
import {
  createUserWithEmailAndPassword,
  deleteUser,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';

// Firestore database tools import
import { deleteDoc, doc } from 'firebase/firestore';

// Import both auth AND db from your config file
import { auth, db } from '../../utils/firebaseConfig';

export default function ConnectionScreen() {
  const {
    isSyncEnabled,
    isSyncing,
    isReady: isCalendarSyncReady,
    isAvailable: isCalendarSyncAvailable,
    errorMessage: calendarSyncError,
    toggleCalendarSync,
    downloadAllFavoritesIcs,
  } = useNativeCalendarSyncSettings();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const [isRegistering, setIsRegistering] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  const textColor = useThemeColor({}, 'text');
  const iconColor = useThemeColor({}, 'text');
  const modalBackgroundColor = useThemeColor({ light: '#ffffff', dark: '#000' }, 'background');

  const [isFavModalOpen, setIsFavModalOpen] = useState(false);
  const [favoriteTeams, setFavoriteTeams] = useState<string[]>([]);
  const [selectedMatchesCount, setSelectedMatchesCount] = useState(
    () => getCache<GameFormatted[]>('gameSelected')?.length ?? 0,
  );
  const [calendarModalVisible, setCalendarModalVisible] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser); // Sets user object if logged in, or null if logged out
    });

    // Unsubscribe from listener on unmount
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const refreshSelectedMatchesCount = (): void => {
      setSelectedMatchesCount(getCache<GameFormatted[]>('gameSelected')?.length ?? 0);
    };
    refreshSelectedMatchesCount();
    return subscribeToGameSelectionChanges(refreshSelectedMatchesCount);
  }, []);

  //  Single unified function for both login and registration
  const handleEmailAuth = async () => {
    setErrorMessage('');
    setSuccessMessage('');
    try {
      if (!isRegistering) {
        console.log('Step 1: Attempting Email login...');
        // Try to sign in
        const result = await signInWithEmailAndPassword(auth, email, password);
        const userResult = result.user;
        console.log('User logged in successfully:', userResult.email);

        // Orchestrate login sync:
        // - Firestore has data → overwrite localStorage with it
        // - No Firestore data → push localStorage to Firestore
        // - Firestore error → fall back to localStorage (no-op)
        await syncOnLogin(userResult.uid);
      } else {
        console.log('Step 2: Creating new account...');
        // Check if passwords match
        if (password !== confirmPassword) {
          setErrorMessage(translateWord('passwordsDoNotMatch'));
          return;
        }
        try {
          const registerResult = await createUserWithEmailAndPassword(auth, email, password);
          const newUser = registerResult.user;
          console.log('Account automatically created:', newUser.email);

          // Push local storage data to the new Firestore account
          await pushLocalDataToFirestore(newUser.uid);
        } catch (err: unknown) {
          const registerError = err as { code?: string; message?: string };
          if (registerError.code === 'auth/email-already-in-use') {
            setErrorMessage(translateWord('emailAlreadyInUse'));
          } else {
            setErrorMessage(translateWord('authError') + (registerError.message ?? ''));
          }
        }
      }
    } catch (err: unknown) {
      const loginError = err as { code?: string; message?: string };
      console.log('Login failed:', loginError.code);
      // Fine-tuned connection error handling
      if (loginError.code === 'auth/user-not-found') {
        setErrorMessage(translateWord('userNotFound'));
      } else if (loginError.code === 'auth/wrong-password') {
        setErrorMessage(translateWord('incorrectPassword'));
      } else if (loginError.code === 'auth/invalid-credential') {
        // Recommended generic security message (prevents email enumeration)
        setErrorMessage(translateWord('invalidCredentials'));
      } else {
        setErrorMessage(translateWord('loginError') + (loginError.message || ''));
      }
    }
  };

  const handleForgotPassword = async () => {
    setErrorMessage('');
    setSuccessMessage('');
    if (!email) {
      setErrorMessage(translateWord('enterEmailFirst'));
      return;
    }

    try {
      console.log('Attempting to send password reset email to:', email);
      await sendPasswordResetEmail(auth, email);
      setSuccessMessage(translateWord('passwordResetSent'));
    } catch (error: unknown) {
      console.error('Error during password reset request:', error);
      setErrorMessage(translateWord('resetError'));
    }
  };

  // Function to log in with Google
  const handleGoogleLogin = async () => {
    setErrorMessage('');
    setSuccessMessage('');
    const provider = new GoogleAuthProvider();
    try {
      console.log('Attempting Google login...');
      const result = await signInWithPopup(auth, provider);
      const loggedUser = result.user;
      console.log('User logged in successfully:', loggedUser.displayName, loggedUser.email);

      // Orchestrate login sync (pull Firestore → local, or push local → Firestore)
      await syncOnLogin(loggedUser.uid);

      console.log('User data successfully synced with Firestore');
    } catch (error: unknown) {
      console.error('Error during Google login:', error);
      setErrorMessage(translateWord('connectionError'));
    }
  };

  // Function to log out
  const handleGoogleLogout = async () => {
    try {
      // Flush any pending debounced Firestore writes before signing out
      // so no local changes are lost when the session ends.
      await flushSync();
      await signOut(auth);
      console.log('User logged out');
    } catch (error: unknown) {
      console.error('Error during logout:', error);
    }
  };

  // Function to permanently delete the user account and data
  const handleDeleteAccount = async () => {
    setErrorMessage('');
    setSuccessMessage('');
    const currentUser = auth.currentUser;

    if (!currentUser) {
      setErrorMessage(translateWord('noUserLoggedIn'));
      return;
    }

    const confirmDeletion = window.confirm(translateWord('confirmDeleteAccount'));

    if (!confirmDeletion) return;

    try {
      console.log('Starting account deletion process...');

      // 1. Delete user document from Firestore
      const userRef = doc(db, 'users', currentUser.uid);
      await deleteDoc(userRef);
      console.log('User document successfully deleted from Firestore');

      // 2. Delete user from Firebase Authentication
      await deleteUser(currentUser);
      console.log('User authentication account permanently deleted');

      setSuccessMessage(translateWord('accountDeleted'));
    } catch (err: unknown) {
      const error = err as { code?: string; message?: string };
      console.error('Error during account deletion:', error);

      if (error.code === 'auth/requires-recent-login') {
        setErrorMessage(translateWord('recentLoginRequired'));
      } else {
        setErrorMessage(translateWord('deletionError'));
      }
    }
  };

  // Function to toggle mode and clear confirm password
  const toggleAuthMode = () => {
    const newMode = !isRegistering;
    setIsRegistering(newMode);
    setErrorMessage('');
    setSuccessMessage('');
    // Clear confirm password if switching back to login
    if (!newMode) setConfirmPassword('');
  };

  // Function to open preferences modal
  const handleOpenFavModal = () => {
    const cached = getCache<string[]>('favoriteTeams');
    setFavoriteTeams(cached || []);
    setIsFavModalOpen(true);
  };

  return (
<>
    <ThemedView style={{ flex: 1 }}>
      <PageHeader />
      <View style={styles.content}>
        <ThemedText>
          <h3>{!user ? translateWord('authentication') : translateWord('loggedInAs')}</h3>
        </ThemedText>

        {isCalendarSyncAvailable && (
          <View style={styles.calendarSyncSetting}>
            <ThemedText style={styles.calendarSyncTitle}>{translateWord('nativeCalendarSync')}</ThemedText>
            <ThemedText style={styles.calendarSyncDescription}>
              {translateWord('syncBookmarkedMatches')}
            </ThemedText>
            {isSyncing && (
              <ThemedText style={styles.calendarSyncDescription}>{translateWord('inProgress')}</ThemedText>
            )}
            {calendarSyncError && (
              <ThemedText style={styles.calendarSyncError}>{calendarSyncError}</ThemedText>
            )}
          </View>
        )}

        {/* Conditional Rendering block based on connection status */}
        {!user ? (
          // IF DISCONNECTED: Show inputs and login options
          <View style={styles.innerContent}>
            {/* Form fields for Email & Password */}
            <View style={styles.formContainer}>
              <TextInput
                style={styles.input}
                placeholder={translateWord('emailPlaceholder')}
                placeholderTextColor="#888"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
              />
              <TextInput
                style={styles.input}
                placeholder={translateWord('passwordPlaceholder')}
                placeholderTextColor="#888"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
              />
              {isRegistering && (
                <TextInput
                  style={styles.input}
                  placeholder={translateWord('passwordConfirmPlaceholder')}
                  placeholderTextColor="#888"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry
                  autoCapitalize="none"
                />
              )}

              {/* Link to request a password reset */}
              {!isRegistering && (
                <TouchableOpacity style={styles.forgotPasswordLink} onPress={handleForgotPassword}>
                  <ThemedText style={styles.forgotPasswordText}>{translateWord('forgotPassword')}</ThemedText>
                </TouchableOpacity>
              )}
            </View>

            {/* Elegant error display */}
            {errorMessage ? (
              <View style={styles.errorContainer}>
                <Icon name="exclamation-circle" type="font-awesome" size={16} color="#DB4437" />
                <ThemedText style={styles.errorText}>{errorMessage}</ThemedText>
              </View>
            ) : null}

            {/* Elegant success display (for password reset) */}
            {successMessage ? (
              <View style={styles.successContainer}>
                <Icon name="check-circle" type="font-awesome" size={16} color="#0F9D58" />
                <ThemedText style={styles.successText}>{successMessage}</ThemedText>
              </View>
            ) : null}

            {/* Only one unified email button now */}
            <TouchableOpacity
              style={[
                styles.button,
                styles.emailButton,
                (!email || !password || (isRegistering && !confirmPassword)) && styles.disabledButton,
              ]}
              onPress={handleEmailAuth}
              disabled={!email || !password || (isRegistering && !confirmPassword)}
            >
              <Icon name="envelope" type="font-awesome" size={20} color="#fff" style={styles.iconStyle} />
              <ThemedText style={styles.buttonText}>
                {isRegistering ? translateWord('signUp') : translateWord('signIn')}
              </ThemedText>
            </TouchableOpacity>

            <TouchableOpacity style={styles.toggleContainer} onPress={toggleAuthMode}>
              <ThemedText style={styles.toggleText}>
                {isRegistering ? translateWord('alreadyHaveAccount') : translateWord('noAccount')}{' '}
                <span style={styles.linkText}>{isRegistering ? translateWord('signIn') : translateWord('signUp')}</span>
              </ThemedText>
            </TouchableOpacity>

            <br />
            {/* A visual divider line between Email and Google options */}
            <View style={styles.separator} />
            <br />

            {/* Google Login Button */}
            <TouchableOpacity style={[styles.button, styles.googleButton]} onPress={handleGoogleLogin}>
              <Icon name="google" type="font-awesome" size={20} color="#fff" style={styles.iconStyle} />
              <ThemedText style={styles.buttonText}>{translateWord('signInWithGoogle')}</ThemedText>
            </TouchableOpacity>
          </View>
        ) : (
          // IF CONNECTED: Show current account info and management tools
          <View style={styles.innerContent}>
            <ThemedText style={styles.welcomeText}>
              <span style={styles.emailHighlight}>{user.email}</span>
            </ThemedText>

            {/* Elegant error display */}
            {errorMessage ? (
              <View style={styles.errorContainer}>
                <Icon name="exclamation-circle" type="font-awesome" size={16} color="#DB4437" />
                <ThemedText style={styles.errorText}>{errorMessage}</ThemedText>
              </View>
            ) : null}

            {/* Elegant success display */}
            {successMessage ? (
              <View style={styles.successContainer}>
                <Icon name="check-circle" type="font-awesome" size={16} color="#0F9D58" />
                <ThemedText style={styles.successText}>{successMessage}</ThemedText>
              </View>
            ) : null}

            <br />

            {/* Change Preferences Button */}
            <TouchableOpacity style={[styles.button, styles.prefButton]} onPress={handleOpenFavModal}>
              <Icon name="cog" type="font-awesome" size={20} color="#fff" style={styles.iconStyle} />
              <ThemedText style={styles.buttonText}>{translateWord('changePreferences')}</ThemedText>
            </TouchableOpacity>

            {/* Calendar actions: open modal with distinct ICS export and native sync buttons */}
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={translateWord('addToCalendar')}
              disabled={selectedMatchesCount === 0 && !isCalendarSyncAvailable}
              onPress={() => setCalendarModalVisible(true)}
              style={[
                styles.button,
                styles.exportCalendarButton,
                (selectedMatchesCount === 0 && !isCalendarSyncAvailable) && styles.disabledCalendarButton,
              ]}
            >
              <Icon name="calendar" type="font-awesome" size={20} color="#fff" style={styles.iconStyle} />
              <ThemedText style={styles.buttonText}>
                {translateWord('addToCalendar')}
              </ThemedText>
            </TouchableOpacity>

            <br />

            {/* Sign Out Button */}
            <TouchableOpacity style={[styles.button, styles.disconnectButton]} onPress={handleGoogleLogout}>
              <Icon name="sign-out" type="font-awesome" size={20} color="#fff" style={styles.iconStyle} />
              <ThemedText style={styles.buttonText}>{translateWord('signOut')}</ThemedText>
            </TouchableOpacity>

            <br />

            {/* Delete Account Button */}
            <TouchableOpacity style={[styles.button, styles.deleteButton]} onPress={handleDeleteAccount}>
              <Icon name="trash" type="font-awesome" size={20} color="#fff" style={styles.iconStyle} />
              <ThemedText style={styles.buttonText}>{translateWord('deleteAccount')}</ThemedText>
            </TouchableOpacity>
          </View>
        )}
      </View>

      <FavModal
        isOpen={isFavModalOpen}
        favoriteTeams={favoriteTeams}
        onClose={() => setIsFavModalOpen(false)}
        onSave={(teams) => {
          setFavoriteTeams(teams);
        }}
      />
    </ThemedView>
      <CalendarOptionsModal
        visible={calendarModalVisible}
        onClose={() => setCalendarModalVisible(false)}
        selectedMatchesCount={selectedMatchesCount}
        isSyncEnabled={isSyncEnabled}
        isSyncing={isSyncing}
        isCalendarSyncAvailable={isCalendarSyncAvailable}
        isCalendarSyncReady={isCalendarSyncReady}
        toggleCalendarSync={toggleCalendarSync}
        downloadAllFavoritesIcs={downloadAllFavoritesIcs}
        textColor={textColor}
        iconColor={iconColor}
        modalBackgroundColor={modalBackgroundColor}
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  innerContent: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarSyncSetting: {
    width: 280,
    marginBottom: 20,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#999',
  },
  calendarSyncText: {
    flex: 1,
    marginBottom: 8,
  },
  calendarSyncRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  calendarSyncTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  calendarSyncDescription: {
    fontSize: 13,
    opacity: 0.8,
  },
  calendarSyncError: {
    marginTop: 8,
    color: '#DB4437',
    fontSize: 13,
  },
  formContainer: {
    width: 280,
    marginBottom: 15,
  },
  input: {
    backgroundColor: '#f5f5f5',
    paddingVertical: 10,
    paddingHorizontal: 15,
    borderRadius: 8,
    fontSize: 16,
    marginBottom: 10,
    width: '100%',
    color: '#000',
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  forgotPasswordLink: {
    alignSelf: 'flex-end',
    marginTop: 2,
    marginBottom: 5,
  },
  forgotPasswordText: {
    fontSize: 14,
    color: '#007AFF',
    textDecorationLine: 'underline',
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    elevation: 3,
    width: 280,
  },
  emailButton: {
    backgroundColor: '#007AFF', // iOS blue color
  },
  prefButton: {
    backgroundColor: '#5856D6', // A purple color for preferences
  },
  exportCalendarButton: {
    backgroundColor: '#3157A4',
    marginTop: 16,
  },
  calendarSyncButton: {
    backgroundColor: '#475569',
    marginTop: 10,
  },
  disabledCalendarButton: {
    opacity: 0.4,
  },
  toggleContainer: {
    marginTop: 15,
    padding: 10,
  },
  toggleText: {
    fontSize: 14,
    textAlign: 'center',
  },
  linkText: {
    color: '#007AFF',
    fontWeight: 'bold',
  },
  disabledButton: {
    opacity: 0.5,
  },
  googleButton: {
    backgroundColor: '#4285F4',
  },
  disconnectButton: {
    backgroundColor: '#DB4437',
  },
  deleteButton: {
    backgroundColor: '#222222',
  },
  iconStyle: {
    marginRight: 12,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  welcomeText: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 10,
  },
  emailHighlight: {
    fontWeight: 'bold',
    color: '#007AFF',
  },
  separator: {
    borderBottomColor: '#ccc',
    borderBottomWidth: 1,
    width: 280,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFEBE9',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    width: 280,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: '#FFC8C5',
  },
  errorText: {
    color: '#DB4437',
    fontSize: 14,
    marginLeft: 8,
    fontWeight: '500',
    flex: 1,
  },
  successContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E6F4EA',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    width: 280,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: '#CEEAD6',
  },
  successText: {
    color: '#0F9D58',
    fontSize: 14,
    marginLeft: 8,
    fontWeight: '500',
    flex: 1,
  },
});
