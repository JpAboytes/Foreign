import { describe, it, expect } from '@jest/globals';

// El proyecto no incluye los tipos de Node.
declare const __dirname: string;

const fs = require('fs');
const path = require('path');

/**
 * Criterio 11 del rediseño: lo ya rediseñado toma colores, redondeos y letra de `theme/`.
 * Cada entrega agrega aquí los archivos o carpetas que rediseña.
 */
const REDESIGNED = [
  'components/ui',
  'components/admin/AddDomainSheet.tsx',
  'components/admin/CampusLocationField.tsx',
  'components/admin/CheckFields.tsx',
  'components/admin/RejectRequestSheet.tsx',
  'components/admin/RequestGroupCard.tsx',
  'components/admin/ResolveRequestScreen.tsx',
  'app/(drawer)/(adminTabs)/universities.tsx',
  'app/(drawer)/(adminTabs)/activateUniversity.tsx',
  'app/(drawer)/(adminTabs)/joinUniversity.tsx',
  'app/(drawer)/(adminTabs)/universityDetail.tsx',
  'components/navigation',
  'components/auth',
  'components/chat',
  'components/forum',
  'components/feed',
  'components/friends',
  'components/map',
  'components/mentor',
  'components/moderation',
  'components/notifications',
  'components/suggestions',
  'components/common/Avatar.tsx',
  'components/roomies',
  'components/common/EmptyState.tsx',
  'components/common/ErrorState.tsx',
  'components/common/FullScreenModal.tsx',
  'components/common/LoadFailure.tsx',
  'components/common/SearchSelect.tsx',
  'components/profile',
  'app/(drawer)/_layout.tsx',
  'app/(drawer)/settings/index.tsx',
  'app/(drawer)/(tabs)/_layout.tsx',
  'app/(drawer)/(tabs)/feed.tsx',
  'components/raites',
  'app/extra/raites.tsx',
  'app/extra/raiteDetail.tsx',
  'app/extra/publishRaite.tsx',
  'app/extra/verifyUniversity.tsx',
  'app/extra/requestUniversity.tsx',
  'app/extra/universityRequest.tsx',
  'components/university',
  'components/plans',
  'app/extra/planes.tsx',
  'app/extra/planChat.tsx',
  'app/extra/planDetail.tsx',
  'app/extra/publishPlan.tsx',
  'app/(drawer)/(tabs)/forum.tsx',
  'app/(drawer)/(tabs)/map.tsx',
  'app/(drawer)/(tabs)/profile.tsx',
  'app/extra/friendProfile.tsx',
  'app/(drawer)/(tabs)/mentor.tsx',
  'app/+not-found.tsx',
  'app/auth-callback.tsx',
  'app/login.tsx',
  'app/reset-password.tsx',
  'app/extra/_layout.tsx',
  'app/extra/answerDetail.tsx',
  'app/extra/blockedUsers.tsx',
  'app/extra/chat.tsx',
  'app/extra/completeProfile.tsx',
  'app/extra/createPost.tsx',
  'app/extra/friendRequest.tsx',
  'app/extra/mentorList.tsx',
  'app/extra/messages.tsx',
  'app/extra/newQuestion.tsx',
  'app/extra/notifications.tsx',
  'app/extra/post.tsx',
  'app/extra/questionDetail.tsx',
  'app/extra/receivedChats.tsx',
  'app/extra/suggestions.tsx',
  'app/extra/roomies.tsx',
  'app/extra/roomieDetail.tsx',
  'app/extra/publishRoomie.tsx',
  'app/extra/myRoomies.tsx',
  'app/extra/roomieHabits.tsx',
];

const LOOSE_VALUES = [
  { name: 'color', pattern: /['"`]#[0-9a-fA-F]{3,8}\b|\b(rgb|hsl)a?\(|[cC]olor\b[^,;]*['"](white|black|gr[ae]y|red|green|blue|yellow|orange|pink|purple)['"]/ },
  { name: 'redondeo', pattern: /border\w*Radius:[^,}]*(?<![\w.])[1-9]/ },
  { name: 'tamaño de letra', pattern: /fontSize:[^,}]*(?<![\w.])\d/ },
  { name: 'peso de letra', pattern: /fontWeight:/ },
];

const looseValues = (line: string): string[] =>
  LOOSE_VALUES.filter(({ pattern }) => pattern.test(line)).map(({ name }) => name);

const root = path.resolve(__dirname, '../..');

const filesIn = (relative: string): string[] => {
  const full = path.join(root, relative);
  if (fs.statSync(full).isFile()) return [relative];
  return fs
    .readdirSync(full)
    .filter((entry: string) => entry !== '__tests__')
    .flatMap((entry: string) => filesIn(path.join(relative, entry)));
};

describe('lo rediseñado usa el tema', () => {
  it.each(REDESIGNED.flatMap(filesIn))('%s no escribe valores sueltos', (file) => {
    const lines: string[] = fs.readFileSync(path.join(root, file), 'utf8').split('\n');
    const found = lines.flatMap((line, i) =>
      looseValues(line).map((name) => `${name} en la línea ${i + 1}: ${line.trim()}`),
    );
    expect(found).toEqual([]);
  });
});

describe('la revisión detecta valores sueltos', () => {
  it.each([
    "color: 'white',",
    "backgroundColor: active ? colors.primary : '#fff',",
    "backgroundColor: 'rgba(255,0,0,1)',",
    'borderRadius: big ? 20 : 12,',
    'borderTopLeftRadius: 8 }',
    'fontSize: big ? 15 : 17,',
    "fontWeight: 'bold',",
  ])('%s', (line) => {
    expect(looseValues(line)).toHaveLength(1);
  });

  it.each(['borderRadius: radius.card,', 'borderRadius: flat ? 0 : radius.photo,', 'color: colors.text,', '...type.body,'])(
    'deja pasar %s',
    (line) => {
      expect(looseValues(line)).toEqual([]);
    },
  );
});
