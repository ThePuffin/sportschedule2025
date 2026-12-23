import { maxFavoritesNumber } from '@/constants/Constants';
import { saveCache } from '@/utils/fetchData';
import { auth } from './firebaseConfig';
import { syncToFirestore } from './syncService';
import { Team } from './types';
import { exportAllFavoritesIcs, exportSingleGameIcs } from './icsExportService';

export const exportGamesToICS = exportAllFavoritesIcs;
export const generateICSFile = exportSingleGameIcs;

export const randomNumber = (max: number) => {
  return Math.floor(Math.random() * (max - 0 + 1) + 0);
};

export const getRandomTeamId = (teams: Team[]) => {
  return teams[randomNumber(teams.length) - 1]?.uniqueId;
};

export const addNewTeamId = (selection: string[], teams: Team[]) => {
  const randomId = getRandomTeamId(teams);
  if (randomId && !selection.includes(randomId)) {
    selection.push(randomId);
  }
  return selection;
};

export const removeLastTeamId = (selection: string[]) => {
  selection.pop();
  return selection;
};

export const addFavoriteTeam = async (favoriteTeams: string[], teamId: string) => {
  const isIncluded = favoriteTeams.includes(teamId);
  let updatedFavorites = [...favoriteTeams];

  if (isIncluded && favoriteTeams.length > 1) {
    // Only remove team if at least one remains after
    updatedFavorites = favoriteTeams.filter((id) => id !== teamId);
    saveCache('favoriteTeams', updatedFavorites);
  } else if (!isIncluded && favoriteTeams.length < maxFavoritesNumber) {
    updatedFavorites = [...favoriteTeams, teamId];
    saveCache('favoriteTeams', updatedFavorites);
  }

  const currentUser = auth.currentUser;
  if (currentUser) {
    // Debounced replication to Firestore; errors are handled gracefully inside syncService
    syncToFirestore(currentUser.uid, { favoriteTeams: updatedFavorites });
  }

  if (globalThis.window !== undefined) {
    globalThis.window.dispatchEvent(new Event('favoritesUpdated'));
  }
};

/**
 * Wikipedia editions the app is allowed to link to.
 *
 * The app is translated into 11 languages (`fr, de, es, it, ja, ko, nl, pt, ru,
 * zh`, plus `en`). Every one of them has a Wikipedia edition, so they all map
 * to a valid subdomain — but the list is kept explicit rather than computed from
 * the device locale, so a device set to an unsupported language (e.g. `sv`,
 * `pl`, `ar`) deterministically falls back to `en` instead of building a URL
 * that would 404 on an empty subdomain.
 */
const SUPPORTED_WIKIPEDIA_LANGUAGES = ['en', 'fr', 'de', 'es', 'it', 'ja', 'ko', 'nl', 'pt', 'ru', 'zh'];

/** Default Wikipedia edition, used whenever the device language is not supported. */
const DEFAULT_WIKIPEDIA_LANGUAGE = 'en';

/**
 * Resolves the Wikipedia edition to use for the current device language.
 *
 * Reads the same source as the rest of the app (`navigator.language`, already
 * used by `translateWord()` / `translateFilterLabel()` / `CardLarge`), takes the
 * primary subtag (`fr-CA` -> `fr`) and returns it when Wikipedia has an edition
 * for it, `en` otherwise.
 */
export const getWikipediaLanguage = (): string => {
  const language = typeof navigator !== 'undefined' && navigator.language ? navigator.language : '';
  const primary = language.split('-')[0].toLowerCase();
  return SUPPORTED_WIKIPEDIA_LANGUAGES.includes(primary) ? primary : DEFAULT_WIKIPEDIA_LANGUAGE;
};

/**
 * Builds the Wikipedia article URL for a team, in the reader's language.
 *
 * Spaces become underscores (Wikipedia's own article-name convention) and the
 * result is `encodeURIComponent`-escaped so names containing an apostrophe
 * ("St. Louis City SC"), a dot or a slash still produce a valid URL.
 * Returns `null` when there is no team name to link to, so callers can skip the
 * press handler entirely.
 */
export const getTeamWikipediaUrl = (teamName?: string | null): string | null => {
  if (!teamName) return null;

  const formattedTeamName = teamName.trim().replace(/\s+/g, '_');
  if (!formattedTeamName) return null;

  return `https://${getWikipediaLanguage()}.wikipedia.org/wiki/${encodeURIComponent(formattedTeamName)}`;
};

export const translateFilterLabel = (context: 'league' | 'team' | 'date' | 'filter' | 'league_team') => {
  const language = (typeof navigator !== 'undefined' ? navigator.language : 'en').split('-')[0];

  switch (language) {
    case 'fr':
      return context === 'league'
        ? 'Filtrer par ligue'
        : context === 'team'
          ? 'Filtrer par équipe'
          : context === 'league_team'
            ? 'Filtrer par ligue / équipe'
            : 'Filtrer par date';
    case 'de':
      return context === 'league'
        ? 'Nach Liga filtern'
        : context === 'team'
          ? 'Nach Team filtern'
          : context === 'league_team'
            ? 'Nach Liga / Team filtern'
            : 'Nach Datum filtern';
    case 'es':
      return context === 'league'
        ? 'Filtrar por liga'
        : context === 'team'
          ? 'Filtrar por equipo'
          : context === 'league_team'
            ? 'Filtrar por liga / equipo'
            : 'Filtrar por fecha';
    case 'it':
      return context === 'league'
        ? 'Filtra per lega'
        : context === 'team'
          ? 'Filtra per squadra'
          : context === 'league_team'
            ? 'Filtra per lega / squadra'
            : 'Filtra per data';
    case 'ja':
      return context === 'league'
        ? 'リーグで絞り込む'
        : context === 'team'
          ? 'チームで絞り込む'
          : context === 'league_team'
            ? 'リーグ / チームで絞り込む'
            : '日付で絞り込む';
    case 'ko':
      return context === 'league'
        ? '리그로 필터링'
        : context === 'team'
          ? '팀으로 필터링'
          : context === 'league_team'
            ? '리그 / 팀으로 필터링'
            : '날짜로 필터링';
    case 'nl':
      return context === 'league'
        ? 'Filter op competitie'
        : context === 'team'
          ? 'Filter op team'
          : context === 'league_team'
            ? 'Filter op competitie / team'
            : 'Filter op datum';
    case 'pt':
      return context === 'league'
        ? 'Filtrar por liga'
        : context === 'team'
          ? 'Filtrar por time'
          : context === 'league_team'
            ? 'Filtrar por liga / time'
            : 'Filtrar por data';
    case 'ru':
      return context === 'league'
        ? 'Фильтр по лиге'
        : context === 'team'
          ? 'Фильтр по команде'
          : context === 'league_team'
            ? 'Фильтр по лиге / команде'
            : 'Фильтр по дате';
    case 'zh':
      return context === 'league'
        ? '按联赛筛选'
        : context === 'team'
          ? '按球队筛选'
          : context === 'league_team'
            ? '按联赛 / 球队筛选'
            : '按日期筛选';
    default:
      return context === 'league'
        ? 'Filter by league'
        : context === 'team'
          ? 'Filter by team'
          : context === 'league_team'
            ? 'Filter by league / team'
            : 'Filter by date';
  }
};

/**
 * Returns a localized label for a league code, so league chips / buttons show
 * a translated name instead of the raw code (e.g. `OLYMPICS-MEN` / `OLYMPICS-WOMEN`).
 *
 * Supports the same 11 languages as `translateWord()` / `translateFilterLabel()`
 * (`en, fr, de, es, it, ja, ko, nl, pt, ru, zh`). Any other league falls back to
 * the previous display format (`code` with dashes replaced by spaces, uppercased),
 * and any unsupported device language falls back to English.
 */
export const translateLeague = (league: string): string => {
  const language = (typeof navigator !== 'undefined' ? navigator.language : 'en').split('-')[0];

  const translations: Record<string, Record<string, string>> = {
    en: {
      'OLYMPICS-MEN': 'OG M',
      'OLYMPICS-WOMEN': 'OG W',
    },
    fr: {
      'OLYMPICS-MEN': 'JO H',
      'OLYMPICS-WOMEN': 'JO F',
    },
    de: {
      'OLYMPICS-MEN': 'OS H',
      'OLYMPICS-WOMEN': 'OS D',
    },
    es: {
      'OLYMPICS-MEN': 'JJOO M',
      'OLYMPICS-WOMEN': 'JJOO W',
    },
    it: {
      'OLYMPICS-MEN': 'GO M',
      'OLYMPICS-WOMEN': 'GO W',
    },
    ja: {
      'OLYMPICS-MEN': '五輪 男',
      'OLYMPICS-WOMEN': '五輪 女',
    },
    ko: {
      'OLYMPICS-MEN': '올림픽 남',
      'OLYMPICS-WOMEN': '올림픽 여',
    },
    nl: {
      'OLYMPICS-MEN': 'OS M',
      'OLYMPICS-WOMEN': 'OS V',
    },
    pt: {
      'OLYMPICS-MEN': 'JO M',
      'OLYMPICS-WOMEN': 'JO F',
    },
    ru: {
      'OLYMPICS-MEN': 'ОИ М',
      'OLYMPICS-WOMEN': 'ОИ Ж',
    },
    zh: {
      'OLYMPICS-MEN': '奥运 男',
      'OLYMPICS-WOMEN': '奥运 女',
    },
  };

  const byLanguage = translations[language];
  if (byLanguage && byLanguage[league]) return byLanguage[league];
  if (translations.en[league]) return translations.en[league];

  return league.replace('-', ' ').toUpperCase();
};

export const translateWord = (word: string) => {
  let translation: { [key: string]: string } = {};
  const language = navigator.language.split('-')[0];
  switch (language) {
    case 'fr':
      translation = {
        all: 'TOUS',
        gamesOfDay: 'Programme du jour',
        remainingGames: 'Matchs restants',
        focusTeam: 'Suivre une équipe',
        calendars: 'Agenda',
        connection: 'Connexion',
        noResults: 'Pas de résultats',
        noExactResults: 'Aucun résultat exact',
        closestMatches: 'Résultats les plus proches',
        inProgress: 'En cours',
        scheduled: 'Programmé',
        canceled: 'Annulé',
        noOptionsAvailable: 'Aucune option disponible',
        wrongPage: "Cette page n'existe pas.",
        homeScreen: "Aller à la page d'accueil!",
        selectAll: 'Tout sélectionner',
        Filter: 'Filtrer',
        ended: 'Terminé',
        yourFav: 'Vos équipes favorites',
        register: 'Sauvegarder',
        cancel: 'Annuler',
        deleteSelection: 'Supprimer la sélection',
        selectGame: 'Sélectionner le match',
        deselectGame: 'Désélectionner le match',
        deleteAllFavorites: 'Supprimer tous les favoris',
        addColumn: 'Ajouter une colonne',
        removeColumn: 'Supprimer une colonne',
        select: 'Faites votre choix',
        selectMultiple: 'Sélectionnez vos choix',
        nothing: 'Aucun',
        filterTeams: 'Filtrer les équipes',
        filterLeagues: 'Filtrer les ligues',
        filterMonths: 'Filtrer les mois',
        findTeam: 'Trouver une équipe',
        leagueSurveilled: 'Ligue(s) à afficher',
        score: 'Résultat final',
        favorites: 'FAVORIS',
        followLive: 'Suivre le direct',
        scoreView: 'Afficher les scores',
        localizeArena: "Localiser l'arène",
        removeFromFavorites: 'Retirer des favoris',
        downloadICS: 'Fichier .ics',
        gameDetails: 'Détails du match',
        events: 'Evenements',
        final: 'Finalisation',
        standings: 'Classement',
        currentScore: 'Score actuel',
        showHidePreviousScores: 'Afficher/Masquer les scores précédents',
        postponedGame: 'Match reporté',
        delayedGame: 'Match interrompu',
        signInWithGoogle: 'Se connecter avec Google',
        signOut: 'Se déconnecter',
        authentication: 'Identifiez vous',
        continueWithEmail: 'Inscrivez-vous / Connectez-vous',
        forgotPassword: 'Mot de passe oublié ?',
        loggedInAs: 'Vous êtes connecté avec :',
        passwordResetSent: 'Un lien de réinitialisation de mot de passe a été envoyé à votre adresse e-mail !',
        incorrectPassword: 'Mot de passe incorrect pour ce compte. Veuillez réessayer.',
        authError: "Erreur d'authentification : ",
        loginError: 'Erreur de connexion : ',
        enterEmailFirst: 'Veuillez d’abord saisir votre adresse e-mail.',
        resetError: 'Erreur de réinitialisation : ',
        connectionError: 'Erreur de connexion : ',
        noUserLoggedIn: 'Aucun utilisateur connecté.',
        confirmDeleteAccount:
          'Êtes-vous sûr de vouloir supprimer définitivement votre compte ? Cette action est irréversible.',
        accountDeleted: 'Votre compte a été supprimé avec succès.',
        recentLoginRequired:
          'Pour des raisons de sécurité, veuillez vous déconnecter puis vous reconnecter avant de supprimer votre compte.',
        deletionError: 'Erreur de suppression : ',
        deleteAccount: 'Supprimer le compte',
        emailPlaceholder: 'Adresse e-mail',
        passwordPlaceholder: 'Mot de passe',
        signIn: 'Connectez-vous',
        signUp: "S'inscrire",
        noAccount: 'Pas encore de compte ?',
        alreadyHaveAccount: 'Déjà un compte ?',
        passwordConfirmPlaceholder: 'Confirmez le mot de passe',
        passwordsDoNotMatch: 'Les mots de passe ne correspondent pas.',
        userNotFound: 'Aucun compte trouvé pour cet e-mail.',
        emailAlreadyInUse: 'Cet e-mail est déjà utilisé par un autre compte.',
        invalidCredentials: 'E-mail ou mot de passe incorrect.',
        or: 'ou',
        profile: 'Mon Profil',
        changePreferences: 'Changer mes préférences',
        nativeCalendarSync: 'Synchronisation du calendrier natif',
        syncBookmarkedMatches: 'Synchroniser les matchs enregistrés',
        enableCalendarSync: 'Activer la synchronisation du calendrier',
        disableCalendarSync: 'Désactiver la synchronisation du calendrier',
        nativeCalendarUnavailable: 'Disponible uniquement sur iOS et Android.',
        calendarPermissionDenied: "L'accès au calendrier a été refusé ou restreint.",
        calendarSyncError: 'La synchronisation du calendrier a échoué. Vérifiez les autorisations.',
        addToCalendar: 'Ajouter à mon agenda',
        downloadAllICS: 'Exporter tous les matchs enregistrés (.ics)',
        icsDuplicateWarning:
          'Certains agendas peuvent créer des doublons si vous réimportez le même fichier .ics. La synchronisation native est préférable pour les mises à jour.',
        icsExportError: "Impossible de créer ou partager le fichier .ics.",
        selectYourDates: 'Filtrer par période',
        filterInterval: 'Filtrer par intervalle',
        validate: 'Valider',
        showAllResults: 'Afficher tous les résultats',
        enableHistory: "Activer l'historique",
        previousAvailableDate: 'Date précédente disponible',
        nextAvailableDate: 'Date suivante disponible',
        today: 'Aujourd\'hui',
      };
      break;
    case 'de':
      translation = {
        all: 'alle',
        gamesOfDay: 'Spiele des Tages',
        remainingGames: 'Verbleibende Spiele',
        focusTeam: 'Team verfolgen',
        calendars: 'Agenda',
        connection: 'Verbindung',
        noResults: 'Keine Ergebnisse',
        noExactResults: 'Keine exakten Treffer',
        closestMatches: 'Ähnlichste Treffer',
        inProgress: 'In Bearbeitung',
        scheduled: 'Geplant',
        canceled: 'Abgesagt',
        noOptionsAvailable: 'Keine Optionen verfügbar',
        wrongPage: 'Diese Seite existiert nicht.',
        homeScreen: 'Zur Startseite gehen!',
        selectAll: 'Alle auswählen',
        Filter: 'Filtern',
        ended: 'Beendet',
        yourFav: 'Deine Lieblingsteams',
        register: 'Speichern',
        cancel: 'Abbrechen',
        deleteSelection: 'Auswahl löschen',
        selectGame: 'Spiel auswählen',
        deselectGame: 'Spiel abwählen',
        deleteAllFavorites: 'Alle Favoriten löschen',
        addColumn: 'Spalte hinzufügen',
        removeColumn: 'Spalte entfernen',
        select: 'Wähle deine Auswahl',
        selectMultiple: 'Wählen Sie Ihre Optionen',
        nothing: 'Nichts',
        filterTeams: 'Teams filtern',
        filterLeagues: 'Leagues filtern',
        filterMonths: 'Monate filtern',
        findTeam: 'Ein Team finden',
        leagueSurveilled: 'Anzuzeigende Liga/Ligen',
        score: 'Endstand',
        favorites: 'FAVORITEN',
        followLive: 'Live verfolgen',
        scoreView: 'Spielstände anzeigen',
        localizeArena: 'Arena lokalisieren',
        removeFromFavorites: 'Aus Favoriten entfernen',
        downloadICS: 'ICS-Datei',
        gameDetails: 'Spieldetails',
        events: 'Ereignisse',
        final: 'Ergebnis',
        standings: 'Standings',
        currentScore: 'Aktueller Spielstand',
        showHidePreviousScores: 'Vorherige Scores anzeigen/verstecken',
        postponedGame: 'Spiel verschoben',
        delayedGame: 'Spiel unterbrochen',
        signInWithGoogle: 'Mit Google anmelden',
        signOut: 'Abmelden',
        authentication: 'Identifizieren Sie sich',
        continueWithEmail: 'Registrieren / Anmelden',
        forgotPassword: 'Passwort vergessen?',
        loggedInAs: 'Angemeldet als:',
        passwordResetSent: 'Ein Link zum Zurücksetzen des Passworts wurde an Ihren Posteingang gesendet!',
        incorrectPassword: 'Falsches Passwort für dieses Konto. Bitte versuchen Sie es erneut.',
        authError: 'Authentifizierungsfehler: ',
        loginError: 'Anmeldefehler: ',
        enterEmailFirst: 'Bitte geben Sie zuerst Ihre E-Mail-Adresse ein.',
        resetError: 'Fehler beim Zurücksetzen: ',
        connectionError: 'Verbindungsfehler: ',
        noUserLoggedIn: 'Kein Benutzer angemeldet.',
        confirmDeleteAccount:
          'Sind Sie sicher, dass Sie Ihr Konto dauerhaft löschen möchten? Dies kann nicht rückgängig gemacht werden.',
        accountDeleted: 'Ihr Konto wurde erfolgreich gelöscht.',
        recentLoginRequired:
          'Aus Sicherheitsgründen melden Sie sich bitte ab und wieder an, bevor Sie Ihr Konto löschen.',
        deletionError: 'Fehler beim Löschen: ',
        deleteAccount: 'Konto löschen',
        emailPlaceholder: 'E-Mail-Adresse',
        passwordPlaceholder: 'Passwort',
        signIn: 'Anmelden',
        signUp: 'Registrieren',
        noAccount: 'Noch kein Konto?',
        alreadyHaveAccount: 'Bereits ein Konto?',
        passwordConfirmPlaceholder: 'Passwort bestätigen',
        passwordsDoNotMatch: 'Passwörter stimmen nicht überein.',
        userNotFound: 'Kein Konto für diese E-Mail gefunden.',
        emailAlreadyInUse: 'Diese E-Mail wird bereits verwendet.',
        invalidCredentials: 'E-Mail oder Passwort falsch.',
        or: 'oder',
        profile: 'Mein Profil',
        changePreferences: 'Präferenzen ändern',
        nativeCalendarSync: 'Native Kalendersynchronisierung',
        syncBookmarkedMatches: 'Vorgemerkte Spiele synchronisieren',
        enableCalendarSync: 'Kalendersynchronisierung aktivieren',
        disableCalendarSync: 'Kalendersynchronisierung deaktivieren',
        nativeCalendarUnavailable: 'Nur auf iOS und Android verfügbar.',
        calendarPermissionDenied: 'Der Kalenderzugriff wurde verweigert oder eingeschränkt.',
        calendarSyncError: 'Kalendersynchronisierung fehlgeschlagen. Berechtigungen prüfen.',
        addToCalendar: 'Zu meinem Kalender hinzufügen',
        downloadAllICS: 'Alle vorgemerkten Spiele exportieren (.ics)',
        icsDuplicateWarning:
          'Beim erneuten Import derselben .ics-Datei können manche Kalender doppelte Einträge erstellen. Für Aktualisierungen ist die native Synchronisierung zuverlässiger.',
        icsExportError: 'Die .ics-Datei konnte nicht erstellt oder geteilt werden.',
        selectYourDates: 'Nach Zeitraum filtern',
        filterInterval: 'Nach Zeitintervall filtern',
        validate: 'Bestätigen',
        showAllResults: 'Alle Ergebnisse anzeigen',
        enableHistory: 'Verlauf aktivieren',
        previousAvailableDate: 'Vorheriges verfügbares Datum',
        nextAvailableDate: 'Nächstes verfügbares Datum',
        today: 'Heute',
      };
      break;
    case 'es':
      translation = {
        all: 'TODOS',
        gamesOfDay: 'Juegos del día',
        remainingGames: 'Juegos restantes',
        focusTeam: 'Seguir a un equipo',
        calendars: 'Agenda',
        connection: 'Conexión',
        noResults: 'Sin resultados',
        noExactResults: 'No hay coincidencias exactas',
        closestMatches: 'Resultados más cercanos',
        inProgress: 'En progreso',
        scheduled: 'Programado',
        canceled: 'Cancelado',
        noOptionsAvailable: 'No hay opciones disponibles',
        wrongPage: 'Esta página no existe.',
        homeScreen: 'Ir a la pantalla de inicio!',
        selectAll: 'Seleccionar todo',
        Filter: 'Filtrar',
        ended: 'Finalizado',
        yourFav: 'Tus equipos favoritos',
        register: 'Guardar',
        cancel: 'Cancelar',
        deleteSelection: 'Eliminar selección',
        selectGame: 'Seleccionar partido',
        deselectGame: 'Deseleccionar partido',
        deleteAllFavorites: 'Eliminar todos los favoritos',
        addColumn: 'Añadir columna',
        removeColumn: 'Eliminar columna',
        select: 'Selecciona tu opción',
        selectMultiple: 'Seleccione sus opciones',
        nothing: 'Nada',
        filterTeams: 'Filtrar equipos',
        filterLeagues: 'Filtrar ligas',
        filterMonths: 'Filtrar meses',
        findTeam: 'Encontrar un equipo',
        leagueSurveilled: 'Liga(s) a mostrar',
        score: 'Marcador final',
        favorites: 'FAVORITOS',
        followLive: 'Seguir en vivo',
        scoreView: 'Mostrar marcadores',
        localizeArena: 'Localizar arena',
        removeFromFavorites: 'Quitar de favoritos',
        downloadICS: 'Archivo .ics',
        gameDetails: 'Detalles del juego',
        events: 'Eventos',
        final: 'Final',
        standings: 'Clasificaciones',
        currentScore: 'Marcador actual',
        showHidePreviousScores: 'Mostrar/Ocultar marcadores anteriores',
        postponedGame: 'Juego pospuesto',
        delayedGame: 'Juego interrumpido',
        signInWithGoogle: 'Iniciar sesión con Google',
        signOut: 'Cerrar sesión',
        authentication: 'Identificarse',
        continueWithEmail: 'Registrarse / Iniciar sesión',
        forgotPassword: '¿Has olvidado tu contraseña?',
        loggedInAs: 'Conectado como:',
        passwordResetSent: '¡Se ha enviado un enlace de restablecimiento de contraseña a tu bandeja de entrada!',
        incorrectPassword: 'Contraseña incorrecta para esta cuenta. Por favor, inténtalo de nuevo.',
        authError: 'Error de autenticación: ',
        loginError: 'Error de inicio de sesión: ',
        enterEmailFirst: 'Por favor, introduce primero tu correo electrónico.',
        resetError: 'Error de restablecimiento: ',
        connectionError: 'Error de conexión: ',
        noUserLoggedIn: 'No hay ningún usuario conectado.',
        confirmDeleteAccount:
          '¿Estás seguro de que quieres eliminar permanentemente tu cuenta? Esta acción no se puede deshacer.',
        accountDeleted: 'Tu cuenta ha sido eliminada con éxito.',
        recentLoginRequired:
          'Por razones de seguridad, cierra la sesión y vuelve a iniciarla antes de eliminar tu cuenta.',
        deletionError: 'Error de eliminación: ',
        deleteAccount: 'Eliminar cuenta',
        emailPlaceholder: 'Correo electrónico',
        passwordPlaceholder: 'Contraseña',
        signIn: 'Iniciar sesión',
        signUp: 'Registrarse',
        noAccount: '¿No tienes cuenta?',
        alreadyHaveAccount: '¿Ya tienes cuenta?',
        passwordConfirmPlaceholder: 'Confirmar contraseña',
        passwordsDoNotMatch: 'Las contraseñas no coinciden.',
        userNotFound: 'No se encontró ninguna cuenta para este correo.',
        emailAlreadyInUse: 'Este correo ya está en uso.',
        invalidCredentials: 'Correo o contraseña incorrectos.',
        or: 'o',
        profile: 'Mi Perfil',
        changePreferences: 'Cambiar mis preferencias',
        nativeCalendarSync: 'Sincronización del calendario nativo',
        syncBookmarkedMatches: 'Sincronizar partidos guardados',
        enableCalendarSync: 'Activar sincronización del calendario',
        disableCalendarSync: 'Desactivar sincronización del calendario',
        nativeCalendarUnavailable: 'Solo disponible en iOS y Android.',
        calendarPermissionDenied: 'Se denegó o restringió el acceso al calendario.',
        calendarSyncError: 'Error al sincronizar el calendario. Revisa los permisos.',
        addToCalendar: 'Añadir a mi agenda',
        downloadAllICS: 'Exportar todos los partidos guardados (.ics)',
        icsDuplicateWarning:
          'Algunos calendarios pueden duplicar los partidos si importas varias veces el mismo archivo .ics. La sincronización nativa es más fiable para las actualizaciones.',
        icsExportError: 'No se pudo crear o compartir el archivo .ics.',
        selectYourDates: 'Filtrar por período',
        filterInterval: 'Filtrar por intervalo',
        validate: 'Validar',
        showAllResults: 'Mostrar todos los resultados',
        enableHistory: 'Activar el historial',
        previousAvailableDate: 'Fecha anterior disponible',
        nextAvailableDate: 'Fecha siguiente disponible',
        today: 'Hoy',
      };
      break;

    case 'it':
      translation = {
        all: 'TUTTI',
        gamesOfDay: 'Giochi del giorno',
        remainingGames: 'Giochi rimanenti',
        focusTeam: 'Segui una squadra',
        calendars: 'Agenda',
        connection: 'Connessione',
        noResults: 'Nessun risultato',
        noExactResults: 'Nessun risultato esatto',
        closestMatches: 'Risultati più simili',
        inProgress: 'In corso',
        scheduled: 'Programmato',
        canceled: 'Annullato',
        noOptionsAvailable: 'Nessuna opzione disponibile',
        wrongPage: 'Questa pagina non esiste.',
        homeScreen: 'Vai alla pagina iniziale!',
        selectAll: 'Seleziona tutto',
        Filter: 'Filtrare',
        ended: 'Terminato',
        yourFav: 'Le tue squadre preferite',
        register: 'Salva',
        cancel: 'Annulla',
        deleteSelection: 'Elimina selezione',
        selectGame: 'Seleziona partita',
        deselectGame: 'Deseleziona partita',
        deleteAllFavorites: 'Elimina tutti i preferiti',
        addColumn: 'Aggiungi colonna',
        removeColumn: 'Rimuovi colonna',
        select: 'Seleziona la tua scelta',
        selectMultiple: 'Seleziona le tue scelte',
        nothing: 'Niente',
        filterTeams: 'Filtrare squadre',
        filterLeagues: 'Filtrare leghe',
        filterMonths: 'Filtrare mesi',
        findTeam: 'Trova una squadra',
        leagueSurveilled: 'Lega/Leghe da visualizzare',
        score: 'Punteggio finale',
        favorites: 'PREFERITI',
        followLive: 'Segui in diretta',
        scoreView: 'Mostra punteggi',
        localizeArena: "Localizza l'arena",
        removeFromFavorites: 'Rimuovi dai preferiti',
        downloadICS: 'File .ics',
        gameDetails: 'Dettagli del gioco',
        events: 'Eventi',
        final: 'Finale',
        standings: 'Classifica',
        currentScore: 'Punteggio attuale',
        showHidePreviousScores: 'Mostra/Nascondi punteggi precedenti',
        postponedGame: 'Gioco posticipato',
        delayedGame: 'Partita interrotta',
        signInWithGoogle: 'Accedi con Google',
        signOut: 'Esci',
        authentication: 'Identificarsi',
        continueWithEmail: 'Iscriviti / Accedi',
        forgotPassword: 'Password dimenticata?',
        loggedInAs: 'Connesso come:',
        passwordResetSent: 'Un link per il recupero della password è stato inviato alla tua email!',
        incorrectPassword: 'Password errata per questo account. Riprova.',
        authError: 'Errore di autenticazione: ',
        loginError: 'Errore di accesso: ',
        enterEmailFirst: 'Inserisci prima il tuo indirizzo email.',
        resetError: 'Errore di ripristino: ',
        connectionError: 'Errore di connessione: ',
        noUserLoggedIn: 'Nessun utente loggato.',
        confirmDeleteAccount: 'Sei sicuro di voler eliminare definitivamente il tuo account? L’azione è irreversibile.',
        accountDeleted: 'Il tuo account è stato eliminato con successo.',
        recentLoginRequired: 'Per motivi di sicurezza, esci e accedi di nuovo prima di eliminare il tuo account.',
        deletionError: 'Errore di eliminazione: ',
        deleteAccount: 'Elimina account',
        emailPlaceholder: 'Indirizzo email',
        passwordPlaceholder: 'Password',
        signIn: 'Accedi',
        signUp: 'Iscriviti',
        noAccount: 'Non hai un account?',
        alreadyHaveAccount: 'Hai già un account?',
        passwordConfirmPlaceholder: 'Conferma password',
        passwordsDoNotMatch: 'Le password non corrispondono.',
        userNotFound: 'Nessun account trovato per questa email.',
        emailAlreadyInUse: 'Questa email è già in uso.',
        invalidCredentials: 'Email o password errati.',
        or: 'o',
        profile: 'Il mio Profilo',
        changePreferences: 'Cambia le mie preferenze',
        nativeCalendarSync: 'Sincronizzazione del calendario nativo',
        syncBookmarkedMatches: 'Sincronizza le partite salvate',
        enableCalendarSync: 'Attiva la sincronizzazione del calendario',
        disableCalendarSync: 'Disattiva la sincronizzazione del calendario',
        nativeCalendarUnavailable: 'Disponibile solo su iOS e Android.',
        calendarPermissionDenied: "L'accesso al calendario è stato negato o limitato.",
        calendarSyncError: 'Sincronizzazione del calendario non riuscita. Verifica i permessi.',
        addToCalendar: 'Aggiungi al mio calendario',
        downloadAllICS: 'Esporta tutte le partite salvate (.ics)',
        icsDuplicateWarning:
          'Alcuni calendari possono duplicare le partite se importi più volte lo stesso file .ics. La sincronizzazione nativa è più affidabile per gli aggiornamenti.',
        icsExportError: 'Impossibile creare o condividere il file .ics.',
        selectYourDates: 'Filtrar por período',
        filterInterval: 'Filtrar por intervalo',
        validate: 'Validar',
        showAllResults: 'Mostra tutti i risultati',
        enableHistory: 'Attiva la cronologia',
        previousAvailableDate: 'Data precedente disponibile',
        nextAvailableDate: 'Data successiva disponibile',
        today: 'Oggi',
      };
      break;
    case 'ja':
      translation = {
        all: 'すべて',
        gamesOfDay: 'その日のゲーム',
        remainingGames: '残りのゲーム',
        focusTeam: 'チームをフォロー',
        calendars: 'アジェンダ',
        connection: '接続',
        noResults: '結果なし',
        noExactResults: '完全一致する結果はありません',
        closestMatches: '最も近い候補',
        inProgress: '進行中',
        scheduled: '予定',
        canceled: '中止',
        noOptionsAvailable: '利用可能なオプションはありません',
        wrongPage: 'このページは存在しません。',
        homeScreen: 'ホーム画面に移動します！',
        selectAll: 'すべて選択',
        Filter: 'フィルター',
        ended: '終了',
        yourFav: 'お気に入りのチーム',
        register: '保存',
        cancel: 'キャンセル',
        deleteSelection: '選択を削除',
        selectGame: '試合を選択',
        deselectGame: '試合の選択を解除',
        deleteAllFavorites: 'すべてのお気に入りを削除',
        addColumn: '列を追加',
        removeColumn: '列を削除',
        select: 'あなたの選択を選択してください',
        selectMultiple: '複数の選択肢を選択',
        nothing: 'なし',
        filterTeams: 'チームをフィルター',
        filterLeagues: 'リーグをフィルター',
        filterMonths: '月をフィルター',
        findTeam: 'チームを探す',
        leagueSurveilled: '表示するリーグ',
        score: '最終スコア',
        favorites: 'お気に入り',
        followLive: 'ライブをフォロー',
        scoreView: 'スコアを表示',
        localizeArena: 'アリーナの位置を特定',
        removeFromFavorites: 'お気に入りから削除',
        downloadICS: 'ICSファイル',
        gameDetails: 'ゲームの詳細',
        events: 'イベント',
        final: '最終',
        standings: 'スタンディング',
        currentScore: '現在のスコア',
        showHidePreviousScores: '前のスコアを表示/非表示',
        postponedGame: '試合が延期されました',
        delayedGame: '試合中断',
        signInWithGoogle: 'Googleでサインイン',
        signOut: 'サインアウト',
        authentication: '本人確認を行ってください',
        continueWithEmail: '新規登録 / ログイン',
        forgotPassword: 'パスワードをお忘れですか？',
        loggedInAs: 'ログイン：',
        passwordResetSent: 'パスワード再設定用のリンクをメールで送信しました。',
        incorrectPassword: 'パスワードが正しくありません。もう一度お試しください。',
        authError: '認証エラー: ',
        loginError: 'ログインエラー: ',
        enterEmailFirst: 'まずメールアドレスを入力してください。',
        resetError: 'リセットエラー: ',
        connectionError: '接続エラー: ',
        noUserLoggedIn: 'ユーザーがログインしていません。',
        confirmDeleteAccount: 'アカウントを完全に削除してもよろしいですか？この操作は取り消せません。',
        accountDeleted: 'アカウントが正常に削除されました。',
        recentLoginRequired:
          'セキュリティのため、アカウントを削除する前に一度ログアウトしてから再度ログインしてください。',
        deletionError: '削除エラー: ',
        deleteAccount: 'アカウントを削除する',
        emailPlaceholder: 'メールアドレス',
        passwordPlaceholder: 'パスワード',
        signIn: 'ログイン',
        signUp: '新規登録',
        noAccount: 'アカウントをお持ちでない方',
        alreadyHaveAccount: '既にアカウントをお持ちの方',
        passwordConfirmPlaceholder: 'パスワードを再入力',
        passwordsDoNotMatch: 'パスワードが一致しません。',
        userNotFound: 'アカウントが見つかりません。',
        emailAlreadyInUse: 'このメールは既に使用されています。',
        invalidCredentials: 'メールアドレスまたはパスワードが正しくありません。',
        or: 'または',
        profile: 'マイプロフィール',
        changePreferences: '設定を変更する',
        nativeCalendarSync: 'ネイティブカレンダー同期',
        syncBookmarkedMatches: 'ブックマークした試合を同期',
        enableCalendarSync: 'カレンダー同期を有効にする',
        disableCalendarSync: 'カレンダー同期を無効にする',
        nativeCalendarUnavailable: 'iOS と Android でのみ利用できます。',
        calendarPermissionDenied: 'カレンダーへのアクセスが拒否または制限されています。',
        calendarSyncError: 'カレンダーを同期できませんでした。権限を確認してください。',
        addToCalendar: 'カレンダーに追加',
        downloadAllICS: 'ブックマークした試合をすべて書き出す (.ics)',
        icsDuplicateWarning:
          '同じ .ics ファイルを再度読み込むと、カレンダーによっては試合が重複することがあります。更新にはネイティブ同期がより確実です。',
        icsExportError: '.ics ファイルを作成または共有できませんでした。',
        selectYourDates: '期間でフィルター',
        filterInterval: '期間インターバルでフィルター',
        validate: '決定',
        showAllResults: 'すべての結果を表示',
        enableHistory: '履歴を有効にする',
        previousAvailableDate: '前の利用可能な日付',
        nextAvailableDate: '次の利用可能な日付',
        today: '今日',
      };
      break;
    case 'ko':
      translation = {
        all: '전체',
        gamesOfDay: '그날의 게임',
        remainingGames: '남은 게임',
        focusTeam: '팀 팔로우',
        calendars: '아젠다',
        connection: '연결',
        noResults: '결과 없음',
        noExactResults: '정확히 일치하는 결과가 없습니다',
        closestMatches: '가장 유사한 결과',
        inProgress: '진행 중',
        scheduled: '예정',
        canceled: '취소됨',
        noOptionsAvailable: '사용 가능한 옵션이 없습니다',
        wrongPage: '이 페이지는 존재하지 않습니다.',
        homeScreen: '홈 화면으로 이동하세요!',
        selectAll: '모두 선택',
        Filter: '필터',
        ended: '종료됨',
        yourFav: '좋아하는 팀',
        register: '저장',
        cancel: '취소',
        deleteSelection: '선택 삭제',
        selectGame: '경기 선택',
        deselectGame: '경기 선택 해제',
        deleteAllFavorites: '모든 즐겨찾기 삭제',
        addColumn: '열 추가',
        removeColumn: '열 제거',
        select: '선택하세요',
        selectMultiple: '여러 항목을 선택하세요',
        nothing: '없음',
        filterTeams: '팀 필터링',
        filterLeagues: '리그 필터링',
        filterMonths: '월 필터링',
        findTeam: '팀 찾기',
        leagueSurveilled: '표시할 리그',
        score: '최종 점수',
        favorites: '즐겨찾기',
        followLive: '라이브 팔로우',
        scoreView: '점수 보기',
        localizeArena: '아레나 위치 지정',
        removeFromFavorites: '즐겨찾기에서 삭제',
        downloadICS: 'ICS 파일',
        gameDetails: '게임 세부 정보',
        events: '이벤트',
        final: '최종',
        standings: '순위',
        currentScore: '현재 점수',
        showHidePreviousScores: '이전 점수 표시/숨기기',
        postponedGame: '경기 연기됨',
        delayedGame: '경기 중단됨',
        signInWithGoogle: 'Google로 로그인',
        signOut: '로그아웃',
        authentication: '본인 확인',
        continueWithEmail: '가입하기 / 로그인',
        forgotPassword: '비밀번호를 잊으셨나요?',
        loggedInAs: '로그인 계정:',
        passwordResetSent: '비밀번호 재설정 링크가 이메일로 전송되었습니다!',
        incorrectPassword: '이 계정의 비밀번호가 올바르지 않습니다. 다시 시도해 주세요.',
        authError: '인증 오류: ',
        loginError: '로그인 오류: ',
        enterEmailFirst: '먼저 이메일 주소를 입력해 주세요.',
        resetError: '초기화 오류: ',
        connectionError: '연결 오류: ',
        noUserLoggedIn: '로그인된 사용자가 없습니다.',
        confirmDeleteAccount: '계정을 영구적으로 삭제하시겠습니까? 이 작업은 취소할 수 없습니다.',
        accountDeleted: '계정이 성공적으로 삭제되었습니다.',
        recentLoginRequired: '보안을 위해 계정을 삭제하기 전에 로그아웃 후 다시 로그인해 주세요.',
        deletionError: '삭제 오류: ',
        deleteAccount: '계정 삭제',
        emailPlaceholder: '이메일 주소',
        passwordPlaceholder: '비밀번호',
        signIn: '로그인',
        signUp: '가입하기',
        noAccount: '계정이 없으신가요?',
        alreadyHaveAccount: '이미 계정이 있으신가요?',
        passwordConfirmPlaceholder: '비밀번호 확인',
        passwordsDoNotMatch: '비밀번호가 일치하지 않습니다.',
        userNotFound: '계정을 찾을 수 없습니다.',
        emailAlreadyInUse: '이미 사용 중인 이메일입니다.',
        invalidCredentials: '이메일 또는 비밀번호가 올바르지 않습니다.',
        or: '또는',
        profile: '내 프로필',
        changePreferences: '기본 설정 변경',
        nativeCalendarSync: '기기 캘린더 동기화',
        syncBookmarkedMatches: '북마크한 경기 동기화',
        enableCalendarSync: '캘린더 동기화 사용',
        disableCalendarSync: '캘린더 동기화 사용 중지',
        nativeCalendarUnavailable: 'iOS 및 Android에서만 사용할 수 있습니다.',
        calendarPermissionDenied: '캘린더 접근이 거부되었거나 제한되었습니다.',
        calendarSyncError: '캘린더 동기화에 실패했습니다. 권한을 확인하세요.',
        addToCalendar: '내 캘린더에 추가',
        downloadAllICS: '북마크한 경기 모두 내보내기 (.ics)',
        icsDuplicateWarning:
          '같은 .ics 파일을 다시 가져오면 일부 캘린더에서 경기가 중복될 수 있습니다. 업데이트에는 기본 캘린더 동기화가 더 안정적입니다.',
        icsExportError: '.ics 파일을 만들거나 공유할 수 없습니다.',
        selectYourDates: '기간별 필터링',
        filterInterval: '기간 인터벌 필터링',
        validate: '확인',
        showAllResults: '모든 결과 표시',
        enableHistory: '히스토리 활성화',
        previousAvailableDate: '이전 가능한 날짜',
        nextAvailableDate: '다음 가능한 날짜',
        today: '오늘',
      };
      break;
    case 'nl':
      translation = {
        all: 'ALLE',
        gamesOfDay: 'Spelkalender',
        remainingGames: 'Resterende wedstrijden',
        focusTeam: 'Volg een team',
        calendars: 'Agenda',
        connection: 'Verbinding',
        noResults: 'Geen resultaten',
        noExactResults: 'Geen exacte resultaten',
        closestMatches: 'Meest overeenkomende resultaten',
        inProgress: 'In afwachting',
        scheduled: 'Gepland',
        canceled: 'Geannuleerd',
        noOptionsAvailable: 'Geen opties beschikbaar',
        wrongPage: 'Deze pagina bestaat niet.',
        homeScreen: 'Ga naar de thuispagina!',
        selectAll: 'Alles selecteren',
        Filter: 'Filteren',
        ended: 'Afgerond',
        yourFav: 'Je favoriete teams',
        register: 'Opslaan',
        cancel: 'Annuleren',
        deleteSelection: 'Selectie verwijderen',
        selectGame: 'Wedstrijd selecteren',
        deselectGame: 'Wedstrijd deselecteren',
        deleteAllFavorites: 'Alle favorieten verwijderen',
        addColumn: 'Kolom toevoegen',
        removeColumn: 'Kolom verwijderen',
        select: 'Selecteer uw keuze',
        selectMultiple: 'Selecteer uw keuzes',
        nothing: 'Niets',
        filterTeams: 'Teams filteren',
        filterLeagues: 'Competities filteren',
        filterMonths: 'Maanden filteren',
        findTeam: 'Zoek een team',
        leagueSurveilled: 'Weer te geven competitie(s)',
        score: 'Eindstand',
        favorites: 'FAVORIETEN',
        followLive: 'Volg live',
        scoreView: 'Scores weergeven',
        localizeArena: 'Arena lokaliseren',
        removeFromFavorites: 'Verwijderen uit favorieten',
        downloadICS: 'ICS-bestand',
        gameDetails: 'Spel details',
        events: 'Evenementen',
        final: 'Eind',
        standings: 'Standings',
        currentScore: 'Huidige score',
        showHidePreviousScores: 'Vorige scores tonen/verbergen',
        postponedGame: 'Spiel verschoben',
        delayedGame: 'Wedstrijd onderbroken',
        signInWithGoogle: 'Iniciar sesión con Google',
        signOut: 'Uitloggen',
        authentication: 'Identificeer uzelf',
        continueWithEmail: 'Registreren / Inloggen',
        forgotPassword: 'Wachtwoord vergeten?',
        loggedInAs: 'Ingelogd als:',
        passwordResetSent: 'Er is een link voor het opnieuw instellen van je wachtwoord naar je e-mail verzonden!',
        incorrectPassword: 'Onjuist wachtwoord voor dit account. Probeer het opnieuw.',
        authError: 'Authentificatiefout: ',
        loginError: 'Inlogfout: ',
        enterEmailFirst: 'Voer eerst je e-mailadres in.',
        resetError: 'Resetfout: ',
        connectionError: 'Verbindingsfout: ',
        noUserLoggedIn: 'Geen gebruiker ingelogd.',
        confirmDeleteAccount:
          'Weet je zeker dat je je account permanent wilt verwijderen? Dit kan niet ongedaan worden gemaakt.',
        accountDeleted: 'Je account is succesvol verwijderd.',
        recentLoginRequired: 'Meld je uit veiligheidsoverwegingen af en opnieuw aan voordat je je account verwijdert.',
        deletionError: 'Verwijderfout: ',
        deleteAccount: 'Account verwijderen',
        emailPlaceholder: 'E-mailadres',
        passwordPlaceholder: 'Wachtwoord',
        signIn: 'Inloggen',
        signUp: 'Registreren',
        noAccount: 'Nog geen account?',
        alreadyHaveAccount: 'Heb je al een account?',
        passwordConfirmPlaceholder: 'Wachtwoord bevestigen',
        passwordsDoNotMatch: 'Wachtwoorden komen niet overeen.',
        userNotFound: 'Geen account gevonden voor dit e-mailadres.',
        emailAlreadyInUse: 'Dit e-mailadres is al in gebruik.',
        invalidCredentials: 'E-mail of wachtwoord onjuist.',
        or: 'of',
        profile: 'Mijn Profiel',
        changePreferences: 'Voorkeuren wijzigen',
        nativeCalendarSync: 'Native agendasynchronisatie',
        syncBookmarkedMatches: 'Opgeslagen wedstrijden synchroniseren',
        enableCalendarSync: 'Agendasynchronisatie inschakelen',
        disableCalendarSync: 'Agendasynchronisatie uitschakelen',
        nativeCalendarUnavailable: 'Alleen beschikbaar op iOS en Android.',
        calendarPermissionDenied: 'Agendatoegang is geweigerd of beperkt.',
        calendarSyncError: 'Agendasynchronisatie mislukt. Controleer de machtigingen.',
        addToCalendar: 'Toevoegen aan mijn agenda',
        downloadAllICS: 'Alle opgeslagen wedstrijden exporteren (.ics)',
        icsDuplicateWarning:
          'Sommige agenda’s kunnen wedstrijden dupliceren als je hetzelfde .ics-bestand opnieuw importeert. Native synchronisatie is betrouwbaarder voor updates.',
        icsExportError: 'Het .ics-bestand kan niet worden gemaakt of gedeeld.',
        selectYourDates: 'Filteren op periode',
        filterInterval: 'Filteren op tijdsinterval',
        validate: 'Bevestigen',
        showAllResults: 'Alle resultaten tonen',
        enableHistory: 'Geschiedenis inschakelen',
        previousAvailableDate: 'Vorige beschikbare datum',
        nextAvailableDate: 'Volgende beschikbare datum',
        today: 'Vandaag',
      };
      break;
    case 'pt':
      translation = {
        all: 'TODOS',
        gamesOfDay: 'Jogos do dia',
        remainingGames: 'Jogos restantes',
        focusTeam: 'Siga um time',
        calendars: 'Agenda',
        connection: 'Conexão',
        noResults: 'Sem resultados',
        noExactResults: 'Nenhum resultado exato',
        closestMatches: 'Resultados mais próximos',
        inProgress: 'Em andamento',
        scheduled: 'Agendado',
        canceled: 'Cancelado',
        noOptionsAvailable: 'Nenhuma opção disponível',
        wrongPage: 'Esta página não existe.',
        homeScreen: 'Ir para a página inicial!',
        selectAll: 'Selecionar tudo',
        Filter: 'Filtrar',
        ended: 'Encerrado',
        yourFav: 'Seus times favoritos',
        register: 'Salvar',
        cancel: 'Cancelar',
        deleteSelection: 'Excluir seleção',
        selectGame: 'Selecionar jogo',
        deselectGame: 'Desmarcar jogo',
        deleteAllFavorites: 'Excluir todos os favoritos',
        addColumn: 'Adicionar coluna',
        removeColumn: 'Remover coluna',
        select: 'Selecione sua opção',
        selectMultiple: 'Selecione suas opções',
        nothing: 'Nada',
        filterTeams: 'Filtrar times',
        filterLeagues: 'Filtrar ligas',
        filterMonths: 'Filtrar meses',
        findTeam: 'Encontrar um time',
        leagueSurveilled: 'Liga(s) a exibir',
        score: 'Placar final',
        favorites: 'FAVORITOS',
        followLive: 'Seguir ao vivo',
        scoreView: 'Mostrar placares',
        localizeArena: 'Localizar estádio',
        removeFromFavorites: 'Remover dos favoritos',
        downloadICS: 'Arquivo .ics',
        gameDetails: 'Detalhes do jogo',
        events: 'Eventos',
        final: 'Final',
        standings: 'Classificação',
        currentScore: 'Placar atual',
        showHidePreviousScores: 'Mostrar/Ocultar placar anterior',
        postponedGame: 'Jogo adiado',
        delayedGame: 'Jogo interrompido',
        signInWithGoogle: 'Iniciar sesión con Google',
        signOut: 'Sair',
        authentication: 'Identifique-se',
        continueWithEmail: 'Inscreva-se / Entrar',
        forgotPassword: 'Esqueceu a senha?',
        loggedInAs: 'Conectado como:',
        passwordResetSent: 'Um link de redefinição de senha foi enviado para o seu e-mail!',
        incorrectPassword: 'Senha incorrecta para esta conta. Por favor, tente novamente.',
        authError: 'Erro de autenticação: ',
        loginError: 'Erro de login: ',
        enterEmailFirst: 'Por favor, insira seu e-mail primeiro.',
        resetError: 'Erro de redefinição: ',
        connectionError: 'Erro de conexão: ',
        noUserLoggedIn: 'Nenhum usuário conectado.',
        confirmDeleteAccount:
          'Tem certeza de que deseja excluir permanentemente sua conta? Esta ação não pode ser desfeita.',
        accountDeleted: 'Sua conta foi excluída com sucesso.',
        recentLoginRequired: 'Por motivos de segurança, saia e entre novamente antes de excluir sua conta.',
        deletionError: 'Erro de exclusão: ',
        deleteAccount: 'Excluir conta',
        emailPlaceholder: 'E-mail',
        passwordPlaceholder: 'Senha',
        signIn: 'Entrar',
        signUp: 'Inscreva-se',
        noAccount: 'Não tem uma conta?',
        alreadyHaveAccount: 'Já tem uma conta?',
        passwordConfirmPlaceholder: 'Confirmar senha',
        passwordsDoNotMatch: 'As senhas não coincidem.',
        userNotFound: 'Conta não encontrada.',
        emailAlreadyInUse: 'Este e-mail já está em uso.',
        invalidCredentials: 'E-mail ou senha incorretos.',
        or: 'ou',
        profile: 'Meu Perfil',
        changePreferences: 'Alterar preferências',
        nativeCalendarSync: 'Sincronização do calendário nativo',
        syncBookmarkedMatches: 'Sincronizar partidas salvas',
        enableCalendarSync: 'Ativar sincronização do calendário',
        disableCalendarSync: 'Desativar sincronização do calendário',
        nativeCalendarUnavailable: 'Disponível apenas no iOS e Android.',
        calendarPermissionDenied: 'O acesso ao calendário foi negado ou restringido.',
        calendarSyncError: 'Falha ao sincronizar o calendário. Verifique as permissões.',
        addToCalendar: 'Adicionar à minha agenda',
        downloadAllICS: 'Exportar todas as partidas salvas (.ics)',
        icsDuplicateWarning:
          'Alguns calendários podem duplicar partidas se você importar o mesmo arquivo .ics novamente. A sincronização nativa é mais confiável para atualizações.',
        icsExportError: 'Não foi possível criar ou compartilhar o arquivo .ics.',
        selectYourDates: 'Filtrar por período',
        filterInterval: 'Filtrar por intervalo',
        validate: 'Conferma',
        showAllResults: 'Mostrar todos os resultados',
        enableHistory: 'Ativar o histórico',
        previousAvailableDate: 'Data anterior disponível',
        nextAvailableDate: 'Próxima data disponível',
        today: 'Hoje',
      };
      break;
    case 'ru':
      translation = {
        all: 'ВСЕ',
        gamesOfDay: 'Игры дня',
        remainingGames: 'Оставшиеся игры',
        focusTeam: 'Следить за командой',
        calendars: 'Агенда',
        connection: 'Подключение',
        noResults: 'Нет результатов',
        noExactResults: 'Нет точных совпадений',
        closestMatches: 'Ближайшие совпадения',
        inProgress: 'В процессе',
        scheduled: 'Запланировано',
        canceled: 'Отменено',
        noOptionsAvailable: 'Нет доступных вариантов',
        wrongPage: 'Эта страница не существует.',
        homeScreen: 'Перейти на главную страницу!',
        selectAll: 'Выбрать все',
        Filter: 'Фильтровать',
        ended: 'Завершено',
        yourFav: 'Ваши любимые команды',
        register: 'Сохранить',
        cancel: 'Отмена',
        deleteSelection: 'Удалить выделение',
        selectGame: 'Выбрать матч',
        deselectGame: 'Снять выбор матча',
        deleteAllFavorites: 'Удалить все избранные матчи',
        addColumn: 'Добавить столбец',
        removeColumn: 'Удалить столбец',
        select: 'Выберите свой вариант',
        selectMultiple: 'Выберите несколько вариантов',
        nothing: 'Ничего',
        filterTeams: 'Фильтровать команды',
        filterLeagues: 'Фильтровать лиги',
        filterMonths: 'Фильтровать месяцы',
        findTeam: 'Найти команду',
        leagueSurveilled: 'Лиги для отображения',
        score: 'Итоговый счет',
        favorites: 'ИЗБРАННОЕ',
        followLive: 'Следить в прямом эфире',
        scoreView: 'Показать результаты',
        localizeArena: 'Локализовать стадион',
        removeFromFavorites: 'Удалить из избранного',
        downloadICS: 'Файл .ics',
        gameDetails: 'Детали игры',
        events: 'События',
        final: 'Финал',
        standings: 'Таблица',
        currentScore: 'Текущий счет',
        showHidePreviousScores: 'Показать/скрыть предыдущие счета',
        postponedGame: 'Игра отложена',
        delayedGame: 'Матч прерван',
        signInWithGoogle: 'Войти с помощью Google',
        signOut: 'Выйти',
        authentication: 'Идентифицируйте себя',
        continueWithEmail: 'Зарегистрироваться / Войти',
        forgotPassword: 'Забыли пароль?',
        loggedInAs: 'Вы вошли как:',
        passwordResetSent: 'Ссылка для сброса пароля была отправлена на вашу электронную почту!',
        incorrectPassword: 'Неверный пароль для этой учетной записи. Пожалуйста, попробуйте еще раз.',
        authError: 'Ошибка аутентификации: ',
        loginError: 'Ошибка входа: ',
        enterEmailFirst: 'Пожалуйста, сначала введите свой адрес электронной почты.',
        resetError: 'Ошибка сброса: ',
        connectionError: 'Ошибка подключения: ',
        noUserLoggedIn: 'Нет вошедших пользователей.',
        confirmDeleteAccount: 'Вы уверены, что хотите навсегда удалить свой аккаунт? Это действие нельзя отменить.',
        accountDeleted: 'Ваш аккаунт был успешно удален.',
        recentLoginRequired:
          'В целях безопасности, пожалуйста, выйдите из системы и войдите снова перед удалением аккаунта.',
        deletionError: 'Ошибка удаления: ',
        deleteAccount: 'Удалить аккаунт',
        emailPlaceholder: 'Электронная почта',
        passwordPlaceholder: 'Пароль',
        signIn: 'Войти',
        signUp: 'Зарегистрироваться',
        noAccount: 'Нет аккаунта?',
        alreadyHaveAccount: 'Уже есть аккаунт?',
        passwordConfirmPlaceholder: 'Подтвердите пароль',
        passwordsDoNotMatch: 'Пароли не совпадают.',
        userNotFound: 'Аккаунт не найден.',
        emailAlreadyInUse: 'Этот email уже используется.',
        invalidCredentials: 'Неверный email или пароль.',
        or: 'или',
        profile: 'Мой профиль',
        changePreferences: 'Изменить настройки',
        nativeCalendarSync: 'Синхронизация с календарём устройства',
        syncBookmarkedMatches: 'Синхронизировать сохранённые матчи',
        enableCalendarSync: 'Включить синхронизацию календаря',
        disableCalendarSync: 'Отключить синхронизацию календаря',
        nativeCalendarUnavailable: 'Доступно только на iOS и Android.',
        calendarPermissionDenied: 'Доступ к календарю запрещён или ограничен.',
        calendarSyncError: 'Не удалось синхронизировать календарь. Проверьте разрешения.',
        addToCalendar: 'Добавить в мой календарь',
        downloadAllICS: 'Экспортировать все сохранённые матчи (.ics)',
        icsDuplicateWarning:
          'Некоторые календари могут дублировать матчи при повторном импорте одного файла .ics. Для обновлений надёжнее использовать синхронизацию устройства.',
        icsExportError: 'Не удалось создать или отправить файл .ics.',
        selectYourDates: 'Filtrar por período',
        filterInterval: 'Фильтровать по интервалу',
        validate: 'Применить',
        showAllResults: 'Показать все результаты',
        enableHistory: 'Включить историю',
        previousAvailableDate: 'Предыдущая доступная дата',
        nextAvailableDate: 'Следующая доступная дата',
        today: 'Сегодня',
      };
      break;
    case 'zh':
      translation = {
        all: '所有',
        gamesOfDay: '当天的比赛',
        remainingGames: '剩余比赛',
        focusTeam: '关注一个团队',
        calendars: '议程',
        connection: '连接',
        noResults: '没有结果',
        noExactResults: '没有完全匹配的结果',
        closestMatches: '最相近的结果',
        inProgress: '进行中',
        scheduled: '已安排',
        canceled: '已取消',
        noOptionsAvailable: '没有可用选项',
        wrongPage: '此页面不存在。',
        homeScreen: '前往首页！',
        selectAll: '全选',
        Filter: '筛选',
        ended: '已结束',
        yourFav: '你最喜欢的球队',
        register: '保存',
        cancel: '取消',
        deleteSelection: '删除选择',
        selectGame: '选择比赛',
        deselectGame: '取消选择比赛',
        deleteAllFavorites: '删除所有收藏比赛',
        addColumn: '添加列',
        removeColumn: '删除列',
        select: '选择你的选择',
        selectMultiple: '选择多个选项',
        nothing: '无',
        filterTeams: '筛选球队',
        filterLeagues: '筛选联赛',
        filterMonths: '筛选月份',
        findTeam: '查找球队',
        leagueSurveilled: '要显示的联赛',
        score: '最终得分',
        favorites: '收藏',
        followLive: '关注直播',
        scoreView: '显示比分',
        localizeArena: '本地化球馆',
        removeFromFavorites: '从收藏中移除',
        downloadICS: 'ICS文件',
        gameDetails: '比赛详情',
        events: '事件',
        final: '最终',
        standings: '排名',
        currentScore: '当前得分',
        showHidePreviousScores: '显示/隐藏之前的比分',
        postponedGame: '比赛推迟',
        delayedGame: '比赛中断',
        signInWithGoogle: '使用Google登录',
        signOut: '退出登录',
        authentication: '身份验证',
        continueWithEmail: '注册 / 登录',
        forgotPassword: '忘记密码？',
        loggedInAs: '登录身份：',
        passwordResetSent: '重置密码链接已发送到您的邮箱！',
        incorrectPassword: '此帐户的密码不正确。请重试。',
        authError: '身份验证错误：',
        loginError: '登录错误：',
        enterEmailFirst: '请先输入您的电子邮件地址。',
        resetError: '重置错误：',
        connectionError: '连接错误：',
        noUserLoggedIn: '当前没有用户登录。',
        confirmDeleteAccount: '您确定要永久删除您的帐户吗？此操作无法撤销。',
        accountDeleted: '您的帐户已成功删除。',
        recentLoginRequired: '为了安全起见，请在删除帐户之前先退出并重新登录。',
        deletionError: '删除错误：',
        deleteAccount: '删除帐户',
        emailPlaceholder: '电子邮件地址',
        passwordPlaceholder: '密码',
        signIn: '登录',
        signUp: '注册',
        noAccount: '还没有账号？',
        alreadyHaveAccount: '已经有账号？',
        passwordConfirmPlaceholder: '确认密码',
        passwordsDoNotMatch: '密码不匹配。',
        userNotFound: '找不到帐户。',
        emailAlreadyInUse: '此电子邮件已被使用。',
        invalidCredentials: '电子邮件或密码错误。',
        or: '或',
        profile: '我的资料',
        changePreferences: '更改偏好',
        nativeCalendarSync: '同步设备日历',
        syncBookmarkedMatches: '同步已收藏的比赛',
        enableCalendarSync: '开启日历同步',
        disableCalendarSync: '关闭日历同步',
        nativeCalendarUnavailable: '仅适用于 iOS 和 Android。',
        calendarPermissionDenied: '日历访问权限被拒绝或受限。',
        calendarSyncError: '日历同步失败，请检查权限。',
        addToCalendar: '添加到我的日历',
        downloadAllICS: '导出所有已收藏的比赛 (.ics)',
        icsDuplicateWarning:
          '重复导入同一个 .ics 文件时，某些日历可能会创建重复赛事。需要更新时，设备日历同步更可靠。',
        icsExportError: '无法创建或分享 .ics 文件。',
        selectYourDates: '按时间段筛选',
        filterInterval: '按区间筛选',
        validate: '确认',
        showAllResults: '显示所有结果',
        enableHistory: '启用历史记录',
        previousAvailableDate: '上一个有比赛的日期',
        nextAvailableDate: '下一个有比赛的日期',
        today: '今天',
      };
      break;
    default:
      translation = {
        all: 'ALL',
        gamesOfDay: 'Games of the day',
        remainingGames: 'Remaining games',
        focusTeam: 'Follow a team',
        calendars: 'Agenda',
        connection: 'Connection',
        noResults: 'No results',
        noExactResults: 'No exact matches for',
        closestMatches: 'Closest matches',
        inProgress: 'In progress',
        scheduled: 'Scheduled',
        canceled: 'Canceled',
        noOptionsAvailable: 'No options available',
        wrongPage: "This screen doesn't exist.",
        homeScreen: 'Go to home screen!',
        selectAll: 'Select All',
        Filter: 'Filter',
        ended: 'Ended',
        yourFav: 'Your favorite teams',
        register: 'Save',
        cancel: 'Cancel',
        deleteSelection: 'Delete Selection',
        selectGame: 'Select game',
        deselectGame: 'Deselect game',
        deleteAllFavorites: 'Delete all favorites',
        addColumn: 'Add Column',
        removeColumn: 'Remove Column',
        select: 'Select your choice',
        selectMultiple: 'Select your choices',
        nothing: 'Nothing',
        filterTeams: 'Filter teams',
        filterLeagues: 'Filter leagues',
        filterMonths: 'Filter months',
        findTeam: 'Find a Team',
        leagueSurveilled: 'League(s) to display',
        score: 'Final Score',
        favorites: 'FAVORITES',
        followLive: 'Follow Live',
        scoreView: 'Show scores',
        localizeArena: 'Localize Arena',
        removeFromFavorites: 'Remove from favorites',
        downloadICS: 'ICS File',
        gameDetails: 'Game Details',
        events: 'Events',
        final: 'Final',
        standings: 'Standings',
        currentScore: 'Current Score',
        showHidePreviousScores: 'Show/Hide Previous Scores',
        postponedGame: 'Postponed Game',
        delayedGame: 'Match Interrupted',
        signInWithGoogle: 'Sign in with Google',
        signOut: 'Sign out',
        authentication: 'Please sign in',
        continueWithEmail: 'Sign up / Sign in',
        forgotPassword: 'Forgot Password?',
        loggedInAs: 'Logged in as:',
        passwordResetSent: 'A password reset link has been sent to your email inbox!',
        incorrectPassword: 'Incorrect password for this account. Please try again.',
        authError: 'Authentication error: ',
        loginError: 'Login error: ',
        enterEmailFirst: 'Please enter your email address first.',
        resetError: 'Reset error: ',
        connectionError: 'Connection error: ',
        noUserLoggedIn: 'No user currently logged in.',
        confirmDeleteAccount: 'Are you sure you want to delete your account? This cannot be undone.',
        accountDeleted: 'Account successfully deleted.',
        recentLoginRequired: 'Please log out and back in before deleting your account.',
        deletionError: 'Deletion error: ',
        deleteAccount: 'Delete Account',
        emailPlaceholder: 'Email Address',
        passwordPlaceholder: 'Password',
        signIn: 'Sign In',
        signUp: 'Sign Up',
        noAccount: 'No account yet?',
        alreadyHaveAccount: 'Already have an account?',
        passwordConfirmPlaceholder: 'Confirm Password',
        passwordsDoNotMatch: 'Passwords do not match.',
        userNotFound: 'No account found for this email.',
        emailAlreadyInUse: 'This email is already in use.',
        invalidCredentials: 'Incorrect email or password.',
        or: 'or',
        profile: 'My Profile',
        changePreferences: 'Change my preferences',
        nativeCalendarSync: 'Native calendar sync',
        syncBookmarkedMatches: 'Sync bookmarked matches',
        enableCalendarSync: 'Enable calendar sync',
        disableCalendarSync: 'Disable calendar sync',
        nativeCalendarUnavailable: 'Available only on iOS and Android.',
        calendarPermissionDenied: 'Calendar access was denied or restricted.',
        calendarSyncError: 'Calendar sync failed. Check permissions and try again.',
        addToCalendar: 'Add to my calendar',
        downloadAllICS: 'Export all bookmarked matches (.ics)',
        icsDuplicateWarning:
          'Some calendar apps may duplicate matches when you import the same .ics file again. Native sync is more reliable for updates.',
        icsExportError: 'Could not create or share the .ics file.',
        selectYourDates: 'Filter by period',
        filterInterval: 'Filter by interval',
        validate: 'Validate',
        showAllResults: 'Show all results',
        enableHistory: 'Enable history',
        previousAvailableDate: 'Previous available date',
        nextAvailableDate: 'Next available date',
        today: 'Today',
      };
      break;
  }
  return translation[word] ?? '';
};

export interface FilterAccordionLabelParams {
  /** Translated prefix, e.g. "Filter by league / team" */
  prefix: string;
  /** Label shown when no specific filter is active */
  fallbackLabel: string;
  /** Selected league value (e.g. "NFL"). Ignored when ALL/FAVORITES/BOOKMARKS */
  activeFilter?: string;
  /** If a team is selected, its league code (e.g. "MLB") and short name (e.g. "CHC") */
  selectedTeam?: { league?: string; abbrev?: string } | null;
  /** Whether the accordion is expanded — when true the fallback label is shown */
  expanded?: boolean;
}

export interface FilterAccordionLabelResult {
  /** Translated prefix, e.g. "Filter by league / team" */
  prefix: string;
  /** The dynamic value shown after the colon, e.g. "MLB/CHC" or "NFL" */
  value: string;
}

/**
 * Builds an accordion label for filter sections, only showing the dynamic
 * selection when the accordion is closed (collapsed). Reusable across screens.
 *
 * Returns `{ prefix, value }` so callers can render the value with the same
 * styling as the date filter (e.g. `<i><b>value</b></i>`).
 *
 * Examples:
 * - no filter:        { prefix: "Filter by league / team", value: "" }
 * - league selected:  { prefix: "Filter by league / team", value: "NFL" }
 * - team selected:    { prefix: "Filter by league / team", value: "MLB/CHC" }
 * - expanded:         { prefix: "Filter by league / team", value: "" }
 */
export const getFilterAccordionLabel = ({
  prefix,
  fallbackLabel,
  activeFilter,
  selectedTeam,
  expanded = false,
}: FilterAccordionLabelParams): FilterAccordionLabelResult => {
  if (!expanded) {
    if (selectedTeam?.league && selectedTeam?.abbrev) {
      return { prefix, value: `${selectedTeam.league} / ${selectedTeam.abbrev}` };
    }
    if (activeFilter && activeFilter !== 'ALL' && activeFilter !== 'FAVORITES' && activeFilter !== 'BOOKMARKS') {
      return { prefix, value: activeFilter };
    }
  }
  return { prefix: fallbackLabel, value: '' };
};

export const brightenColor = (color: string, amount = 100) => {
  if (!color || !color.startsWith('#')) return color;

  let hex = color.replace('#', '');
  if (hex.length === 3)
    hex = hex
      .split('')
      .map((c: string) => c + c)
      .join('');

  const r = Math.min(255, Math.max(0, parseInt(hex.substring(0, 2), 16) + amount));
  const g = Math.min(255, Math.max(0, parseInt(hex.substring(2, 4), 16) + amount));
  const b = Math.min(255, Math.max(0, parseInt(hex.substring(4, 6), 16) + amount));

  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
};
