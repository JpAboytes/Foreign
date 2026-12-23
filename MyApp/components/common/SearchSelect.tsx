import React, { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ErrorState from './ErrorState';
import { matchesSearch } from '../../utils/profileOptions';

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

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TouchableOpacity
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || placeholder}`}
        style={styles.button}
        onPress={() => setOpen(true)}
      >
        <Text style={[styles.value, !value && styles.placeholder]} numberOfLines={1}>
          {value || placeholder}
        </Text>
        <Ionicons name="chevron-down" size={20} color="#aaa" />
      </TouchableOpacity>

      <Modal
        visible={open}
        animationType="slide"
        onRequestClose={close}
        statusBarTranslucent
        navigationBarTranslucent
      >
        <View style={[styles.sheet, { paddingTop: insets.top }]}>
          <View style={styles.header}>
            <TouchableOpacity
              testID={testID && `${testID}-close`}
              accessibilityRole="button"
              accessibilityLabel="Regresar"
              style={styles.headerButton}
              onPress={close}
            >
              <Ionicons name="arrow-back" size={24} color="#fff" />
            </TouchableOpacity>
            <Text style={styles.headerTitle} accessibilityRole="header">{title}</Text>
            <View style={styles.headerButton} />
          </View>

          <View style={styles.searchBox}>
            <Ionicons name="search" size={20} color="#aaa" />
            <TextInput
              testID={testID && `${testID}-search`}
              accessibilityLabel={searchPlaceholder}
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder={searchPlaceholder}
              placeholderTextColor="#aaa"
              autoCorrect={false}
            />
          </View>

          <FlatList
            data={loading || error ? [] : visible}
            keyExtractor={(option) => option.key}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 20 }]}
            renderItem={({ item }) => {
              const selected = item.key === selectedKey;
              return (
                <TouchableOpacity
                  testID={testID && `${testID}-option-${item.key}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={styles.option}
                  onPress={() => {
                    onSelect(item.key);
                    close();
                  }}
                >
                  {icon && <Ionicons name={icon} size={22} color="#bb86fc" />}
                  <View style={styles.optionText}>
                    <Text style={styles.optionTitle}>{item.title}</Text>
                    {!!item.subtitle && <Text style={styles.optionSubtitle}>{item.subtitle}</Text>}
                  </View>
                  {selected && <Ionicons name="checkmark" size={22} color="#bb86fc" />}
                </TouchableOpacity>
              );
            }}
            ListEmptyComponent={
              loading ? (
                <ActivityIndicator size="large" color="#bb86fc" style={styles.loader} />
              ) : error ? (
                <ErrorState message={error} onRetry={() => onRetry?.()} />
              ) : (
                <Text style={styles.empty}>No encontramos resultados.</Text>
              )
            }
            ListFooterComponent={footer ? <>{footer}</> : undefined}
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { marginBottom: 16 },
  label: { color: '#ccc', fontSize: 14, fontWeight: '600', marginBottom: 6 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#444',
    backgroundColor: '#1e1e1e',
  },
  value: { flex: 1, color: '#fff', fontSize: 16, marginRight: 8 },
  placeholder: { color: '#aaa' },
  sheet: { flex: 1, backgroundColor: '#121212' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingHorizontal: 6,
    backgroundColor: '#1e1e1e',
  },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    margin: 20,
    marginBottom: 8,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#bb86fc',
    borderRadius: 10,
    backgroundColor: '#1e1e1e',
  },
  searchInput: { flex: 1, minHeight: 48, marginLeft: 10, color: '#fff', fontSize: 16 },
  list: { paddingHorizontal: 20 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#2c2c2c',
  },
  optionText: { flex: 1, marginHorizontal: 12 },
  optionTitle: { color: '#fff', fontSize: 16, fontWeight: '600' },
  optionSubtitle: { color: '#aaa', fontSize: 14, marginTop: 2 },
  loader: { marginVertical: 32 },
  empty: { color: '#aaa', fontSize: 16, textAlign: 'center', marginVertical: 24 },
});
