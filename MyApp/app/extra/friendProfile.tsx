import React from 'react';
import { 
  View, 
  StyleSheet, 
  SafeAreaView, 
  ActivityIndicator, 
  Text,
  RefreshControl,
  ScrollView,
  Alert,
  Platform
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useUser } from '../../context/UserContext';
import * as ImagePicker from 'expo-image-picker';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import ProfileHeader from '../../components/profile/ProfileHeader';
import ProfilePostsGrid from '../../components/profile/ProfilePostsGrid';
import ProfileEditForm from '../../components/profile/ProfileEditForm';
import { useProfile } from '../../hooks/useProfile';
import PostDetailModal from '../../components/feed/PostDetailModal';
import { usePosts } from '../../hooks/usePosts';
import { useComments } from '../../hooks/useComments';
import ModerationActions from '../../components/moderation/ModerationActions';
import { Post } from '../../services/postService';
import ErrorState from '../../components/common/ErrorState';
import EmptyState from '../../components/common/EmptyState';


import { logError } from '../../services/monitoring';
export default function FriendProfile() {
  const { uid } = useLocalSearchParams();
  const router = useRouter();
  // El usuario de la sesión: likes y comentarios se hacen a su nombre, no al del perfil que se ve.
  const { user, userProfile: currentUserProfile, refreshProfile: refreshSessionProfile } = useUser();
  const currentUserId = user?.id ?? null;
  
  // Si no hay uid en params, usar el currentUserId
  const targetUserId = uid ? String(uid) : currentUserId || '';
  
  const {
    profile,
    posts,
    friendStatus,
    loading,
    refreshing,
    editing,
    isOwnProfile,
    error,
    reload,
    setEditing,
    refreshProfile,
    updateProfile,
    updatePhoto,
    sendRequest,
    acceptRequest,
    rejectRequest,
    removeFromFriends
  } = useProfile(targetUserId, currentUserId, { alertOnError: false });

  // Usar el hook usePosts existente
  const {
    selectedPost,
    isLiked,
    setSelectedPost,
    handleToggleLike,
    handleDeletePost,
    handleAuthorBlocked
  } = usePosts(currentUserProfile);
  
  // Usar el hook useComments existente
  const {
    comments,
    newComment,
    loading: loadingComments,
    setNewComment,
    handleAddComment
  } = useComments(selectedPost?.id || null, currentUserProfile);

  const handleSelectProfilePhoto = async () => {
    if (!isOwnProfile) return;
    
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      
      if (!result.canceled && result.assets && result.assets.length > 0) {
        updatePhoto(result.assets[0].uri);
      }
    } catch (error) {
      logError('Error selecting image', error);
      Alert.alert('Error', 'No se pudo seleccionar la imagen');
    }
  };
  
  const handleCreatePost = () => {
    router.push('/extra/createPost');
  };
  
  const handleViewPost = (post: Post) => {
  setSelectedPost(post as Post);
  };
  
  // Función para cerrar el modal
  const closeModal = () => {
    setSelectedPost(null);
  };

  if (loading && !refreshing) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer} testID="friendProfile-loading">
          <ActivityIndicator size="large" color="#bb86fc" />
          <Text style={styles.loadingText}>Cargando perfil...</Text>
        </View>
      </SafeAreaView>
    );
  }
  
  if (error && !profile) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer} testID="friendProfile-error">
          <ErrorState message={error} onRetry={reload} />
        </View>
      </SafeAreaView>
    );
  }

  if (!profile) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <EmptyState testID="friendProfile-empty" icon="person-outline" message="No encontramos este perfil." />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <MaxWidthContainer>
        <ScrollView 
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={refreshProfile} />
          }
        >
          {editing && profile ? (
            <ProfileEditForm 
              profile={profile}
              onSave={async (updates) => {
                await updateProfile(updates);
                await refreshSessionProfile();
              }}
              onCancel={() => setEditing(false)}
            />
          ) : (
            <>
              <ProfileHeader
                profile={profile}
                posts={posts}
                isOwnProfile={isOwnProfile}
                friendStatus={friendStatus}
                onEdit={() => setEditing(true)}
                onAddFriend={sendRequest}
                onAcceptRequest={acceptRequest}
                onRejectRequest={rejectRequest}
                onRemoveFriend={removeFromFriends}
                onSelectPhoto={handleSelectProfilePhoto}
              />
              
              {!isOwnProfile && profile && (
                <ModerationActions
                  currentUserId={currentUserId}
                  authorId={targetUserId}
                  authorName={profile.name}
                  targetType="user"
                  targetId={targetUserId}
                  reportTitle="Reportar usuario"
                  onBlocked={() => router.back()}
                  style={{ justifyContent: 'flex-end', marginBottom: 12 }}
                />
              )}

              <Text style={styles.sectionTitle}>Publicaciones</Text>
              
              <ProfilePostsGrid
                posts={posts}
                onPostPress={handleViewPost}
                onCreatePost={isOwnProfile ? handleCreatePost : undefined}
                isOwnProfile={isOwnProfile}
              />
            </>
          )}
        </ScrollView>
        {/* Post Detail Modal */}
        <PostDetailModal
          post={selectedPost}
          isVisible={!!selectedPost}
          onClose={closeModal}
          onToggleLike={handleToggleLike}
          onDeletePost={handleDeletePost}
          onAuthorBlocked={handleAuthorBlocked}
          isLiked={isLiked}
          comments={comments}
          newComment={newComment}
          setNewComment={setNewComment}
          onAddComment={() => handleAddComment(selectedPost?.userId)}
          loadingComments={loadingComments}
          currentUserId={currentUserId!}
        />
      </MaxWidthContainer>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#121212',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: Platform.OS === 'web' ? 40 : 20,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#fff',
    marginTop: 12,
    fontSize: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 12,
  },
});