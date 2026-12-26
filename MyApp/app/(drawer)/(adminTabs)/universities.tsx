import React, { useRef, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaxWidthContainer from '../../../components/MaxWidthContainer';
import RejectRequestSheet from '../../../components/admin/RejectRequestSheet';
import RequestGroupCard from '../../../components/admin/RequestGroupCard';
import EmptyState from '../../../components/common/EmptyState';
import ErrorState from '../../../components/common/ErrorState';
import CardListSkeleton from '../../../components/ui/CardListSkeleton';
import LinkRow from '../../../components/ui/LinkRow';
import Notice from '../../../components/ui/Notice';
import SearchField from '../../../components/ui/SearchField';
import Segmented from '../../../components/ui/Segmented';
import { useAdminUniversities, useUniversityRequests } from '../../../hooks/useAdminUniversities';
import { ALREADY_RESOLVED, SAVE_FAILED } from '../../../hooks/useApproveUniversity';
import { rejectUniversityRequest, type AdminUniversity } from '../../../services/adminUniversityService';
import { logError } from '../../../services/monitoring';
import { colors, spacing } from '../../../theme';
import { Alert } from '../../../utils/alerts';
import { matchesSearch } from '../../../utils/profileOptions';
import type { RequestGroup } from '../../../utils/universityRequests';

type Tab = 'requests' | 'universities';

const summary = ({ name, campuses, domains }: AdminUniversity): string => {
  const domainText =
    domains.length === 0
      ? 'Sin dominio, nadie puede verificarse'
      : `${domains.length} ${domains.length === 1 ? 'dominio' : 'dominios'}`;
  return `${name}\n${campuses.length} campus · ${domainText}`;
};

export default function UniversitiesScreen() {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const requests = useUniversityRequests();
  const universities = useAdminUniversities();
  const [tab, setTab] = useState<Tab>('requests');
  const [search, setSearch] = useState('');
  const [rejecting, setRejecting] = useState<RequestGroup | null>(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);

  const pending = requests.items?.length ?? 0;
  const list = tab === 'requests' ? requests : universities;

  const reject = async (reason: string) => {
    if (!rejecting || busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      const status = await rejectUniversityRequest(rejecting.id, reason);
      if (status === 'invalid_reason') throw new Error('El servidor no aceptó el motivo');
      setRejecting(null);
      if (status === 'already_resolved') Alert.alert(ALREADY_RESOLVED);
      await requests.load();
    } catch (e) {
      logError('Error al rechazar la solicitud de universidad', e);
      Alert.alert(...SAVE_FAILED);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const listProps = {
    contentContainerStyle: [styles.list, { paddingBottom: bottom + spacing.xl }],
    keyboardShouldPersistTaps: 'handled' as const,
    ItemSeparatorComponent: Separator,
    refreshControl: (
      <RefreshControl
        refreshing={list.refreshing}
        onRefresh={list.refresh}
        tintColor={colors.primary}
        colors={[colors.primary]}
      />
    ),
  };
  // Con la lista a la vista, un error al actualizar no la quita.
  const staleNotice = list.error ? <Notice icon="alert-circle-outline" tone="bad" title={list.error} /> : undefined;

  const renderBody = () => {
    if (list.loading) {
      return tab === 'requests' ? (
        <CardListSkeleton key="requests" label="Cargando solicitudes" height={220} count={3} testID="requests-loading" />
      ) : (
        <CardListSkeleton key="universities" label="Cargando universidades" height={96} testID="universities-loading" />
      );
    }
    if (list.error && !list.items) return <ErrorState message={list.error} onRetry={list.reload} />;

    if (tab === 'requests') {
      return (
        <FlatList
          key="requests"
          {...listProps}
          data={requests.items ?? []}
          keyExtractor={(group) => group.id}
          ListHeaderComponent={staleNotice}
          ListHeaderComponentStyle={staleNotice && styles.header}
          renderItem={({ item }) => (
            <RequestGroupCard
              group={item}
              onReject={() => setRejecting(item)}
              onJoin={() => router.push({ pathname: '/(drawer)/(adminTabs)/joinUniversity', params: { requestId: item.id } })}
              onActivate={() =>
                router.push({ pathname: '/(drawer)/(adminTabs)/activateUniversity', params: { requestId: item.id } })
              }
            />
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <EmptyState icon="school-outline" message="No hay solicitudes por revisar." testID="requests-empty" />
            </View>
          }
        />
      );
    }

    const found = (universities.items ?? []).filter((item) =>
      matchesSearch(`${item.shortName} ${item.name} ${item.domains.map((d) => d.domain).join(' ')}`, search),
    );
    return (
      <FlatList
        key="universities"
        {...listProps}
        data={found}
        keyExtractor={(item) => item.shortName}
        ListHeaderComponent={
          <View style={styles.headerContent}>
            <SearchField
              label="Buscar universidad o dominio"
              placeholder="Buscar universidad o dominio"
              value={search}
              onChangeText={setSearch}
              testID="universities-search"
            />
            {staleNotice}
          </View>
        }
        ListHeaderComponentStyle={styles.header}
        renderItem={({ item }) => (
          <LinkRow
            icon="school-outline"
            title={item.shortName}
            text={summary(item)}
            testID={`university-${item.shortName}`}
            onPress={() =>
              router.push({ pathname: '/(drawer)/(adminTabs)/universityDetail', params: { shortName: item.shortName } })
            }
          />
        )}
        ListEmptyComponent={
          <EmptyState
            icon="search-outline"
            message={search.trim() ? `No encontramos «${search.trim()}».` : 'Todavía no hay universidades.'}
            testID="universities-empty"
          />
        }
      />
    );
  };

  return (
    <View style={styles.screen}>
      <MaxWidthContainer>
        <View style={styles.tabs}>
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: 'requests', label: pending > 0 ? `Solicitudes (${pending})` : 'Solicitudes', testID: 'tab-requests' },
              { value: 'universities', label: 'Universidades', testID: 'tab-universities' },
            ]}
          />
        </View>
        {renderBody()}
      </MaxWidthContainer>
      <RejectRequestSheet group={rejecting} saving={saving} onReject={reject} onClose={() => setRejecting(null)} />
    </View>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  tabs: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  list: { flexGrow: 1, padding: spacing.lg },
  empty: { flexGrow: 1, justifyContent: 'center' },
  header: { paddingBottom: spacing.lg },
  headerContent: { gap: spacing.md },
  separator: { height: spacing.lg },
});
