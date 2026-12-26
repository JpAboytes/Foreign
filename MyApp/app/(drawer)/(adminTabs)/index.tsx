import React, { useCallback, useState } from 'react';
import { 
  StyleSheet, 
  Text, 
  View, 
  TouchableOpacity, 
  SafeAreaView, 
  StatusBar,
  ActivityIndicator,
  ScrollView
} from 'react-native';
import { Ionicons, MaterialIcons, FontAwesome5, MaterialCommunityIcons } from '@expo/vector-icons';
import { getAdminCounts, type AdminCategory, type AdminCounts } from '../../../services/adminService';
import { useFocusEffect, useRouter } from 'expo-router';
import MaxWidthContainer from '../../../components/MaxWidthContainer';

import { logError } from '../../../services/monitoring';
export default function App() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  // null = no se pudo contar; se muestra «—» para no confundirlo con cero.
  const [counts, setCounts] = useState<Record<keyof AdminCounts, number | null>>({
    students: null,
    mentors: null,
    posts: null,
    locations: null,
    forums: null,
    universities: null,
  });

  // Al regresar de una pantalla del panel, los totales pudieron cambiar.
  useFocusEffect(useCallback(() => {
    getAdminCounts()
      .then(setCounts)
      .catch((error) => logError('Error fetching counts', error))
      .finally(() => setLoading(false));
  }, []));

  const openCategory = (category: AdminCategory) =>
    router.push({ pathname: '/(drawer)/(adminTabs)/manageUsers', params: { category } });

  const sections = [
    {
      id: 'students',
      title: 'Estudiantes',
      icon: <Ionicons name="person-outline" size={28} color="#b388ff" />,
      count: counts.students,
      action: 'Ir a la gestión de Estudiantes',
      onPress: () => openCategory('users')
    },
    {
      id: 'mentors',
      title: 'Mentores',
      icon: <FontAwesome5 name="chalkboard-teacher" size={28} color="#b388ff" />,
      count: counts.mentors,
      action: 'Ir a la gestión de Mentores',
      onPress: () => router.push('/(drawer)/(adminTabs)/manageMentors')
    },
    {
      id: 'posts',
      title: 'Publicaciones',
      icon: <MaterialCommunityIcons name="post-outline" size={28} color="#b388ff" />,
      count: counts.posts,
      action: 'Ir a la gestión de Publicaciones',
      onPress: () => openCategory('posts')
    },
    {
      id: 'locations',
      title: 'Ubicaciones',
      icon: <MaterialIcons name="location-on" size={28} color="#b388ff" />,
      count: counts.locations,
      action: 'Ir a la gestión de Ubicaciones',
      onPress: () => openCategory('locations')
    },
    {
      id: 'forums',
      title: 'Foros',
      icon: <MaterialCommunityIcons name="forum-outline" size={28} color="#b388ff" />,
      count: counts.forums,
      action: 'Ir a la gestión de Foros',
      onPress: () => openCategory('forums')
    },
    {
      id: 'universities',
      title: 'Universidades',
      icon: <Ionicons name="school-outline" size={28} color="#b388ff" />,
      count: counts.universities,
      countLabel: 'Solicitudes por revisar',
      action: 'Ir a la gestión de Universidades',
      onPress: () => router.push('/(drawer)/(adminTabs)/universities')
    },
    {
      id: 'reports',
      title: 'Reportes',
      countLabel: 'Cola de moderación',
      icon: <MaterialIcons name="flag" size={28} color="#b388ff" />,
      action: 'Ir a la cola de moderación',
      onPress: () => router.push('/(drawer)/(adminTabs)/reports')
    }
  ];

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      <MaxWidthContainer>
        <ScrollView 
          showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        >
          {sections.map((section) => (
            <View key={section.id} style={styles.sectionContainer}>
              <Text style={styles.subtitle}>Gestión de {section.title}</Text>
              <View style={styles.card}>
                {section.icon}
                {section.count === undefined ? null : loading ? (
                  <ActivityIndicator size="large" color="#b388ff" style={styles.loader} />
                ) : (
                  <Text
                    testID={`admin-count-${section.id}`}
                    accessibilityLabel={section.count === null ? 'No se pudo cargar el total' : undefined}
                    style={styles.countNumber}
                  >
                    {section.count ?? '—'}
                  </Text>
                )}
                <Text style={styles.countLabel}>{section.countLabel ?? `Total de ${section.title}`}</Text>
              </View>
              <TouchableOpacity
                testID={`admin-open-${section.id}`}
                accessibilityRole="button"
                style={styles.button}
                onPress={section.onPress}
              >
                <Text style={styles.buttonText}>{section.action}</Text>
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>
      </MaxWidthContainer>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  scrollContent: {
    paddingVertical: 20,
  },
  sectionContainer: {
    marginBottom: 30,
  },
  subtitle: {
    color: '#b388ff',
    fontSize: 24,
    textAlign: 'center',
    marginBottom: 20,
    fontWeight: 'bold',
  },
  card: {
    backgroundColor: '#1a1a1a',
    borderRadius: 10,
    padding: 20,
    alignItems: 'center',
    marginHorizontal: 20,
    marginVertical: 10,
    minHeight: 120,
    justifyContent: 'center',
  },
  countNumber: {
    color: '#fff',
    fontSize: 36,
    fontWeight: 'bold',
    marginVertical: 5,
  },
  countLabel: {
    color: '#fff',
    fontSize: 14,
  },
  button: {
    backgroundColor: '#b388ff',
    borderRadius: 25,
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignItems: 'center',
    marginHorizontal: 20,
    marginTop: 20,
  },
  buttonText: {
    color: '#000',
    fontSize: 16,
    fontWeight: '500',
  },
  loader: {
    marginVertical: 10,
  },
});