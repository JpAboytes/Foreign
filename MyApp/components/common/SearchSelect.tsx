import React, { useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAnnouncement } from '../../hooks/useAnnouncement';
import { colors, radius, spacing } from '../../theme';
import { matchesSearch } from '../../utils/profileOptions';
import AppText from '../ui/AppText';
import CardListSkeleton from '../ui/CardListSkeleton';
import SearchField from '../ui/SearchField';
import EmptyState from './EmptyState';
import ErrorState from './ErrorState';
import FullScreenModal from './FullScreenModal';

export interface SelectOption {
  key: string;
  title: string;
  subtitle?: string;
  /** Texto extra por el que también se puede buscar. */
  keywords?: string;
}

interface Props {
  label: string;
  placeholder: string;
  title: string;
  searchPlaceholder: string;
  options: SelectOption[];
  selectedKey?: string;
  /** Texto del campo cerrado; por defecto, el título de la opción elegida. */
  valueText?: string;
  onSelect: (key: string) => void;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  /** Contenido al final de la lista; recibe la búsqueda actual y cómo cerrar. */
  renderFooter?: (search: string, close: () => void) => React.ReactNode;
  /** Reemplaza el campo cerrado, p. ej. por un enlace. */
  renderTrigger?: (open: () => void) => React.ReactNode;
  /** Error junto al campo. */
  invalid?: string;
  testID?: string;
}

/** Campo que abre una lista a pantalla completa con buscador. */
export default function SearchSelect({
  label,
  placeholder,
  title,
  searchPlaceholder,
  options,
  selectedKey,
  valueText,
  onSelect,
  icon,
  loading = false,
  error = null,
  onRetry,
  renderFooter,
  renderTrigger,
  invalid,
  testID,
}: Props) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const value = valueText || options.find((option) => option.key === selectedKey)?.title;
  const visible = options.filter((option) =>
    matchesSearch(`${option.title} ${option.subtitle ?? ''} ${option.keywords ?? ''}`, search)
  );

  const close = () => {
    setOpen(false);
    setSearch('');
  };

  const footer = renderFooter?.(search, close);

  const renderEmpty = () => {
    if (loading) return (
      <View style={styles.skeleton}>
        <CardListSkeleton label="Cargando opciones" height={56} rounded="small" count={6} />
      </View>
    );
    if (error) return <ErrorState message={error} onRetry={() => onRetry?.()} />;
    return <EmptyState icon="search-outline" message={search.trim() ? `No encontramos «${search.trim()}».` : 'No encontramos resultados.'} />;
  };

  useAnnouncement(invalid);

  return (
    <View style={!renderTrigger && styles.field}>
      {renderTrigger ? (
        renderTrigger(() => setOpen(true))
      ) : (
        <>
          <AppText variant="label">{label}</AppText>
          <Pressable
            testID={testID}
            accessibilityRole="button"
            accessibilityLabel={`${label}: ${value || placeholder}`}
            accessibilityHint={invalid}
            style={({ pressed }) => [styles.button, !!invalid && styles.invalid, pressed && styles.pressed]}
            onPress={() => setOpen(true)}
          >
            <AppText color={value ? colors.text : colors.textMuted} style={styles.value}>
              {value || placeholder}
            </AppText>
            <Ionicons name="chevron-down" size={20} color={colors.textMuted} />
          </Pressable>
          {!!invalid && (
            <AppText variant="caption" color={colors.pink} accessibilityLiveRegion="polite">
              {invalid}
            </AppText>
          )}
        </>
      )}

      <FullScreenModal visible={open} title={title} onClose={close} testID={testID && `${testID}-modal`}>
        <View style={styles.search}>
          <SearchField
            testID={testID && `${testID}-search`}
            label={searchPlaceholder}
            placeholder={searchPlaceholder}
            value={search}
            onChangeText={setSearch}
          />
        </View>
        <FlatList
          data={loading || error ? [] : visible}
          keyExtractor={(option) => option.key}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + spacing.xl }]}
          renderItem={({ item }) => {
            const selected = item.key === selectedKey;
            return (
              <Pressable
                testID={testID && `${testID}-option-${item.key}`}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={({ pressed }) => [styles.option, selected && styles.selected, pressed && styles.pressed]}
                onPress={() => {
                  onSelect(item.key);
                  close();
                }}
              >
                {icon && <Ionicons name={icon} size={22} color={colors.primary} />}
                <View style={styles.optionText}>
                  <AppText variant="label">{item.title}</AppText>
                  {!!item.subtitle && (
                    <AppText variant="caption" color={colors.textMuted}>
                      {item.subtitle}
                    </AppText>
                  )}
                </View>
                {selected && <Ionicons name="checkmark" size={22} color={colors.primary} />}
              </Pressable>
            );
          }}
          ListEmptyComponent={renderEmpty()}
          ListFooterComponent={footer ? <>{footer}</> : undefined}
        />
      </FullScreenModal>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 52,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xl - spacing.xs,
    borderWidth: 1,
    borderColor: colors.surface,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  invalid: { borderColor: colors.pink },
  pressed: { opacity: 0.75 },
  value: { flex: 1 },
  search: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  /** `CardListSkeleton` ya trae el margen de la pantalla. */
  skeleton: { marginHorizontal: -spacing.lg },
  list: { gap: spacing.xs, paddingHorizontal: spacing.lg },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.photo,
  },
  selected: { backgroundColor: colors.surface },
  optionText: { flex: 1, gap: 2 },
});
