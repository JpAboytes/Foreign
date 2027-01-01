import { supabase } from './supabase/client';
import { deleteWithPhotos, removePostImages } from './postImageCleanup';
import { uploadImageToSupabase } from './imageService';
import { track } from './analyticsService';
import { assertCleanContent, mapServerContentError } from '../utils/contentFilter';
import { isAlreadySaved, isRejectedByDatabase } from '../utils/dbError';

import { logError } from './monitoring';
// Interfaces
export interface Post {
  id: string;
  image: string;
  caption?: string;
  createdAt: any;
  userId: string;
  user?: {
    id: string;
    name: string;
    photo?: string;
    /** Siglas si eligió campus; texto libre si escribió su universidad. */
    university?: string;
    origin?: string;
    originState?: string;
  };
}

export interface PostInput {
  image: string;
  caption: string;
  userId: string;
  /** Creado en el teléfono: repetir el mismo id al reintentar evita publicarla dos veces. */
  id?: string;
}

const FEED_LIMIT = 100;

// Post con su autor en una sola consulta.
const POST_SELECT =
  'id, user_id, image_url, caption, created_at, author:profiles!posts_user_id_fkey!inner(id, name, photo_url, university, origin, origin_state)';

type PostRow = {
  id: string;
  user_id: string;
  image_url: string | null;
  caption: string;
  created_at: string;
  author: {
    id: string;
    name: string;
    photo_url: string | null;
    university: string | null;
    origin: string | null;
    origin_state: string | null;
  };
};

const toPost = (row: PostRow): Post => ({
  id: row.id,
  image: row.image_url ?? '',
  caption: row.caption,
  createdAt: row.created_at,
  userId: row.user_id,
  user: {
    id: row.author.id,
    name: row.author.name || 'Usuario sin nombre',
    photo: row.author.photo_url || undefined,
    university: row.author.university || undefined,
    origin: row.author.origin || undefined,
    originState: row.author.origin_state || undefined,
  },
});

const runPostQuery = async (
  build: (q: ReturnType<typeof basePostQuery>) => ReturnType<typeof basePostQuery>
): Promise<Post[]> => {
  const { data, error } = await build(basePostQuery());
  if (error) throw error;
  return (data as unknown as PostRow[]).map(toPost);
};

const basePostQuery = () =>
  supabase.from('posts').select(POST_SELECT).order('created_at', { ascending: false }).limit(FEED_LIMIT);

// Obtener publicaciones con datos de usuario (las más recientes)
export const getPostsWithUserData = async (): Promise<Post[]> => {
  try {
    return await runPostQuery((q) => q);
  } catch (error) {
    logError('Error getting posts with user data', error);
    throw error;
  }
};

export const getAllPosts = getPostsWithUserData;

// Publicaciones de autores de una universidad
export const getPostsByUniversity = async (university: string): Promise<Post[]> => {
  try {
    return await runPostQuery((q) => q.eq('author.university', university));
  } catch (error) {
    logError("Error getting posts for university", error);
    throw error;
  }
};

// Publicaciones de una lista de usuarios (amigos)
export const getPostsByFriends = async (friendIds: string[]): Promise<Post[]> => {
  if (!friendIds.length) return [];
  try {
    return await runPostQuery((q) => q.in('user_id', friendIds));
  } catch (error) {
    logError('Error getting friends posts', error);
    throw error;
  }
};

// Publicaciones de un usuario
export const getPostsByUser = async (userId: string): Promise<Post[]> => {
  try {
    return await runPostQuery((q) => q.eq('user_id', userId));
  } catch (error) {
    logError("Error getting posts for user", error);
    throw error;
  }
};

// Una publicación, o null si ya la borraron
export const getPostById = async (postId: string): Promise<Post | null> => {
  const { data, error } = await supabase.from('posts').select(POST_SELECT).eq('id', postId).maybeSingle();
  if (error) {
    logError('Error getting post', error);
    throw error;
  }
  return data ? toPost(data as unknown as PostRow) : null;
};

// Subir la imagen de una publicación a la carpeta del usuario
export const uploadPostImage = async (imageUri: string, userId: string): Promise<string> => {
  const path = `${userId}/${Date.now()}.jpg`;
  return await uploadImageToSupabase(imageUri, 'post-images', path, { width: 1200, quality: 0.8 });
};

// Guardar una publicación con una imagen ya subida
export const createPostRecord = async (
  userId: string,
  caption: string,
  imageUrl: string,
  id?: string
): Promise<string> => {
  assertCleanContent(caption);
  const { data, error, status } = await supabase
    .from('posts')
    .insert({ ...(id ? { id } : {}), user_id: userId, caption, image_url: imageUrl })
    .select('id')
    .single();
  if (id && isAlreadySaved(error)) {
    // La postal se quedó con la foto del intento que sí llegó; la de este sobra.
    await removePostImages(userId, [imageUrl]);
    return id;
  }
  if (error) {
    logError('Error creating post', error);
    // El bucket es público: sin fila, la foto no debe quedarse.
    if (isRejectedByDatabase(error, status)) await removePostImages(userId, [imageUrl]);
    throw mapServerContentError(error);
  }
  return data.id;
};

// Crear una nueva publicación (sube la imagen y guarda el post)
export const createPost = async (postData: PostInput, imageUri: string): Promise<string> => {
  assertCleanContent(postData.caption); // antes de subir la imagen
  const imageUrl = await uploadPostImage(imageUri, postData.userId);
  const id = await createPostRecord(postData.userId, postData.caption, imageUrl, postData.id);
  void track('post_created');
  return id;
};

// Eliminar una publicación (RLS: solo el autor o un admin)
export const deletePost = (postId: string): Promise<void> =>
  deleteWithPhotos(
    postId,
    async () => {
      const { data, error } = await supabase.from('posts').select('user_id, image_url').eq('id', postId).maybeSingle();
      if (error) throw error;
      return data && { ownerId: data.user_id, urls: [data.image_url] };
    },
    () => supabase.from('posts').delete().eq('id', postId)
  );
